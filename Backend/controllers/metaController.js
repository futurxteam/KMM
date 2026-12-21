import MetaIntegration from '../models/MetaIntegration.js';
import Enquiry, { ENQUIRY_SOURCE, ENQUIRY_STATUS } from '../models/Enquiry.js';
import Course, { courseKey } from '../models/Course.js';
import env from '../config/env.js';
import { ApiError, ok, asyncHandler } from '../utils/response.js';
import { str } from '../utils/validators.js';
import { extractMetaLead, sanitizeMetaPhone, extractNormalizedPhone } from '../utils/metaLeadParser.js';
import {
  MetaGraphError,
  graphGet,
  maskToken,
  resolvePageToken,
  ensurePageSubscribed,
  resolveFormCampaigns,
  buildLocalCampaignLookup,
  findExistingMetaEnquiry,
  syncMetaLeads,
} from '../services/metaLeadService.js';

function toConfigDto(config, enrichedForms = null) {
  const forms = enrichedForms || (config.selectedForms || []).map((f) => (typeof f.toObject === 'function' ? f.toObject() : { ...f }));
  return {
    id: config._id,
    pageId: config.pageId || '',
    adAccountId: config.adAccountId || '',
    pageName: config.pageName || 'KMM College',
    hasToken: Boolean(config.accessToken || env.metaAccessToken),
    maskedToken: maskToken(config.accessToken || env.metaAccessToken),
    graphVersion: config.graphVersion || 'v21.0',
    autoSync: Boolean(config.autoSync),
    syncIntervalMinutes: config.syncIntervalMinutes || 15,
    lastSyncAt: config.lastSyncAt || null,
    lastSyncStatus: config.lastSyncStatus || 'NEVER',
    lastSyncMessage: config.lastSyncMessage || '',
    lastSuccessfulSyncAt: config.lastSuccessfulSyncAt || null,
    selectedForms: forms,
    webhookVerifyToken: env.metaWebhookVerifyToken,
  };
}

function handleMetaErr(err) {
  if (err instanceof ApiError) throw err;
  if (err instanceof MetaGraphError) {
    throw new ApiError(err.status || 502, err.message, err.isTokenExpired ? { isTokenExpired: true } : undefined);
  }
  throw err;
}

export const getConfig = asyncHandler(async (_req, res) => {
  let config = await MetaIntegration.findOne();
  if (!config) {
    config = await MetaIntegration.create({
      pageName: 'KMM College',
      pageId: env.metaPageId || '',
      adAccountId: env.metaAdAccountId || '',
    });
  }

  const rawForms = (config.selectedForms || []).map((f) => (typeof f.toObject === 'function' ? f.toObject() : { ...f }));
  let enriched = rawForms;
  if (rawForms.some((f) => !f.campaignName) && rawForms.length > 0) {
    const localLookup = await buildLocalCampaignLookup();
    enriched = rawForms.map((f) => {
      if (f.campaignName) return f;
      const match = localLookup.get(String(f.formId));
      return match
        ? { ...f, campaignId: match.campaignId, campaignName: match.campaignName, adName: f.adName || match.adName }
        : f;
    });
  }

  ok(res, { config: toConfigDto(config, enriched) });
});

export const saveConfig = asyncHandler(async (req, res) => {
  const body = req.body || {};
  let config = await MetaIntegration.findOne();
  if (!config) config = new MetaIntegration();

  if (body.pageId !== undefined) config.pageId = str(String(body.pageId));
  if (body.adAccountId !== undefined) config.adAccountId = str(String(body.adAccountId));
  if (body.pageName !== undefined) config.pageName = str(String(body.pageName)) || 'KMM College';
  if (body.autoSync !== undefined) config.autoSync = Boolean(body.autoSync);
  if (body.syncIntervalMinutes !== undefined) {
    const mins = Number(body.syncIntervalMinutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 1440) {
      throw new ApiError(400, 'Sync interval must be between 5 and 1440 minutes');
    }
    config.syncIntervalMinutes = Math.round(mins);
  }

  const tokenInput = str(body.accessToken);
  if (tokenInput && !tokenInput.includes('...')) {
    config.accessToken = tokenInput;
  }

  await config.save();

  const effectiveToken = config.accessToken || env.metaAccessToken;
  if (config.pageId && effectiveToken) {
    ensurePageSubscribed(config.pageId, effectiveToken, config.graphVersion).catch(() => {});
  }

  ok(res, { config: toConfigDto(config) }, 'Meta integration settings saved');
});

export const fetchForms = asyncHandler(async (req, res) => {
  try {
    const body = req.body || {};
    let config = await MetaIntegration.findOne();
    if (!config) config = new MetaIntegration();

    const reqToken = str(body.accessToken);
    const token =
      reqToken && !reqToken.includes('...')
        ? reqToken
        : config.accessToken || env.metaAccessToken;
    let targetPageId = str(String(body.pageId ?? '')) || config.pageId || env.metaPageId;
    const adAccountId =
      body.adAccountId !== undefined
        ? str(String(body.adAccountId))
        : config.adAccountId || env.metaAdAccountId || '';
    const graphVersion = config.graphVersion || env.metaGraphVersion || 'v21.0';

    if (!token) {
      throw new ApiError(400, 'Meta Page or System User Access Token is required');
    }

    let discoveredPages = [];
    let discoveredPageName = config.pageName || 'KMM College';

    if (!targetPageId) {
      try {
        const accountsData = await graphGet(
          `https://graph.facebook.com/${graphVersion}/me/accounts`,
          { access_token: token, fields: 'id,name,access_token', limit: 25 },
          10000
        );
        discoveredPages = accountsData?.data || [];
        if (discoveredPages.length > 0) {
          targetPageId = String(discoveredPages[0].id);
          discoveredPageName = discoveredPages[0].name || discoveredPageName;
        }
      } catch {
        // Token may already be a Page Access Token
      }
    }

    if (!targetPageId) {
      throw new ApiError(400, 'Facebook Page ID is required. Please enter your Page ID.');
    }

    const pageToken = await resolvePageToken(token, targetPageId, graphVersion);

    // Fetch page name if possible
    try {
      const pageInfo = await graphGet(
        `https://graph.facebook.com/${graphVersion}/${targetPageId}`,
        { access_token: pageToken, fields: 'id,name' },
        8000
      );
      if (pageInfo?.name) discoveredPageName = pageInfo.name;
    } catch {
      // Non-fatal
    }

    // Fetch paginated Leadgen Forms (up to 300 forms)
    const rawMetaForms = [];
    let nextFormsUrl = `https://graph.facebook.com/${graphVersion}/${targetPageId}/leadgen_forms`;
    let pageCount = 0;
    while (nextFormsUrl && pageCount < 3) {
      const formsData = await graphGet(
        nextFormsUrl,
        pageCount === 0
          ? {
              access_token: pageToken,
              fields: 'id,name,status,leads_count,created_time,locale',
              limit: 100,
            }
          : {},
        15000
      );
      rawMetaForms.push(...(formsData?.data || []));
      nextFormsUrl = formsData?.paging?.next || '';
      pageCount += 1;
    }

    const existingMap = new Map((config.selectedForms || []).map((f) => [String(f.formId), f]));
    const now = new Date();

    const baseForms = rawMetaForms.map((f) => {
      const fid = String(f.id);
      const prev = existingMap.get(fid);
      return {
        formId: fid,
        formName: f.name || 'Untitled Lead Form',
        formTag: prev?.formTag || '',
        defaultCourse: prev?.defaultCourse || '',
        status: f.status || 'ACTIVE',
        active: prev ? Boolean(prev.active) : true,
        leadsCount: Number(f.leads_count) || 0,
        activatedAt: prev?.activatedAt || now,
        lastSyncAt: prev?.lastSyncAt || null,
        campaignId: prev?.campaignId || '',
        campaignName: prev?.campaignName || '',
        campaignStatus: prev?.campaignStatus || '',
        linkedCampaigns: Array.isArray(prev?.linkedCampaigns) ? prev.linkedCampaigns : [],
        adName: prev?.adName || '',
      };
    });

    const {
      resolvedAdAccountId,
      formCampaignMap,
      adAccountMappedCount,
      leadLookupMappedCount,
      adAccountWarning,
      leadLookupWarning,
    } = await resolveFormCampaigns({
      forms: baseForms,
      token,
      pageToken,
      graphVersion,
      adAccountId,
    });

    const fetchedForms = baseForms.map((f) => {
      const resolved = formCampaignMap.get(String(f.formId));
      if (!resolved) return f;
      return {
        ...f,
        campaignId: resolved.campaignId || f.campaignId || '',
        campaignName: resolved.campaignName || f.campaignName || '',
        campaignStatus: resolved.campaignStatus || f.campaignStatus || '',
        linkedCampaigns:
          Array.isArray(resolved.linkedCampaigns) && resolved.linkedCampaigns.length > 0
            ? resolved.linkedCampaigns
            : f.linkedCampaigns || [],
        adName: resolved.adName || f.adName || '',
      };
    });

    const mappedCampaignsCount = fetchedForms.filter((f) => f.campaignName).length;

    config.pageId = targetPageId;
    config.pageName = discoveredPageName;
    if (body.adAccountId !== undefined || (!config.adAccountId && resolvedAdAccountId)) {
      config.adAccountId = adAccountId || resolvedAdAccountId || '';
    }
    if (reqToken && !reqToken.includes('...')) {
      config.accessToken = reqToken;
    }
    config.selectedForms = fetchedForms;
    await config.save();

    ensurePageSubscribed(targetPageId, token, graphVersion).catch(() => {});

    ok(
      res,
      {
        pageId: targetPageId,
        pageName: discoveredPageName,
        adAccountId: config.adAccountId,
        pages: discoveredPages.map((p) => ({ id: p.id, name: p.name })),
        formsCount: fetchedForms.length,
        mappedCampaignsCount,
        adAccountMappedCount,
        leadLookupMappedCount,
        adAccountWarning: adAccountWarning || undefined,
        leadLookupWarning: leadLookupWarning || undefined,
        forms: fetchedForms,
        config: toConfigDto(config, fetchedForms),
      },
      `Connected to ${discoveredPageName}! Found ${fetchedForms.length} form(s) (${mappedCampaignsCount} linked to campaigns).`
    );
  } catch (err) {
    handleMetaErr(err);
  }
});

export const saveForms = asyncHandler(async (req, res) => {
  const { forms } = req.body || {};
  if (!Array.isArray(forms)) {
    throw new ApiError(400, 'Forms array is required');
  }

  let config = await MetaIntegration.findOne();
  if (!config) config = new MetaIntegration();

  const existingMap = new Map((config.selectedForms || []).map((f) => [String(f.formId), f]));
  const courses = await Course.find({}).select('_id name').lean();
  const courseByKey = new Map(courses.map((c) => [courseKey(c.name), c]));
  const now = new Date();

  config.selectedForms = forms.map((f) => {
    const fid = str(String(f.formId ?? ''));
    if (!fid) throw new ApiError(400, 'Each form must have a formId');
    const prev = existingMap.get(fid);
    const isNowActive = Boolean(f.active);
    const wasActive = prev ? Boolean(prev.active) : false;

    let activatedAt = prev?.activatedAt;
    if (isNowActive && !wasActive) {
      activatedAt = now;
    } else if (!activatedAt && isNowActive) {
      activatedAt = now;
    }

    const rawDefaultCourse = f.defaultCourse !== undefined ? str(String(f.defaultCourse)) : prev?.defaultCourse || '';
    const matchedCourse = rawDefaultCourse ? courseByKey.get(courseKey(rawDefaultCourse)) : null;

    return {
      formId: fid,
      formName: str(String(f.formName ?? prev?.formName ?? 'Meta Lead Form')) || 'Meta Lead Form',
      formTag: f.formTag !== undefined ? str(String(f.formTag)).slice(0, 60) : prev?.formTag || '',
      defaultCourse: matchedCourse ? matchedCourse.name : rawDefaultCourse.slice(0, 120),
      campaignId: str(String(f.campaignId ?? prev?.campaignId ?? '')),
      campaignName: str(String(f.campaignName ?? prev?.campaignName ?? '')),
      campaignStatus: str(String(f.campaignStatus ?? prev?.campaignStatus ?? '')),
      linkedCampaigns:
        Array.isArray(f.linkedCampaigns) && f.linkedCampaigns.length > 0
          ? f.linkedCampaigns
          : prev?.linkedCampaigns || [],
      adName: str(String(f.adName ?? prev?.adName ?? '')),
      status: str(String(f.status ?? prev?.status ?? 'ACTIVE')) || 'ACTIVE',
      active: isNowActive,
      leadsCount: Number(f.leadsCount ?? prev?.leadsCount ?? 0) || 0,
      activatedAt: activatedAt || now,
      lastSyncAt: prev?.lastSyncAt || null,
    };
  });

  await config.save();

  // Propagate updated formTag (and newly mapped defaultCourse on fallback-named leads) to existing Meta enquiries
  await Promise.all(
    config.selectedForms.map(async (f) => {
      const prev = existingMap.get(String(f.formId));
      const newTag = String(f.formTag || '').trim();
      const oldTag = String(prev?.formTag || '').trim();
      if (newTag !== oldTag) {
        await Enquiry.updateMany(
          { source: ENQUIRY_SOURCE.META, formId: String(f.formId) },
          { $set: { formTag: newTag } }
        );
      }
      const newCourse = String(f.defaultCourse || '').trim();
      const oldCourse = String(prev?.defaultCourse || '').trim();
      if (newCourse && newCourse !== oldCourse) {
        const matched = courseByKey.get(courseKey(newCourse));
        const fallbackNames = [f.formName, oldTag, 'Meta Lead Enquiry'].filter(Boolean);
        await Enquiry.updateMany(
          {
            source: ENQUIRY_SOURCE.META,
            formId: String(f.formId),
            course: { $in: fallbackNames },
          },
          { $set: { course: newCourse, courseId: matched?._id || null } }
        );
      }
    })
  );

  const activeCount = config.selectedForms.filter((f) => f.active).length;
  const effectiveToken = config.accessToken || env.metaAccessToken;
  if (config.pageId && effectiveToken) {
    ensurePageSubscribed(config.pageId, effectiveToken, config.graphVersion).catch(() => {});
  }

  ok(
    res,
    { selectedForms: config.selectedForms, config: toConfigDto(config) },
    `Saved form preferences (${activeCount} active form${activeCount === 1 ? '' : 's'} enabled for pool sync)`
  );
});

export const syncNow = asyncHandler(async (req, res) => {
  try {
    const body = req.body || {};
    const result = await syncMetaLeads({
      manualToken: str(body.accessToken),
      manualPageId: str(String(body.pageId ?? '')),
      forceFullSync: Boolean(body.forceFullSync),
      formIdFilter: str(String(body.formId ?? '')),
    });
    ok(res, result, result.message);
  } catch (err) {
    handleMetaErr(err);
  }
});

export const previewFormLeads = asyncHandler(async (req, res) => {
  try {
    const formId = str(String(req.body?.formId ?? ''));
    if (!formId) throw new ApiError(400, 'formId is required');

    const config = await MetaIntegration.findOne();
    const baseToken = config?.accessToken || env.metaAccessToken;
    const pageId = config?.pageId || env.metaPageId;
    const graphVersion = config?.graphVersion || env.metaGraphVersion || 'v21.0';

    if (!baseToken) throw new ApiError(400, 'No Meta Access Token configured');

    const token = await resolvePageToken(baseToken, pageId, graphVersion);
    const formConfig = config?.selectedForms?.find((f) => String(f.formId) === formId);
    const formName = formConfig?.formName || 'Meta Lead Form';
    const coursesList = await Course.find({ isActive: true }).select('_id name').lean();

    const json = await graphGet(
      `https://graph.facebook.com/${graphVersion}/${formId}/leads`,
      {
        access_token: token,
        fields: 'id,created_time,form_id,ad_id,ad_name,adset_name,campaign_id,campaign_name,platform,field_data',
        limit: 100,
      },
      15000
    );

    const rawLeads = json?.data || [];
    const leads = [];

    for (const raw of rawLeads) {
      const parsed = extractMetaLead(
        { ...raw, form_id: raw.form_id || formId, form_name: formName },
        { formConfig, coursesList }
      );
      if (!parsed) continue;

      const existing = await findExistingMetaEnquiry({
        metaLeadId: parsed.metaLeadId,
        normalizedPhone: parsed.normalizedPhone,
        formId,
      });

      let poolState = 'NEW';
      if (existing) {
        poolState = existing.status === ENQUIRY_STATUS.CONTACTED ? 'CONTACTED' : 'IN_POOL';
      }

      leads.push({
        metaLeadId: parsed.metaLeadId || '',
        name: parsed.name,
        phone: parsed.phone,
        secondaryPhone: parsed.secondaryPhone,
        email: parsed.email,
        course: parsed.course,
        notes: parsed.notes,
        campaignId: parsed.campaignId,
        campaignName: parsed.campaignName || formConfig?.campaignName || 'Meta Ads',
        adsetName: parsed.adsetName,
        adName: parsed.adName,
        formId,
        formName,
        formTag: parsed.formTag,
        platform: parsed.platform,
        metaCreatedTime: parsed.metaCreatedTime,
        metaCustomFields: parsed.metaCustomFields,
        isExisting: Boolean(existing),
        poolState,
        contactedByName: existing?.contactedByName || '',
        existingEnquiryId: existing?._id || null,
      });
    }

    if (formConfig && config) {
      formConfig.leadsCount = Math.max(Number(formConfig.leadsCount) || 0, leads.length);
      await config.save();
    }

    ok(res, {
      formId,
      formName,
      campaignName: formConfig?.campaignName || leads[0]?.campaignName || '',
      totalFetched: leads.length,
      newCount: leads.filter((l) => l.poolState === 'NEW').length,
      inPoolCount: leads.filter((l) => l.poolState === 'IN_POOL').length,
      contactedCount: leads.filter((l) => l.poolState === 'CONTACTED').length,
      leads,
    });
  } catch (err) {
    handleMetaErr(err);
  }
});

export const importSelectedLeads = asyncHandler(async (req, res) => {
  const { leads } = req.body || {};
  if (!Array.isArray(leads) || leads.length === 0) {
    throw new ApiError(400, 'Please select at least one lead to import');
  }
  if (leads.length > 200) {
    throw new ApiError(400, 'Cannot import more than 200 leads at once');
  }

  const [metaDoc, courses] = await Promise.all([
    MetaIntegration.findOne().select('selectedForms').lean(),
    Course.find({ isActive: true }).select('_id name').lean(),
  ]);
  const formById = new Map((metaDoc?.selectedForms || []).map((f) => [String(f.formId), f]));
  const courseByKey = new Map(courses.map((c) => [courseKey(c.name), c]));

  let addedCount = 0;
  let skippedCount = 0;

  for (const item of leads) {
    const metaLeadId = str(String(item.metaLeadId ?? ''));
    const formId = str(String(item.formId ?? ''));
    const formCfg = formById.get(formId);
    const phone = sanitizeMetaPhone(item.phone);
    const secondaryPhone = sanitizeMetaPhone(item.secondaryPhone);
    const normalizedPhone = extractNormalizedPhone(phone);
    const name = str(String(item.name ?? '')).slice(0, 100) || 'Meta Prospect';

    if (!phone && !str(item.email) && !metaLeadId) {
      skippedCount += 1;
      continue;
    }

    const existing = await findExistingMetaEnquiry({ metaLeadId, normalizedPhone, formId });
    if (existing) {
      skippedCount += 1;
      continue;
    }

    const rawCourse = str(String(item.course ?? '')) || formCfg?.defaultCourse || formCfg?.formName || 'Meta Lead Enquiry';
    const matchedCourse = courseByKey.get(courseKey(rawCourse));

    try {
      await Enquiry.create({
        source: ENQUIRY_SOURCE.META,
        name,
        phone,
        normalizedPhone,
        secondaryPhone,
        course: matchedCourse ? matchedCourse.name : rawCourse.slice(0, 120),
        courseId: matchedCourse?._id || null,
        email: str(String(item.email ?? '')).toLowerCase(),
        notes: str(String(item.notes ?? '')).slice(0, 2000),
        metaLeadId: metaLeadId || undefined,
        campaignId: str(String(item.campaignId ?? formCfg?.campaignId ?? '')),
        campaignName: str(String(item.campaignName ?? formCfg?.campaignName ?? 'Meta Ads')),
        adsetName: str(String(item.adsetName ?? '')),
        adName: str(String(item.adName ?? formCfg?.adName ?? '')),
        formId,
        formName: str(String(item.formName ?? formCfg?.formName ?? 'Meta Lead Form')),
        formTag: str(String(item.formTag ?? formCfg?.formTag ?? '')),
        platform: str(String(item.platform ?? 'Meta')) || 'Meta',
        metaCreatedTime: item.metaCreatedTime ? new Date(item.metaCreatedTime) : new Date(),
        metaCustomFields:
          item.metaCustomFields && typeof item.metaCustomFields === 'object' && !Array.isArray(item.metaCustomFields)
            ? item.metaCustomFields
            : {},
        status: ENQUIRY_STATUS.NOT_CONTACTED,
      });
      addedCount += 1;
    } catch (err) {
      if (err?.code === 11000) {
        skippedCount += 1;
      } else {
        throw err;
      }
    }
  }

  ok(
    res,
    { addedCount, skippedCount },
    `Imported ${addedCount} Meta lead(s) into Enquiries Pool (${skippedCount} existing skipped)`
  );
});

export const subscribeWebhook = asyncHandler(async (_req, res) => {
  const config = await MetaIntegration.findOne();
  const token = config?.accessToken || env.metaAccessToken;
  const pageId = config?.pageId || env.metaPageId;
  const graphVersion = config?.graphVersion || env.metaGraphVersion || 'v21.0';

  if (!token || !pageId) {
    throw new ApiError(400, 'Page ID and Meta Access Token are required to subscribe webhook');
  }

  const subscribed = await ensurePageSubscribed(pageId, token, graphVersion);
  if (!subscribed) {
    throw new ApiError(502, 'Could not subscribe Facebook Page to leadgen webhooks. Verify page permissions.');
  }

  ok(res, { subscribed: true }, 'Facebook Page subscribed to real-time Meta Leadgen Webhooks');
});
