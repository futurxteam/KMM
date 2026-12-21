import MetaIntegration from '../models/MetaIntegration.js';
import { syncMetaLeads } from './metaLeadService.js';

let timer = null;
let running = false;

export function startMetaPoller() {
  if (process.env.NODE_ENV === 'test' || timer) return;

  // Check every 60 seconds; run sync whenever autoSync is enabled and syncIntervalMinutes has elapsed
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const config = await MetaIntegration.findOne().select(
        'autoSync accessToken pageId syncIntervalMinutes lastSyncAt'
      ).lean();
      if (!config || !config.autoSync || !config.accessToken || !config.pageId) return;

      const intervalMs = Math.max(5, Number(config.syncIntervalMinutes) || 15) * 60 * 1000;
      const last = config.lastSyncAt ? new Date(config.lastSyncAt).getTime() : 0;
      if (Date.now() - last < intervalMs) return;

      const result = await syncMetaLeads();
      if (result.addedCount > 0) {
        console.log(`[meta-poller] Added +${result.addedCount} new Meta leads into Enquiries Pool.`);
      }
    } catch (err) {
      console.error('[meta-poller] Sync error:', err.message);
    } finally {
      running = false;
    }
  }, 60 * 1000);

  if (typeof timer.unref === 'function') timer.unref();
  console.log('[meta-poller] Background Meta Lead Ads poller active (standby unless Auto-Sync is enabled).');
}

export function stopMetaPoller() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
