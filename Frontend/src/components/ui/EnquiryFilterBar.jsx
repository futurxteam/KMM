import { useMemo, useState } from 'react'
import { Search, SlidersHorizontal, ArrowUpDown, X } from 'lucide-react'
import DateFilter from './DateFilter'
import { formatDateFilterSummary, isFilterReady } from '../../utils/dateFilterUtils'
import Modal from './Modal'

export default function EnquiryFilterBar({
  searchInput,
  onSearchChange,
  source = '',
  onSourceChange,
  campaign = '',
  onCampaignChange,
  campaigns = [],
  formId = '',
  onFormIdChange,
  forms = [],
  platform = '',
  onPlatformChange,
  platforms = [],
  counts = null,
  course,
  onCourseChange,
  courses = [],
  status,
  onStatusChange,
  date,
  onDateChange,
  sort,
  onSortChange,
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draftSource, setDraftSource] = useState(source)
  const [draftCampaign, setDraftCampaign] = useState(campaign)
  const [draftFormId, setDraftFormId] = useState(formId)
  const [draftPlatform, setDraftPlatform] = useState(platform)
  const [draftCourse, setDraftCourse] = useState(course)
  const [draftStatus, setDraftStatus] = useState(status)
  const [draftDate, setDraftDate] = useState(date)

  const openSheet = () => {
    setDraftSource(source)
    setDraftCampaign(campaign)
    setDraftFormId(formId)
    setDraftPlatform(platform)
    setDraftCourse(course)
    setDraftStatus(status)
    setDraftDate(date)
    setSheetOpen(true)
  }

  const applyDraft = () => {
    onSourceChange?.(draftSource)
    onCampaignChange?.(draftSource === 'ENQUIRY_FORM' ? '' : draftCampaign)
    onFormIdChange?.(draftSource === 'ENQUIRY_FORM' ? '' : draftFormId)
    onPlatformChange?.(draftSource === 'ENQUIRY_FORM' ? '' : draftPlatform)
    onCourseChange(draftCourse)
    onStatusChange(draftStatus)
    if (isFilterReady(draftDate)) {
      onDateChange(draftDate)
    }
    setSheetOpen(false)
  }

  const resetAll = () => {
    setDraftSource('')
    setDraftCampaign('')
    setDraftFormId('')
    setDraftPlatform('')
    setDraftCourse('')
    setDraftStatus('')
    setDraftDate({ preset: 'all' })
    onSourceChange?.('')
    onCampaignChange?.('')
    onFormIdChange?.('')
    onPlatformChange?.('')
    onCourseChange('')
    onStatusChange('')
    onDateChange({ preset: 'all' })
    setSheetOpen(false)
  }

  const handleSourceSelect = (nextSource) => {
    onSourceChange?.(nextSource)
    if (nextSource === 'ENQUIRY_FORM') {
      onCampaignChange?.('')
      onFormIdChange?.('')
      onPlatformChange?.('')
    }
  }

  const visibleForms = useMemo(() => {
    if (!campaign) return forms
    return forms.filter((f) => !f.campaignName || f.campaignName === campaign)
  }, [forms, campaign])

  const draftVisibleForms = useMemo(() => {
    if (!draftCampaign) return forms
    return forms.filter((f) => !f.campaignName || f.campaignName === draftCampaign)
  }, [forms, draftCampaign])

  const selectedFormObj = useMemo(
    () => forms.find((f) => String(f.formId) === String(formId)),
    [forms, formId]
  )

  const showMetaDropdowns =
    source !== 'ENQUIRY_FORM' &&
    (source === 'META' || campaigns.length > 0 || forms.length > 0 || platforms.length > 0 || Boolean(campaign || formId || platform))

  const dateSummary = formatDateFilterSummary(date)
  const activeChips = [
    source && {
      key: 'source',
      label: `Source: ${source === 'META' ? 'Meta Ads' : 'Website Form'}`,
      clear: () => handleSourceSelect(''),
    },
    campaign && {
      key: 'campaign',
      label: `Campaign: ${campaign}`,
      clear: () => onCampaignChange?.(''),
    },
    formId && {
      key: 'formId',
      label: `Form: ${selectedFormObj?.formName || formId}`,
      clear: () => onFormIdChange?.(''),
    },
    platform && {
      key: 'platform',
      label: `Platform: ${platform}`,
      clear: () => onPlatformChange?.(''),
    },
    course && { key: 'course', label: `Course: ${course}`, clear: () => onCourseChange('') },
    status && {
      key: 'status',
      label: status === 'CONTACTED' ? 'Status: Contacted' : 'Status: Not Contacted',
      clear: () => onStatusChange(''),
    },
    dateSummary && {
      key: 'date',
      label: `Date: ${dateSummary}`,
      clear: () => onDateChange({ preset: 'all' }),
    },
  ].filter(Boolean)

  const activeCount = activeChips.length

  const sourceOptions = [
    { value: '', label: counts ? `All Pool (${counts.total})` : 'All Sources' },
    { value: 'ENQUIRY_FORM', label: counts ? `Website Form (${counts.enquiryForm})` : 'Website Form' },
    { value: 'META', label: counts ? `Meta Ads (${counts.meta})` : 'Meta Ads' },
  ]

  return (
    <div className="border-b border-slate-100 p-3.5 sm:p-4">
      {/* Desktop / Tablet Filter Bar (md and above) */}
      <div className="hidden space-y-3 md:block">
        {/* Source Quick Pills */}
        {onSourceChange && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              {sourceOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSourceSelect(opt.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    source === opt.value
                      ? 'bg-white text-brand-700 shadow-2xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={resetAll}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Reset filters ({activeCount})
              </button>
            )}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative md:col-span-2 xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by student name, phone, campaign, or form…"
              className="field pl-9 pr-8"
              aria-label="Search enquiries"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={course}
            onChange={(e) => onCourseChange(e.target.value)}
            className="field"
            aria-label="Filter by course"
          >
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            className="field"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="NOT_CONTACTED">Not contacted</option>
            <option value="CONTACTED">Contacted</option>
          </select>
        </div>

        {/* Campaign, Meta Form & Platform Filter Row */}
        {showMetaDropdowns && onCampaignChange && (
          <div className="grid gap-3 md:grid-cols-3">
            <select
              value={campaign}
              onChange={(e) => {
                onCampaignChange(e.target.value)
                onFormIdChange?.('')
              }}
              className="field"
              aria-label="Filter by Meta campaign"
            >
              <option value="">All Meta Campaigns</option>
              {campaigns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={formId}
              onChange={(e) => onFormIdChange?.(e.target.value)}
              className="field"
              aria-label="Filter by Meta Instant Form"
            >
              <option value="">All Meta Lead Forms</option>
              {visibleForms.map((f) => (
                <option key={f.formId} value={f.formId}>
                  {f.formTag ? `${f.formName} (${f.formTag})` : f.formName}
                </option>
              ))}
            </select>

            <select
              value={platform}
              onChange={(e) => onPlatformChange?.(e.target.value)}
              className="field"
              aria-label="Filter by Meta platform"
            >
              <option value="">All Platforms (FB / IG)</option>
              {(platforms.length ? platforms : ['Instagram', 'Facebook']).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <DateFilter value={date} onChange={onDateChange} />
          {!onSourceChange && activeCount > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-medium text-brand-600 hover:underline"
            >
              Reset filters ({activeCount})
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Filter Section (below md) */}
      <div className="space-y-2.5 md:hidden">
        {onSourceChange && (
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {sourceOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSourceSelect(opt.value)}
                className={`truncate rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                  source === opt.value
                    ? 'bg-white text-brand-700 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, phone, campaign…"
            className="field pl-9 pr-8"
            aria-label="Search enquiries"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSheet}
            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              activeCount > 0
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </button>

          <div className="relative flex-1">
            <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
              aria-label="Sort enquiries"
              className="field pl-8 text-xs font-medium"
            >
              <option value="desc">Newest First</option>
              <option value="asc">Oldest First</option>
            </select>
          </div>
        </div>

        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50/80 py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-brand-800"
              >
                <span className="max-w-[190px] truncate">{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.clear}
                  aria-label={`Remove ${chip.label}`}
                  className="rounded-full p-0.5 text-brand-600 hover:bg-brand-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 underline hover:text-slate-800"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Mobile Filter Bottom Sheet / Modal */}
      <Modal
        open={sheetOpen}
        title="Filter Enquiries"
        onClose={() => setSheetOpen(false)}
        footer={
          <>
            <button type="button" onClick={resetAll} className="btn-secondary flex-1">
              Reset Filters
            </button>
            <button
              type="button"
              onClick={applyDraft}
              disabled={!isFilterReady(draftDate)}
              className="btn-primary flex-1"
            >
              Apply Filters
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {onSourceChange && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Lead Source
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: '', label: 'All' },
                  { value: 'ENQUIRY_FORM', label: 'Web Form' },
                  { value: 'META', label: 'Meta Ads' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraftSource(opt.value)}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      draftSource === opt.value
                        ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {draftSource !== 'ENQUIRY_FORM' && onCampaignChange && (campaigns.length > 0 || forms.length > 0) && (
            <>
              <div>
                <label htmlFor="mf-campaign" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Meta Campaign
                </label>
                <select
                  id="mf-campaign"
                  value={draftCampaign}
                  onChange={(e) => {
                    setDraftCampaign(e.target.value)
                    setDraftFormId('')
                  }}
                  className="field"
                >
                  <option value="">All campaigns</option>
                  {campaigns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mf-form" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Meta Lead Form
                </label>
                <select
                  id="mf-form"
                  value={draftFormId}
                  onChange={(e) => setDraftFormId(e.target.value)}
                  className="field"
                >
                  <option value="">All forms</option>
                  {draftVisibleForms.map((f) => (
                    <option key={f.formId} value={f.formId}>
                      {f.formTag ? `${f.formName} (${f.formTag})` : f.formName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mf-platform" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Platform
                </label>
                <select
                  id="mf-platform"
                  value={draftPlatform}
                  onChange={(e) => setDraftPlatform(e.target.value)}
                  className="field"
                >
                  <option value="">All platforms</option>
                  {(platforms.length ? platforms : ['Instagram', 'Facebook']).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label htmlFor="mf-course" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Course
            </label>
            <select
              id="mf-course"
              value={draftCourse}
              onChange={(e) => setDraftCourse(e.target.value)}
              className="field"
            >
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Contact Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: '', label: 'All' },
                { value: 'NOT_CONTACTED', label: 'Not Contacted' },
                { value: 'CONTACTED', label: 'Contacted' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraftStatus(opt.value)}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    draftStatus === opt.value
                      ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Submission Date
            </label>
            <DateFilter value={draftDate} onChange={setDraftDate} stacked />
          </div>
        </div>
      </Modal>
    </div>
  )
}
