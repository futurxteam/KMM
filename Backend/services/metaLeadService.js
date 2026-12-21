import Enquiry, { ENQUIRY_SOURCE, ENQUIRY_STATUS } from '../models/Enquiry.js';
import Course from '../models/Course.js';
import MetaIntegration from '../models/MetaIntegration.js';
import env from '../config/env.js';
import { extractMetaLead } from '../utils/metaLeadParser.js';

export class MetaGraphError extends Error {
  constructor(message, { code, type, status = 502, isTokenExpired = false } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.type = type;
    this.isTokenExpired = isTokenExpired;
  }
}

function parseMetaError(json, httpStatus) {
  const err = json?.error || {};
  const msg = err.message || 'Meta Graph API request failed';
  const isTokenExpired =
    err.code === 190 ||
    err.type === 'OAuthException' ||
    /expired|access token|session has been invalidated/i.test(msg);
  return new MetaGraphError(msg, {
    code: err.code,
    type: err.type,
    status: httpStatus >= 400 && httpStatus < 500 ? 400 : 502,
    isTokenExpired,
  });
}

export async function graphGet(url, params = {}, timeoutMs = 15000) {
  const target = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      target.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(target.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) {
    throw parseMetaError(json, res.status);
  }
  return json;
}

export async function graphPost(url, params = {}, timeoutMs = 12000) {
  const target = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      target.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(target.toString(), {
    method: 'POST',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) {
    throw parseMetaError(json, res.status);
  }
  return json;
}

export function maskToken(token) {
  if (!token || token.length < 12) return '';
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

export function normalizeAdAccountId(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  return cleaned.startsWith('act_') ? cleaned : `act_${cleaned}`;
}

export async function resolvePageToken(baseToken, pageId, graphVersion = 'v21.0') {
  if (!baseToken || !pageId) return baseToken;
  try {
    const data = await graphGet(
      `https://graph.facebook.com/${graphVersion}/${pageId}`,
      { access_token: baseToken, fields: 'access_token,name' },
      8000
    );
    if (data?.access_token) return data.access_token;
  } catch {
    // Already a Page Access Token or cannot exchange; keep baseToken
  }
  return baseToken;
}

export async function ensurePageSubscribed(pageId, token, graphVersion = 'v21.0') {
  if (!pageId || !token) return false;
  try {
    const pageToken = await resolvePageToken(token, pageId, graphVersion);
    const data = await graphPost(
      `https://graph.facebook.com/${graphVersion}/${pageId}/subscribed_apps`,
      { access_token: pageToken, subscribed_fields: 'leadgen' },
      10000
    );
    return data?.success === true;
  } catch (err) {
    console.warn('[meta] webhook subscription skipped:', err.message);
    return false;
  }
}

function extractLeadGenFormIdFromCreative(creative) {
  if (!creative || typeof creative !== 'object') return '';
  const spec = creative.object_story_spec || {};
  const directId =
    spec.link_data?.call_to_action?.value?.lead_gen_form_id ||
    spec.video_data?.call_to_action?.value?.lead_gen_form_id ||
    spec.template_data?.call_to_action?.value?.lead_gen_form_id;
  if (directId) return String(directId);

  if (Array.isArray(spec.link_data?.child_attachments)) {
    for (const att of spec.link_data.child_attachments) {
      const childId = att?.call_to_action?.value?.lead_gen_form_id;
      if (childId) return String(childId);
    }
  }
  if (Array.isArray(creative.asset_feed_spec?.call_to_actions)) {
    for (const cta of creative.asset_feed_spec.call_to_actions) {
      const feedId = cta?.value?.lead_gen_form_id;
      if (feedId) return String(feedId);
    }
  }
  return '';
}

export async function buildLocalCampaignLookup() {
  const lookup = new Map();
  try {
    const rows = await Enquiry.aggregate([
      {
        $match: {
          source: ENQUIRY_SOURCE.META,
          formId: { $exists: true, $nin: ['', null] },
          campaignName: { $exists: true, $nin: ['', null] },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$formId',
          campaignId: { $first: '$campaignId' },
          campaignName: { $first: '$campaignName' },
          adName: { $first: '$adName' },
        },
      },
    ]);
    for (const row of rows) {
      const key = String(row._id || '').trim();
      if (key && row.campaignName) {
        lookup.set(key, {
          campaignId: String(row.campaignId || ''),
          campaignName: String(row.campaignName).trim(),
          campaignStatus: '',
          adName: String(row.adName || '').trim(),
          linkedCampaigns: [
            {
              campaignId: String(row.campaignId || ''),
              campaignName: String(row.campaignName).trim(),
              campaignStatus: '',
            },
          ],
        });
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return lookup;
}

/**
 * 3-Tier Campaign Resolution for Meta Lead Forms:
 * 1. Marketing API (/act_{adAccountId}/ads or auto-discovered /me/adaccounts)
 * 2. Form leads sample (/{formId}/leads?fields=id,campaign_name,ad_name)
 * 3. Local MongoDB Enquiry collection fallback
 */
export async function resolveFormCampaigns({
  forms,
  token,
  pageToken,
  graphVersion = 'v21.0',
  adAccountId = '',
}) {
  const formCampaignMap = new Map();
  let adAccountWarning = '';
  let leadLookupWarning = '';
  let adAccountMappedCount = 0;
  let leadLookupMappedCount = 0;

  const effectivePageToken = pageToken || token;
  let actId = normalizeAdAccountId(adAccountId);

  if (!actId && token) {
    try {
      const accData = await graphGet(
        `https://graph.facebook.com/${graphVersion}/me/adaccounts`,
        { access_token: token, fields: 'id,name,account_status', limit: 10 },
        8000
      );
      const accounts = accData?.data || [];
      const best = accounts.find((a) => a.account_status === 1) || accounts[0];
      if (best?.id) actId = normalizeAdAccountId(best.id);
    } catch {
      // Page token won't support /me/adaccounts; proceed to Tier 2
    }
  }

  const addCampaignLink = (
    fid,
    { campaignId = '', campaignName = '', campaignStatus = '', adName = '', isAdActive = false, isCampaignActive = false }
  ) => {
    const cleanName = String(campaignName || '').trim();
    if (!fid || !cleanName) return false;

    const existing = formCampaignMap.get(fid);
    if (!existing) {
      formCampaignMap.set(fid, {
        campaignId: String(campaignId || ''),
        campaignName: cleanName,
        campaignStatus: String(campaignStatus || ''),
        adName: String(adName || '').trim(),
        linkedCampaigns: [
          {
            campaignId: String(campaignId || ''),
            campaignName: cleanName,
            campaignStatus: String(campaignStatus || ''),
          },
        ],
        _isAdActive: isAdActive,
        _isCampaignActive: isCampaignActive,
      });
      return true;
    }

    const lcMatch = existing.linkedCampaigns.find(
      (c) => c.campaignName.toLowerCase() === cleanName.toLowerCase()
    );
    if (!lcMatch) {
      existing.linkedCampaigns.push({
        campaignId: String(campaignId || ''),
        campaignName: cleanName,
        campaignStatus: String(campaignStatus || ''),
      });
    } else if (String(campaignStatus || '').toUpperCase() === 'ACTIVE' && lcMatch.campaignStatus !== 'ACTIVE') {
      lcMatch.campaignStatus = 'ACTIVE';
      if (campaignId) lcMatch.campaignId = String(campaignId);
    }

    if ((!existing._isAdActive && isAdActive) || (!existing._isCampaignActive && isCampaignActive)) {
      existing.campaignId = String(campaignId || '');
      existing.campaignName = cleanName;
      existing.campaignStatus = String(campaignStatus || '');
      existing.adName = String(adName || '').trim();
      existing._isAdActive = isAdActive;
      existing._isCampaignActive = isCampaignActive;
    }
    return false;
  };

  if (actId && token) {
    try {
      let nextUrl = `https://graph.facebook.com/${graphVersion}/${actId}/ads`;
      let pageCount = 0;
      while (nextUrl && pageCount < 8) {
        const adsData = await graphGet(
          nextUrl,
          pageCount === 0
            ? {
                access_token: token,
                fields: 'name,status,effective_status,campaign{id,name,status,effective_status},creative{object_story_spec,asset_feed_spec}',
                limit: 200,
              }
            : {},
          12000
        );
        for (const ad of adsData?.data || []) {
          const fid = extractLeadGenFormIdFromCreative(ad.creative);
          const campName = ad.campaign?.name ? String(ad.campaign.name).trim() : '';
          if (!fid || !campName) continue;

          const campStatus = String(ad.campaign?.effective_status || ad.campaign?.status || '').toUpperCase();
          const adStatus = String(ad.effective_status || ad.status || '').toUpperCase();
          const isCampaignActive = campStatus === 'ACTIVE';
          const isAdActive = isCampaignActive && adStatus === 'ACTIVE';

          const isNew = addCampaignLink(fid, {
            campaignId: ad.campaign?.id,
            campaignName: campName,
            campaignStatus: campStatus,
            adName: ad.name,
            isAdActive,
            isCampaignActive,
          });
          if (isNew) adAccountMappedCount += 1;
        }
        nextUrl = adsData?.paging?.next || '';
        pageCount += 1;
      }
    } catch (err) {
      adAccountWarning = err.message;
    }
  }

  // Tier 2: Sample recent leads on forms with submissions
  const formsNeedingLookup = forms.filter(
    (f) => Number(f.leadsCount || 0) > 0 && (!actId || !formCampaignMap.has(String(f.formId)))
  );
  const BATCH = 6;
  for (let i = 0; i < formsNeedingLookup.length; i += BATCH) {
    const slice = formsNeedingLookup.slice(i, i + BATCH);
    const settled = await Promise.allSettled(
      slice.map((f) =>
        graphGet(
          `https://graph.facebook.com/${graphVersion}/${f.formId}/leads`,
          {
            access_token: effectivePageToken,
            fields: 'id,campaign_id,campaign_name,ad_name,adset_name,is_organic',
            limit: 20,
          },
          8000
        )
      )
    );
    settled.forEach((res, idx) => {
      if (res.status !== 'fulfilled') {
        if (!leadLookupWarning) leadLookupWarning = res.reason?.message || 'Lead campaign lookup failed';
        return;
      }
      const fid = String(slice[idx].formId);
      for (const l of res.value?.data || []) {
        if (l?.campaign_name && String(l.campaign_name).trim()) {
          const isNew = addCampaignLink(fid, {
            campaignId: l.campaign_id,
            campaignName: String(l.campaign_name).trim(),
            adName: String(l.ad_name || '').trim(),
          });
          if (isNew) leadLookupMappedCount += 1;
        }
      }
    });
  }

  // Tier 3: Local Enquiry collection fallback
  const unmapped = forms.filter((f) => !formCampaignMap.has(String(f.formId)));
  if (unmapped.length > 0) {
    const localLookup = await buildLocalCampaignLookup();
    for (const f of unmapped) {
      const match = localLookup.get(String(f.formId));
      if (match) formCampaignMap.set(String(f.formId), match);
    }
  }

  return {
    resolvedAdAccountId: actId,
    formCampaignMap,
    adAccountMappedCount,
    leadLookupMappedCount,
    adAccountWarning,
    leadLookupWarning,
  };
}

async function fetchAllFormLeadPages(url, params, token) {
  let nextUrl = url;
  let first = true;
  let pages = 0;
  const results = [];

  while (nextUrl && pages < 10) {
    pages += 1;
    const json = await graphGet(nextUrl, first ? { ...params, access_token: token } : {}, 15000);
    results.push(...(json?.data || []));
    nextUrl = json?.paging?.next || '';
    first = false;
  }
  return results;
}

export async function findExistingMetaEnquiry({ metaLeadId, normalizedPhone, formId }) {
  const or = [];
  if (metaLeadId) or.push({ metaLeadId: String(metaLeadId) });
  if (normalizedPhone && normalizedPhone.length >= 10 && formId) {
    or.push({
      source: ENQUIRY_SOURCE.META,
      normalizedPhone,
      formId: String(formId),
    });
  }
  if (!or.length) return null;
  return Enquiry.findOne({ $or: or }).select('_id status contactedByName contactedAt').lean();
}

/**
 * Parses and inserts a single Meta lead into KMM's shared Enquiry pool (with deduplication).
 */
export async function ingestSingleMetaLead(rawMetaLead, { formConfig = null, coursesList = null } = {}) {
  const courses = coursesList || (await Course.find({ isActive: true }).select('_id name').lean());
  const parsed = extractMetaLead(rawMetaLead, { formConfig, coursesList: courses });
  if (!parsed) return { added: false, skippedReason: 'unparseable' };

  const existing = await findExistingMetaEnquiry({
    metaLeadId: parsed.metaLeadId,
    normalizedPhone: parsed.normalizedPhone,
    formId: parsed.formId,
  });
  if (existing) {
    return { added: false, duplicate: true, existingId: existing._id };
  }

  try {
    const created = await Enquiry.create({
      source: ENQUIRY_SOURCE.META,
      name: parsed.name,
      phone: parsed.phone,
      normalizedPhone: parsed.normalizedPhone,
      secondaryPhone: parsed.secondaryPhone,
      course: parsed.course,
      courseId: parsed.courseId,
      email: parsed.email,
      notes: parsed.notes,
      metaLeadId: parsed.metaLeadId,
      campaignId: parsed.campaignId,
      campaignName: parsed.campaignName,
      adsetName: parsed.adsetName,
      adName: parsed.adName,
      formId: parsed.formId,
      formName: parsed.formName,
      formTag: parsed.formTag,
      platform: parsed.platform,
      metaCreatedTime: parsed.metaCreatedTime,
      metaCustomFields: parsed.metaCustomFields,
      status: ENQUIRY_STATUS.NOT_CONTACTED,
    });
    return { added: true, enquiry: created };
  } catch (err) {
    if (err?.code === 11000) {
      return { added: false, duplicate: true };
    }
    throw err;
  }
}

/**
 * Pulls leads from enabled Meta Instant Forms and loads new leads into the shared Enquiry pool.
 */
export async function syncMetaLeads({
  manualToken = '',
  manualPageId = '',
  forceFullSync = false,
  formIdFilter = '',
} = {}) {
  const config = await MetaIntegration.findOne();
  const baseToken = manualToken || config?.accessToken || env.metaAccessToken;
  const pageId = manualPageId || config?.pageId || env.metaPageId;
  const graphVersion = config?.graphVersion || env.metaGraphVersion || 'v21.0';

  if (!baseToken || !pageId) {
    throw new MetaGraphError('Meta Page ID and Access Token are required to sync leads.', { status: 400 });
  }

  const token = await resolvePageToken(baseToken, pageId, graphVersion);
  const allSelected = config?.selectedForms || [];
  const activeForms = formIdFilter
    ? allSelected.filter((f) => String(f.formId) === String(formIdFilter))
    : allSelected.filter((f) => f.active);

  if (activeForms.length === 0) {
    return {
      addedCount: 0,
      duplicatesCount: 0,
      formsCount: 0,
      poolNotContactedCount: await Enquiry.countDocuments({ status: ENQUIRY_STATUS.NOT_CONTACTED }),
      newEnquiries: [],
      message: 'No Meta lead forms are currently enabled. Enable at least one form to sync leads into the pool.',
    };
  }

  const coursesList = await Course.find({ isActive: true }).select('_id name').lean();
  const globalSyncTime = config?.lastSuccessfulSyncAt || new Date();

  let addedCount = 0;
  let duplicatesCount = 0;
  const newEnquiries = [];
  const formErrors = [];

  for (const form of activeForms) {
    try {
      const formActivatedAt = form.activatedAt ? new Date(form.activatedAt) : globalSyncTime;
      const cutoffTime =
        !forceFullSync && config?.lastSuccessfulSyncAt && config.lastSuccessfulSyncAt > formActivatedAt
          ? config.lastSuccessfulSyncAt
          : formActivatedAt;

      const params = {
        fields: 'id,created_time,form_id,ad_id,ad_name,adset_name,campaign_id,campaign_name,platform,is_organic,field_data',
        limit: 100,
      };

      if (!forceFullSync && cutoffTime) {
        params.filtering = JSON.stringify([
          {
            field: 'time_created',
            operator: 'GREATER_THAN',
            value: Math.max(0, Math.floor((cutoffTime.getTime() - 60000) / 1000)),
          },
        ]);
      }

      const rawLeads = await fetchAllFormLeadPages(
        `https://graph.facebook.com/${graphVersion}/${form.formId}/leads`,
        params,
        token
      );

      for (const rawLead of rawLeads) {
        const res = await ingestSingleMetaLead(
          { ...rawLead, form_id: rawLead.form_id || form.formId, form_name: form.formName },
          { formConfig: form, coursesList }
        );
        if (res.added) {
          addedCount += 1;
          newEnquiries.push(res.enquiry);
        } else if (res.duplicate) {
          duplicatesCount += 1;
        }
      }

      form.lastSyncAt = new Date();
    } catch (err) {
      if (err.isTokenExpired) throw err;
      formErrors.push(`${form.formName}: ${err.message}`);
    }
  }

  if (config) {
    const now = new Date();
    config.lastSyncAt = now;
    if (formErrors.length === 0 || addedCount > 0) {
      config.lastSuccessfulSyncAt = now;
      config.lastSyncStatus = 'SUCCESS';
      config.lastSyncMessage =
        formErrors.length > 0
          ? `Synced ${addedCount} lead(s) (${duplicatesCount} skipped). Partial warning: ${formErrors[0]}`
          : `Synced ${addedCount} new lead(s) into pool (${duplicatesCount} duplicates skipped)`;
    } else {
      config.lastSyncStatus = 'ERROR';
      config.lastSyncMessage = formErrors[0] || 'Sync failed';
    }
    await config.save();
  }

  if (formErrors.length > 0 && addedCount === 0 && activeForms.length === formErrors.length) {
    throw new MetaGraphError(`Meta sync failed: ${formErrors[0]}`, { status: 502 });
  }

  const poolNotContactedCount = await Enquiry.countDocuments({ status: ENQUIRY_STATUS.NOT_CONTACTED });

  return {
    addedCount,
    duplicatesCount,
    formsCount: activeForms.length,
    poolNotContactedCount,
    newEnquiries: newEnquiries.slice(0, 5).map((e) => ({
      id: e._id,
      name: e.name,
      phone: e.phone,
      course: e.course,
      campaignName: e.campaignName,
      formName: e.formName,
    })),
    message:
      addedCount > 0
        ? `Synced ${addedCount} new Meta lead(s) into the Enquiries Pool (${duplicatesCount} duplicates skipped).`
        : `Sync complete: Pool is already up to date (${duplicatesCount} existing lead(s) skipped).`,
  };
}
