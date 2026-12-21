import { courseKey } from '../models/Course.js';
import { isValidEmail } from './validators.js';

/**
 * Normalizes Meta Lead Ads phone numbers:
 * - "p:+919876543210" / "+91 98765-43210" / "09876543210" -> "9876543210" (10-digit Indian format)
 * - "+971566014305" -> "+971566014305" (international format preserved)
 */
export function sanitizeMetaPhone(raw) {
  if (raw == null) return '';
  let cleaned = String(raw).trim();
  if (cleaned.toLowerCase().startsWith('p:')) {
    cleaned = cleaned.slice(2).trim();
  }
  cleaned = cleaned.replace(/[\s\-().]/g, '');
  if (!cleaned) return '';

  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return hasPlus ? `+${digits}` : `+${digits}`;
  }
  return '';
}

export function extractNormalizedPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function formatMetaPlatform(val) {
  if (!val) return 'Meta';
  const s = String(val).trim().toLowerCase();
  if (s === 'ig' || s === 'instagram') return 'Instagram';
  if (s === 'fb' || s === 'facebook') return 'Facebook';
  if (s === 'messenger' || s === 'msg') return 'Messenger';
  return String(val).trim();
}

function prettifyKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function prettifyValue(rawVal) {
  const v = String(rawVal ?? '').trim();
  if (!v) return '';
  // Meta enum slugs often use underscores like "bcom_finance" or "higher_secondary"
  if (/^[a-z0-9_]+$/i.test(v) && v.includes('_') && !v.includes('@')) {
    return v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return v;
}

function matchCourse(candidate, coursesList = []) {
  const raw = String(candidate || '').trim();
  if (!raw || !coursesList.length) return null;

  const cleanedKey = courseKey(raw.replace(/_/g, ' '));
  const exact = coursesList.find((c) => courseKey(c.name) === cleanedKey);
  if (exact) return exact;

  // Partial match if unique (e.g. "BCA (Computer Applications)" -> "BCA")
  const partial = coursesList.filter((c) => {
    const ck = courseKey(c.name);
    return ck && (cleanedKey.includes(ck) || ck.includes(cleanedKey));
  });
  if (partial.length === 1) return partial[0];
  return null;
}

const META_SYSTEM_KEYS = new Set([
  'id',
  'lead_id',
  'created_time',
  'ad_id',
  'ad_name',
  'adset_id',
  'adset_name',
  'campaign_id',
  'campaign_name',
  'form_id',
  'form_name',
  'is_organic',
  'platform',
]);

/**
 * Extracts a normalized KMM Enquiry payload from a raw Meta Graph API lead object
 */
export function extractMetaLead(rawLead, { formConfig = null, coursesList = [] } = {}) {
  if (!rawLead || typeof rawLead !== 'object') return null;

  const flat = { ...rawLead };
  if (Array.isArray(rawLead.field_data)) {
    for (const item of rawLead.field_data) {
      if (item?.name) {
        const val = Array.isArray(item.values) ? item.values.filter(Boolean).join(', ') : '';
        flat[item.name] = val;
      }
    }
  }
  delete flat.field_data;

  let metaLeadId = String(rawLead.id || flat.lead_id || '').trim();
  if (metaLeadId.startsWith('l:')) metaLeadId = metaLeadId.slice(2).trim();

  let fullName = '';
  let firstName = '';
  let lastName = '';
  let primaryPhone = '';
  let secondaryPhone = '';
  let email = '';
  let courseAnswer = '';
  let userNotes = '';
  const customFields = {};

  for (const [rawKey, rawVal] of Object.entries(flat)) {
    if (META_SYSTEM_KEYS.has(rawKey.toLowerCase())) continue;
    const val = rawVal != null ? String(rawVal).trim() : '';
    if (!val || val === '########') continue;

    const lower = rawKey.trim().toLowerCase();

    if (lower === 'full_name' || lower === 'name' || lower === 'fullname' || lower === 'student_name' || lower === 'candidate_name') {
      if (!fullName) fullName = val;
    } else if (lower === 'first_name' || lower === 'firstname') {
      firstName = val;
    } else if (lower === 'last_name' || lower === 'lastname') {
      lastName = val;
    } else if (
      lower === 'phone_number' ||
      lower === 'phone' ||
      lower === 'mobile' ||
      lower === 'mobile_number' ||
      lower === 'contact_number' ||
      lower === 'whatsapp_number' ||
      lower.includes('phone') ||
      lower.includes('mobile')
    ) {
      const sanitized = sanitizeMetaPhone(val);
      if (sanitized) {
        if (!primaryPhone) {
          primaryPhone = sanitized;
        } else if (!secondaryPhone && sanitized !== primaryPhone) {
          secondaryPhone = sanitized;
        }
      }
    } else if (lower === 'email' || lower === 'work_email' || lower.includes('email')) {
      const cleanMail = val.toLowerCase();
      if (!email && isValidEmail(cleanMail)) email = cleanMail;
    } else if (
      lower === 'course' ||
      lower === 'courses' ||
      lower.includes('preferred_course') ||
      lower.includes('select_course') ||
      lower.includes('course_interested') ||
      lower.includes('program') ||
      lower.includes('department') ||
      lower.includes('stream')
    ) {
      if (!courseAnswer) courseAnswer = prettifyValue(val);
      else customFields[prettifyKey(rawKey)] = prettifyValue(val);
    } else if (lower === 'notes' || lower === 'message' || lower === 'comments' || lower === 'remarks') {
      userNotes = val;
    } else {
      customFields[prettifyKey(rawKey)] = prettifyValue(val);
    }
  }

  if (!fullName && (firstName || lastName)) {
    fullName = `${firstName} ${lastName}`.trim();
  }
  if (!fullName && email) {
    fullName = email.split('@')[0];
  }
  if (!fullName) {
    fullName = 'Meta Prospect';
  }
  fullName = fullName.slice(0, 100);

  // Must have at least a phone, email, or real metaLeadId
  if (!primaryPhone && !email && !metaLeadId) return null;

  // Course resolution priority:
  // 1) Matched KMM course from lead's form answer
  // 2) Admin's configured defaultCourse on the Meta form (matched against KMM Course if active)
  // 3) Lead's raw course answer
  // 4) Form tag or form name
  let resolvedCourseName = '';
  let resolvedCourseId = null;

  const matchedFromAnswer = matchCourse(courseAnswer, coursesList);
  if (matchedFromAnswer) {
    resolvedCourseName = matchedFromAnswer.name;
    resolvedCourseId = matchedFromAnswer._id || null;
  } else if (formConfig?.defaultCourse) {
    const matchedFromDefault = matchCourse(formConfig.defaultCourse, coursesList);
    resolvedCourseName = matchedFromDefault ? matchedFromDefault.name : formConfig.defaultCourse;
    resolvedCourseId = matchedFromDefault?._id || null;
    if (courseAnswer && courseAnswer.toLowerCase() !== resolvedCourseName.toLowerCase()) {
      customFields['Requested Course'] = courseAnswer;
    }
  } else if (courseAnswer) {
    resolvedCourseName = courseAnswer.slice(0, 120);
  } else {
    resolvedCourseName = (formConfig?.formTag || formConfig?.formName || 'Meta Lead Enquiry').slice(0, 120);
  }

  const noteParts = [];
  if (userNotes) noteParts.push(userNotes);
  for (const [k, v] of Object.entries(customFields)) {
    if (v) noteParts.push(`${k}: ${v}`);
  }
  const combinedNotes = noteParts.join(' | ').slice(0, 2000);

  const formId = String(rawLead.form_id || formConfig?.formId || '').trim();
  const formName = String(rawLead.form_name || formConfig?.formName || 'Meta Lead Form').trim();
  const formTag = String(formConfig?.formTag || '').trim();
  const campaignId = String(rawLead.campaign_id || formConfig?.campaignId || '').trim();
  const campaignName = String(rawLead.campaign_name || formConfig?.campaignName || '').trim();
  const adsetName = String(rawLead.adset_name || '').trim();
  const adName = String(rawLead.ad_name || formConfig?.adName || '').trim();
  const platform = formatMetaPlatform(rawLead.platform || 'Meta');
  const createdDate = rawLead.created_time ? new Date(rawLead.created_time) : new Date();
  const validCreatedDate = Number.isNaN(createdDate.getTime()) ? new Date() : createdDate;

  return {
    metaLeadId: metaLeadId || undefined,
    name: fullName,
    phone: primaryPhone,
    normalizedPhone: extractNormalizedPhone(primaryPhone),
    secondaryPhone,
    course: resolvedCourseName,
    courseId: resolvedCourseId,
    email,
    notes: combinedNotes,
    campaignId,
    campaignName,
    adsetName,
    adName,
    formId,
    formName,
    formTag,
    platform,
    metaCreatedTime: validCreatedDate,
    metaCustomFields: customFields,
  };
}
