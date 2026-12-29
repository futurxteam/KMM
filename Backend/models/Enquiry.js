import mongoose from 'mongoose';

export const ENQUIRY_STATUS = Object.freeze({
  NOT_CONTACTED: 'NOT_CONTACTED',
  CONTACTED: 'CONTACTED',
});

export const ENQUIRY_SOURCE = Object.freeze({
  ENQUIRY_FORM: 'ENQUIRY_FORM',
  META: 'META',
});

const INDIAN_MOBILE_RX = /^[6-9]\d{9}$/;
const META_PHONE_RX = /^([6-9]\d{9}|\+?\d{7,15})$/;

const enquirySchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: Object.values(ENQUIRY_SOURCE),
      default: ENQUIRY_SOURCE.ENQUIRY_FORM,
      index: true,
    },
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 100 },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (this.source === ENQUIRY_SOURCE.META) {
            return !val || META_PHONE_RX.test(val);
          }
          return Boolean(val) && INDIAN_MOBILE_RX.test(val);
        },
        message: 'Phone number must be a valid mobile number',
      },
    },
    normalizedPhone: { type: String, trim: true, default: '', index: true },
    secondaryPhone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          if (this.source === ENQUIRY_SOURCE.META) {
            return META_PHONE_RX.test(val);
          }
          return INDIAN_MOBILE_RX.test(val);
        },
        message: 'Secondary phone number must be a valid 10-digit Indian mobile number',
      },
    },
    // Course NAME SNAPSHOT: stored at submission/ingestion time and never auto-overwritten on course rename/delete.
    course: { type: String, required: [true, 'Course is required'], trim: true },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
    email: { type: String, trim: true, lowercase: true, default: '' },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },

    // Meta Lead Ads Attribution Metadata (populated when source === 'META')
    metaLeadId: { type: String, trim: true },
    campaignId: { type: String, trim: true, default: '' },
    campaignName: { type: String, trim: true, default: '', index: true },
    adsetName: { type: String, trim: true, default: '' },
    adName: { type: String, trim: true, default: '' },
    formId: { type: String, trim: true, default: '', index: true },
    formName: { type: String, trim: true, default: '' },
    formTag: { type: String, trim: true, default: '' },
    platform: { type: String, trim: true, default: '' },
    metaCreatedTime: { type: Date, default: null },
    metaCustomFields: { type: mongoose.Schema.Types.Mixed, default: {} },

    status: {
      type: String,
      enum: Object.values(ENQUIRY_STATUS),
      default: ENQUIRY_STATUS.NOT_CONTACTED,
      index: true,
    },
    contactedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'PA', default: null },
    // Audit snapshot of the PA's name at the time of contact (survives PA deletion).
    contactedByName: { type: String, trim: true, default: '' },
    contactedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

enquirySchema.pre('save', function syncNormalizedPhone() {
  if (this.phone) {
    const digits = String(this.phone).replace(/\D/g, '');
    this.normalizedPhone = digits.length >= 10 ? digits.slice(-10) : digits;
  } else {
    this.normalizedPhone = '';
  }
});

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ status: 1, createdAt: -1 });
enquirySchema.index({ source: 1, createdAt: -1 });
enquirySchema.index({ campaignName: 1, createdAt: -1 });
enquirySchema.index({ course: 1, createdAt: -1 });
enquirySchema.index({ contactedAt: -1 });
enquirySchema.index({ contactedBy: 1, contactedAt: -1 });
enquirySchema.index({ phone: 1 });
enquirySchema.index({ secondaryPhone: 1 });
enquirySchema.index(
  { metaLeadId: 1 },
  { unique: true, partialFilterExpression: { metaLeadId: { $type: 'string', $gt: '' } } }
);

export default mongoose.model('Enquiry', enquirySchema);
