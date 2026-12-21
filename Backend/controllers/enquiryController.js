import Enquiry, { ENQUIRY_SOURCE } from '../models/Enquiry.js';
import Course, { courseKey } from '../models/Course.js';
import PA from '../models/PA.js';
import MetaIntegration from '../models/MetaIntegration.js';
import { ApiError, ok, asyncHandler } from '../utils/response.js';
import { normalizePhone, isValidEmail, str, escapeRegex } from '../utils/validators.js';
import { resolveRange, createdAtMatch } from '../services/dateRange.js';

export const createEnquiry = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const errors = {};

  const name = str(body.name);
  if (!name) errors.name = 'Name is required';
  else if (name.length > 100) errors.name = 'Name is too long';

  const phoneRaw = str(String(body.phone ?? ''));
  const secRaw = str(String(body.secondaryPhone ?? ''));
  const phone = normalizePhone(phoneRaw);
  const secondaryPhone = normalizePhone(secRaw);
  if (!phoneRaw) errors.phone = 'Phone number is required';
  else if (!phone) errors.phone = 'Enter a valid 10-digit Indian mobile number';
  if (!secRaw) errors.secondaryPhone = 'Secondary phone number is required';
  else if (!secondaryPhone) errors.secondaryPhone = 'Enter a valid 10-digit Indian mobile number';

  const courseInput = str(body.course);
  let course = null;
  if (!courseInput) errors.course = 'Course is required';
  else {
    // Must be an ACTIVE course in the database; the canonical name is stored as a snapshot.
    course = await Course.findOne({ nameKey: courseKey(courseInput), isActive: true });
    if (!course) errors.course = 'Please select a valid course';
  }

  const email = str(body.email);
  if (email && !isValidEmail(email)) errors.email = 'Enter a valid email address';

  const notes = str(body.notes);
  if (notes.length > 1000) errors.notes = 'Notes must be at most 1000 characters';

  if (Object.keys(errors).length) throw new ApiError(400, 'Validation failed', errors);

  // Status/contactedBy/contactedAt/source are never accepted from the public client.
  const enquiry = await Enquiry.create({
    source: ENQUIRY_SOURCE.ENQUIRY_FORM,
    name,
    phone,
    secondaryPhone,
    course: course.name,
    courseId: course._id,
    email,
    notes,
  });
  ok(res, { enquiry }, 'Enquiry submitted successfully', 201);
});

export const toAdminDto = (e, existingPaIds) => ({
  id: e._id,
  source: e.source === ENQUIRY_SOURCE.META ? ENQUIRY_SOURCE.META : ENQUIRY_SOURCE.ENQUIRY_FORM,
  name: e.name,
  phone: e.phone,
  secondaryPhone: e.secondaryPhone || '',
  course: e.course,
  email: e.email,
  notes: e.notes,
  metaLeadId: e.metaLeadId || '',
  campaignId: e.campaignId || '',
  campaignName: e.campaignName || '',
  adsetName: e.adsetName || '',
  adName: e.adName || '',
  formId: e.formId || '',
  formName: e.formName || '',
  formTag: e.formTag || '',
  platform: e.platform || '',
  metaCreatedTime: e.metaCreatedTime || null,
  metaCustomFields: e.metaCustomFields || {},
  status: e.status,
  createdAt: e.createdAt,
  contactedAt: e.contactedAt,
  // Name comes from the immutable snapshot, so history survives PA deletion.
  contactedBy: e.contactedBy
    ? { id: e.contactedBy, name: e.contactedByName || 'Unknown PA', deleted: !existingPaIds.has(String(e.contactedBy)) }
    : null,
});

// Shared (Admin + PA) read-only enquiry listing with server-side search/filter/sort/pagination.
export const listEnquiries = asyncHandler(async (req, res) => {
  const q = req.query || {};
  const filter = { ...createdAtMatch(resolveRange(q)) };

  const search = str(q.search).slice(0, 100);
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const digits = search.replace(/[\s\-+()]/g, '');
    const or = [
      { name: rx },
      { email: rx },
      { campaignName: rx },
      { formName: rx },
      { formTag: rx },
    ];
    if (/^\d{3,}$/.test(digits)) {
      const drx = new RegExp(escapeRegex(digits.replace(/^(\+?91|0)(?=\d{10}$)/, '')));
      or.push({ phone: drx }, { secondaryPhone: drx }, { normalizedPhone: drx });
    }
    filter.$or = or;
  }

  const source = str(q.source);
  if (source) {
    if (!Object.values(ENQUIRY_SOURCE).includes(source)) {
      throw new ApiError(400, 'Invalid source');
    }
    // Legacy enquiries created prior to source field have no `source` stored; treat non-META as ENQUIRY_FORM.
    filter.source = source === ENQUIRY_SOURCE.META ? ENQUIRY_SOURCE.META : { $ne: ENQUIRY_SOURCE.META };
  }

  const course = str(q.course);
  if (course) filter.course = course;

  const campaign = str(q.campaign);
  if (campaign) filter.campaignName = campaign;

  const formId = str(q.formId);
  if (formId) filter.formId = formId;

  const platform = str(q.platform);
  if (platform) filter.platform = platform;

  const status = str(q.status);
  if (status) {
    if (!['NOT_CONTACTED', 'CONTACTED'].includes(status)) throw new ApiError(400, 'Invalid status');
    filter.status = status;
  }

  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 10));
  const sortDir = str(q.sort) === 'asc' ? 1 : -1;

  const [total, rows] = await Promise.all([
    Enquiry.countDocuments(filter),
    Enquiry.find(filter)
      .sort({ createdAt: sortDir, _id: sortDir })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  const paIds = [...new Set(rows.filter((r) => r.contactedBy).map((r) => String(r.contactedBy)))];
  const existing = new Set((await PA.find({ _id: { $in: paIds } }).select('_id').lean()).map((p) => String(p._id)));

  ok(res, {
    enquiries: rows.map((r) => toAdminDto(r, existing)),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// Distinct course names present in enquiries (includes names of deleted/renamed courses) for the filter dropdown.
export const enquiryCourseNames = asyncHandler(async (_req, res) => {
  const names = await Enquiry.distinct('course');
  ok(res, { courses: names.filter(Boolean).sort((a, b) => a.localeCompare(b)) });
});

// Unified filter options for the Enquiries Pool (courses, Meta campaigns, forms, platforms & source counts).
export const enquiryFilterOptions = asyncHandler(async (_req, res) => {
  const [courses, enquiryCampaigns, formsAgg, platforms, totalCount, metaCount, metaDoc] = await Promise.all([
    Enquiry.distinct('course'),
    Enquiry.distinct('campaignName', { source: ENQUIRY_SOURCE.META, campaignName: { $nin: ['', null] } }),
    Enquiry.aggregate([
      { $match: { source: ENQUIRY_SOURCE.META, formId: { $nin: ['', null] } } },
      {
        $group: {
          _id: '$formId',
          formName: { $first: '$formName' },
          formTag: { $first: '$formTag' },
          campaignName: { $first: '$campaignName' },
          count: { $sum: 1 },
        },
      },
    ]),
    Enquiry.distinct('platform', { source: ENQUIRY_SOURCE.META, platform: { $nin: ['', null] } }),
    Enquiry.countDocuments({}),
    Enquiry.countDocuments({ source: ENQUIRY_SOURCE.META }),
    MetaIntegration.findOne().select('selectedForms').lean(),
  ]);

  const campaignSet = new Set(enquiryCampaigns.filter(Boolean).map((c) => String(c).trim()));
  const formMap = new Map();

  for (const f of formsAgg) {
    formMap.set(String(f._id), {
      formId: String(f._id),
      formName: f.formName || 'Meta Lead Form',
      formTag: f.formTag || '',
      campaignName: f.campaignName || '',
      count: f.count || 0,
    });
  }

  for (const sf of metaDoc?.selectedForms || []) {
    if (sf.campaignName) campaignSet.add(String(sf.campaignName).trim());
    if (sf.formId && !formMap.has(String(sf.formId))) {
      formMap.set(String(sf.formId), {
        formId: String(sf.formId),
        formName: sf.formName || 'Meta Lead Form',
        formTag: sf.formTag || '',
        campaignName: sf.campaignName || '',
        count: 0,
      });
    }
  }

  ok(res, {
    courses: courses.filter(Boolean).sort((a, b) => a.localeCompare(b)),
    campaigns: [...campaignSet].filter(Boolean).sort((a, b) => a.localeCompare(b)),
    forms: [...formMap.values()].sort((a, b) => a.formName.localeCompare(b.formName)),
    platforms: platforms.filter(Boolean).sort((a, b) => a.localeCompare(b)),
    counts: {
      total: totalCount,
      meta: metaCount,
      enquiryForm: Math.max(0, totalCount - metaCount),
    },
  });
});

export const listAdmin = listEnquiries;
