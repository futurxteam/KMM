import MetaIntegration from '../models/MetaIntegration.js';
import env from '../config/env.js';
import { graphGet, resolvePageToken, ingestSingleMetaLead } from '../services/metaLeadService.js';

/**
 * GET /api/meta/webhook - Meta Developer Portal Webhook Verification Handshake
 */
export const verifyMetaWebhook = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === env.metaWebhookVerifyToken) {
    return res.status(200).type('text/plain').send(String(challenge ?? ''));
  }
  return res.status(403).type('text/plain').send('Forbidden: Token mismatch');
};

/**
 * POST /api/meta/webhook - Real-time Meta Leadgen Event Receiver
 */
export const handleMetaWebhookEvent = async (req, res) => {
  // Meta requires immediate 200 acknowledgement within 3 seconds
  res.status(200).type('text/plain').send('EVENT_RECEIVED');

  try {
    const { object, entry } = req.body || {};
    if (object !== 'page' || !Array.isArray(entry)) return;

    for (const item of entry) {
      const pageId = item?.id;
      for (const change of item?.changes || []) {
        if (change?.field === 'leadgen') {
          const { leadgen_id: leadgenId, form_id: formId, page_id: eventPageId } = change.value || {};
          if (leadgenId) {
            await processLiveWebhookLead(String(leadgenId), formId ? String(formId) : '', String(eventPageId || pageId || ''));
          }
        }
      }
    }
  } catch (err) {
    console.error('[meta-webhook] Uncaught event processing error:', err.message);
  }
};

async function processLiveWebhookLead(leadgenId, formId, pageId) {
  try {
    // Meta Developer Dashboard test button sends placeholder 444444444444
    if (leadgenId === '444444444444' || leadgenId.startsWith('444444')) {
      console.log('[meta-webhook] Meta Dashboard test webhook ping verified.');
      return;
    }

    const config = await MetaIntegration.findOne();
    const baseToken = config?.accessToken || env.metaAccessToken;
    const targetPageId = pageId || config?.pageId || env.metaPageId;
    const graphVersion = config?.graphVersion || env.metaGraphVersion || 'v21.0';

    if (!baseToken) return;

    // Gate ingestion strictly to enabled forms
    if (formId) {
      const preForm = config?.selectedForms?.find((f) => String(f.formId) === formId);
      if (!preForm || !preForm.active) return;
    }

    const token = await resolvePageToken(baseToken, targetPageId, graphVersion);
    const raw = await graphGet(
      `https://graph.facebook.com/${graphVersion}/${leadgenId}`,
      {
        access_token: token,
        fields: 'id,created_time,form_id,ad_id,ad_name,adset_name,campaign_id,campaign_name,platform,field_data',
      },
      10000
    );
    if (!raw) return;

    const resolvedFormId = String(formId || raw.form_id || '');
    const formConfig = config?.selectedForms?.find((f) => String(f.formId) === resolvedFormId);
    if (!formConfig || !formConfig.active) return;

    const result = await ingestSingleMetaLead(
      { ...raw, form_id: resolvedFormId, form_name: formConfig.formName },
      { formConfig }
    );

    if (result.added && config) {
      formConfig.leadsCount = (Number(formConfig.leadsCount) || 0) + 1;
      formConfig.lastSyncAt = new Date();
      config.lastSyncAt = new Date();
      config.lastSuccessfulSyncAt = new Date();
      config.lastSyncStatus = 'SUCCESS';
      config.lastSyncMessage = `Live webhook: Added 1 new lead (${result.enquiry.name}) into pool`;
      await config.save();
    }
  } catch (err) {
    console.error(`[meta-webhook] Failed to ingest lead ${leadgenId}:`, err.message);
  }
}
