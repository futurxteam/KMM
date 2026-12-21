import mongoose from 'mongoose';

const selectedFormSchema = new mongoose.Schema(
  {
    formId: { type: String, required: true, trim: true },
    formName: { type: String, default: 'Meta Lead Form', trim: true },
    formTag: { type: String, default: '', trim: true },
    // Optional KMM Course name mapped to this Meta form for automatic pool categorization
    defaultCourse: { type: String, default: '', trim: true },
    campaignId: { type: String, default: '', trim: true },
    campaignName: { type: String, default: '', trim: true },
    campaignStatus: { type: String, default: '', trim: true },
    linkedCampaigns: [
      {
        campaignId: { type: String, default: '' },
        campaignName: { type: String, default: '' },
        campaignStatus: { type: String, default: '' },
        _id: false,
      },
    ],
    adName: { type: String, default: '', trim: true },
    status: { type: String, default: 'ACTIVE', trim: true },
    active: { type: Boolean, default: true },
    leadsCount: { type: Number, default: 0 },
    activatedAt: { type: Date, default: Date.now },
    lastSyncAt: { type: Date, default: null },
  },
  { _id: false }
);

const metaIntegrationSchema = new mongoose.Schema(
  {
    pageId: { type: String, default: '', trim: true },
    adAccountId: { type: String, default: '', trim: true },
    pageName: { type: String, default: 'KMM College', trim: true },
    accessToken: { type: String, default: '', trim: true },
    graphVersion: { type: String, default: 'v21.0', trim: true },
    autoSync: { type: Boolean, default: false },
    syncIntervalMinutes: { type: Number, default: 15, min: 5, max: 1440 },
    lastSyncAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: ['NEVER', 'SUCCESS', 'ERROR'], default: 'NEVER' },
    lastSyncMessage: { type: String, default: '' },
    lastSuccessfulSyncAt: { type: Date, default: null },
    selectedForms: [selectedFormSchema],
  },
  { timestamps: true }
);

export default mongoose.models.MetaIntegration || mongoose.model('MetaIntegration', metaIntegrationSchema);
