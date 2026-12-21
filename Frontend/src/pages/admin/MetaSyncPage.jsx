import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  KeyRound,
  Layers,
  Loader2,
  Megaphone,
  RefreshCw,
  Save,
  Search,
  Webhook,
} from 'lucide-react'
import { Card, EmptyState, ErrorState, Spinner, StatCard } from '../../components/ui/Common'
import Modal from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import api, { getErrorInfo } from '../../services/api'
import { listCoursesAdmin, metaService } from '../../services/adminService'
import { fmtDateTime } from '../../utils/format'

export default function MetaSyncPage() {
  const toast = useToast()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [config, setConfig] = useState(null)
  const [courses, setCourses] = useState([])

  const [activeTab, setActiveTab] = useState('forms') // 'forms' | 'credentials'

  // Credentials state
  const [pageName, setPageName] = useState('KMM College')
  const [pageId, setPageId] = useState('')
  const [adAccountId, setAdAccountId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [autoSync, setAutoSync] = useState(false)
  const [syncIntervalMinutes, setSyncIntervalMinutes] = useState(15)
  const [savingConfig, setSavingConfig] = useState(false)
  const [subscribingWebhook, setSubscribingWebhook] = useState(false)

  // Forms & Campaign Manager state
  const [forms, setForms] = useState([])
  const [formsDirty, setFormsDirty] = useState(false)
  const [fetchingForms, setFetchingForms] = useState(false)
  const [savingForms, setSavingForms] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [campaignNotice, setCampaignNotice] = useState('')
  const [formSearch, setFormSearch] = useState('')
  const [campaignFilter, setCampaignFilter] = useState('')
  const [activeStateFilter, setActiveStateFilter] = useState('ALL') // 'ALL' | 'ACTIVE' | 'INACTIVE'
  const [collapsedCampaigns, setCollapsedCampaigns] = useState({})

  // Form Preview & Selective Import Modal
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewData, setPreviewData] = useState(null)
  const [selectedLeadKeys, setSelectedLeadKeys] = useState(new Set())
  const [importingLeads, setImportingLeads] = useState(false)

  const [copiedField, setCopiedField] = useState('')

  const webhookCallbackUrl = useMemo(() => {
    const base = (api.defaults.baseURL || '').replace(/\/+$/, '')
    return `${base}/meta/webhook`
  }, [])

  const applyLoadedConfig = (cfg) => {
    setConfig(cfg)
    setPageName(cfg.pageName || 'KMM College')
    setPageId(cfg.pageId || '')
    setAdAccountId(cfg.adAccountId || '')
    setAutoSync(Boolean(cfg.autoSync))
    setSyncIntervalMinutes(cfg.syncIntervalMinutes || 15)
    setForms(cfg.selectedForms || [])
    setFormsDirty(false)
  }

  const loadInitial = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [metaRes, coursesRes] = await Promise.all([
        metaService.getConfig(),
        listCoursesAdmin().catch(() => ({ courses: [] })),
      ])
      const cfg = metaRes?.config || {}
      applyLoadedConfig(cfg)
      setCourses((coursesRes?.courses || []).filter((c) => c.isActive !== false))
      if (!cfg.hasToken || !(cfg.selectedForms || []).length) {
        setActiveTab('credentials')
      } else {
        setActiveTab('forms')
      }
    } catch (err) {
      setLoadError(getErrorInfo(err).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInitial()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(key)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopiedField(''), 2000)
    } catch {
      toast.error('Failed to copy')
    }
  }

  const handleSaveCredentials = async (e) => {
    e?.preventDefault()
    setSavingConfig(true)
    try {
      const payload = {
        pageName: pageName.trim() || 'KMM College',
        pageId: pageId.trim(),
        adAccountId: adAccountId.trim(),
        autoSync,
        syncIntervalMinutes: Number(syncIntervalMinutes) || 15,
      }
      if (accessToken.trim()) {
        payload.accessToken = accessToken.trim()
      }
      const res = await metaService.saveConfig(payload)
      if (res?.config) applyLoadedConfig(res.config)
      setAccessToken('')
      toast.success('Meta integration settings saved')
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setSavingConfig(false)
    }
  }

  const handleFetchForms = async () => {
    setFetchingForms(true)
    setCampaignNotice('')
    try {
      const payload = {}
      if (pageId.trim()) payload.pageId = pageId.trim()
      if (adAccountId.trim()) payload.adAccountId = adAccountId.trim()
      if (accessToken.trim()) payload.accessToken = accessToken.trim()

      const res = await metaService.fetchForms(payload)
      if (res?.config) {
        applyLoadedConfig(res.config)
      } else if (res?.forms) {
        setForms(res.forms)
        setFormsDirty(false)
      }
      setAccessToken('')
      setActiveTab('forms')
      const warnings = [res?.adAccountWarning, res?.leadLookupWarning].filter(Boolean).join(' • ')
      if (warnings) setCampaignNotice(warnings)
      toast.success(
        `Fetched ${res?.formsCount ?? res?.forms?.length ?? 0} Meta Lead Form(s) (${res?.mappedCampaignsCount ?? 0} linked to campaigns)`
      )
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setFetchingForms(false)
    }
  }

  const updateFormField = (formId, patch) => {
    setForms((prev) => prev.map((f) => (String(f.formId) === String(formId) ? { ...f, ...patch } : f)))
    setFormsDirty(true)
  }

  const toggleAllInList = (formIds, nextActive) => {
    const idSet = new Set(formIds.map(String))
    setForms((prev) => prev.map((f) => (idSet.has(String(f.formId)) ? { ...f, active: nextActive } : f)))
    setFormsDirty(true)
  }

  const handleSaveForms = async () => {
    setSavingForms(true)
    try {
      const res = await metaService.saveForms(forms)
      if (res?.config) applyLoadedConfig(res.config)
      else setFormsDirty(false)
      toast.success(`Saved ${forms.filter((f) => f.active).length} enabled form(s) for pool ingestion`)
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setSavingForms(false)
    }
  }

  const handleSyncNow = async (forceFullSync = false) => {
    setSyncing(true)
    try {
      // If form toggles/course mappings were modified, persist them before syncing
      if (formsDirty) {
        await metaService.saveForms(forms)
        setFormsDirty(false)
      }
      const res = await metaService.syncNow({ forceFullSync })
      toast.success(
        res?.addedCount > 0
          ? `Added ${res.addedCount} new Meta lead(s) into the Enquiries Pool!`
          : `Pool is up to date (${res?.duplicatesCount ?? 0} existing leads skipped)`
      )
      const refreshed = await metaService.getConfig()
      if (refreshed?.config) applyLoadedConfig(refreshed.config)
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setSyncing(false)
    }
  }

  const handleSubscribeWebhook = async () => {
    setSubscribingWebhook(true)
    try {
      await metaService.subscribeWebhook()
      toast.success('Facebook Page subscribed to real-time Meta Leadgen Webhooks!')
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setSubscribingWebhook(false)
    }
  }

  const openPreviewModal = async (form) => {
    setPreviewOpen(true)
    setPreviewLoading(true)
    setPreviewData(null)
    setSelectedLeadKeys(new Set())
    try {
      const res = await metaService.previewFormLeads(form.formId)
      setPreviewData(res)
      const defaultSelected = new Set(
        (res?.leads || [])
          .map((l, idx) => ({ key: l.metaLeadId || `idx_${idx}`, state: l.poolState }))
          .filter((x) => x.state === 'NEW')
          .map((x) => x.key)
      )
      setSelectedLeadKeys(defaultSelected)
    } catch (err) {
      toast.error(getErrorInfo(err).message)
      setPreviewOpen(false)
    } finally {
      setPreviewLoading(false)
    }
  }

  const toggleLeadSelection = (key) => {
    setSelectedLeadKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleImportSelected = async () => {
    if (!previewData?.leads?.length || selectedLeadKeys.size === 0) return
    setImportingLeads(true)
    try {
      const toImport = previewData.leads.filter((l, idx) =>
        selectedLeadKeys.has(l.metaLeadId || `idx_${idx}`)
      )
      const res = await metaService.importSelectedLeads(toImport)
      toast.success(
        `Imported ${res?.addedCount ?? 0} lead(s) into Enquiries Pool (${res?.skippedCount ?? 0} skipped)`
      )
      setPreviewOpen(false)
      const refreshed = await metaService.getConfig()
      if (refreshed?.config) applyLoadedConfig(refreshed.config)
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setImportingLeads(false)
    }
  }

  // Distinct campaign names for filtering inside the forms manager
  const distinctCampaigns = useMemo(() => {
    const set = new Set()
    for (const f of forms) {
      if (f.campaignName) set.add(f.campaignName)
      for (const lc of f.linkedCampaigns || []) {
        if (lc.campaignName) set.add(lc.campaignName)
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [forms])

  // Group filtered forms by Campaign Name
  const campaignGroups = useMemo(() => {
    const q = formSearch.trim().toLowerCase()
    const filtered = forms.filter((f) => {
      if (activeStateFilter === 'ACTIVE' && !f.active) return false
      if (activeStateFilter === 'INACTIVE' && f.active) return false
      if (campaignFilter) {
        const matchesPrimary = f.campaignName === campaignFilter
        const matchesLinked = (f.linkedCampaigns || []).some((lc) => lc.campaignName === campaignFilter)
        if (!matchesPrimary && !matchesLinked) return false
      }
      if (q) {
        const hay = `${f.formName} ${f.formId} ${f.campaignName} ${f.formTag} ${f.defaultCourse}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const map = new Map()
    for (const f of filtered) {
      const groupName = f.campaignName || 'Unlinked / Organic Instant Forms'
      if (!map.has(groupName)) {
        map.set(groupName, {
          key: groupName,
          campaignName: groupName,
          isUnlinked: !f.campaignName,
          campaignStatus: f.campaignStatus || '',
          forms: [],
        })
      }
      const g = map.get(groupName)
      if (f.campaignStatus === 'ACTIVE') g.campaignStatus = 'ACTIVE'
      g.forms.push(f)
    }

    return [...map.values()].sort((a, b) => {
      if (a.isUnlinked !== b.isUnlinked) return a.isUnlinked ? 1 : -1
      return a.campaignName.localeCompare(b.campaignName)
    })
  }, [forms, formSearch, campaignFilter, activeStateFilter])

  if (loading) return <Spinner label="Loading Meta Lead Ads configuration…" />
  if (loadError) return <ErrorState message={loadError} onRetry={loadInitial} />

  const activeFormsCount = forms.filter((f) => f.active).length
  const mappedCampaignCount = distinctCampaigns.length

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Meta Lead Ads Sync</h2>
          <p className="text-sm text-slate-500">
            Sync Facebook & Instagram Instant Form leads directly into the shared Enquiries Pool for PA follow-up.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/enquiries?source=META" className="btn-secondary text-xs sm:text-sm">
            View Meta Leads in Pool
          </Link>
          <button
            type="button"
            onClick={() => handleSyncNow(true)}
            disabled={syncing || !config?.hasToken || activeFormsCount === 0}
            className="btn-secondary text-xs sm:text-sm"
            title="Fetch all historical submissions from currently enabled forms (skips duplicates)"
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            <span>Full Re-Sync</span>
          </button>
          <button
            type="button"
            onClick={() => handleSyncNow(false)}
            disabled={syncing || !config?.hasToken || activeFormsCount === 0}
            className="btn-primary text-xs sm:text-sm"
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span>{syncing ? 'Syncing Pool…' : 'Sync New Leads Now'}</span>
          </button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          title="Meta Connection"
          value={config?.hasToken ? 'Connected' : 'Not Configured'}
          icon={KeyRound}
          tone={config?.hasToken ? 'green' : 'amber'}
          hint={config?.pageId ? `${config.pageName} (${config.pageId})` : 'Add Page ID & Token'}
        />
        <StatCard
          title="Enabled Forms"
          value={`${activeFormsCount} / ${forms.length}`}
          icon={Layers}
          tone="brand"
          hint={activeFormsCount > 0 ? 'Routing into Enquiries Pool' : 'Enable forms to sync'}
        />
        <StatCard
          title="Detected Campaigns"
          value={String(mappedCampaignCount)}
          icon={Megaphone}
          tone="violet"
          hint="Filterable in Enquiries Pool"
        />
        <StatCard
          title="Last Pool Sync"
          value={
            config?.lastSyncStatus === 'SUCCESS'
              ? 'Success'
              : config?.lastSyncStatus === 'ERROR'
                ? 'Error'
                : 'Never'
          }
          icon={Clock}
          tone={
            config?.lastSyncStatus === 'SUCCESS'
              ? 'sky'
              : config?.lastSyncStatus === 'ERROR'
                ? 'rose'
                : 'amber'
          }
          hint={config?.lastSyncAt ? fmtDateTime(config.lastSyncAt) : 'No sync run yet'}
        />
      </div>

      {config?.lastSyncMessage && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm ${
            config.lastSyncStatus === 'ERROR'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {config.lastSyncStatus === 'ERROR' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span>{config.lastSyncMessage}</span>
          </div>
          {config.autoSync && (
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200">
              Auto-Sync: Every {config.syncIntervalMinutes}m
            </span>
          )}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('forms')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'forms'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Campaigns & Lead Forms ({forms.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('credentials')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'credentials'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          API Credentials & Webhook
        </button>
      </div>

      {/* TAB 1: CAMPAIGNS & LEAD FORMS */}
      {activeTab === 'forms' && (
        <Card
          title="Meta Campaigns & Instant Forms"
          subtitle="Toggle which forms load into the KMM Enquiries Pool and map each form to a KMM Course."
          padded={false}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleFetchForms}
                disabled={fetchingForms}
                className="btn-secondary !min-h-[36px] !px-3 !py-1.5 text-xs"
              >
                {fetchingForms ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                <span>Refresh Forms from Meta</span>
              </button>
              <button
                type="button"
                onClick={handleSaveForms}
                disabled={savingForms || !forms.length}
                className="btn-primary !min-h-[36px] !px-3 !py-1.5 text-xs"
              >
                {savingForms ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{formsDirty ? 'Save Form Changes*' : 'Save Form Settings'}</span>
              </button>
            </div>
          }
        >
          {campaignNotice && (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              <strong>Note:</strong> {campaignNotice}
            </div>
          )}

          {!forms.length ? (
            <EmptyState
              icon={Megaphone}
              title="No Meta Lead Forms loaded yet"
              message="Configure your Facebook Page ID & Access Token, then click Fetch Forms to load your campaigns and Instant Forms."
              action={
                <button
                  type="button"
                  onClick={() => (config?.hasToken ? handleFetchForms() : setActiveTab('credentials'))}
                  className="btn-primary"
                >
                  {config?.hasToken ? 'Fetch Forms from Meta' : 'Configure API Credentials'}
                </button>
              }
            />
          ) : (
            <div>
              {/* Filter & Bulk Controls Bar */}
              <div className="grid gap-3 border-b border-slate-100 bg-slate-50/50 p-4 md:grid-cols-4">
                <div className="relative md:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={formSearch}
                    onChange={(e) => setFormSearch(e.target.value)}
                    placeholder="Search by form name, campaign, tag, or ID…"
                    className="field pl-9"
                  />
                </div>
                <select
                  value={campaignFilter}
                  onChange={(e) => setCampaignFilter(e.target.value)}
                  className="field"
                  aria-label="Filter forms by campaign"
                >
                  <option value="">All Campaigns ({distinctCampaigns.length})</option>
                  {distinctCampaigns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={activeStateFilter}
                  onChange={(e) => setActiveStateFilter(e.target.value)}
                  className="field"
                  aria-label="Filter forms by sync state"
                >
                  <option value="ALL">All Forms ({forms.length})</option>
                  <option value="ACTIVE">Enabled Only ({activeFormsCount})</option>
                  <option value="INACTIVE">Disabled Only ({forms.length - activeFormsCount})</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-600">
                <span>
                  Showing <strong>{campaignGroups.reduce((s, g) => s + g.forms.length, 0)}</strong> form(s) across{' '}
                  <strong>{campaignGroups.length}</strong> campaign group(s)
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleAllInList(forms.map((f) => f.formId), true)}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    Enable All
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAllInList(forms.map((f) => f.formId), false)}
                    className="font-semibold text-slate-500 hover:underline"
                  >
                    Disable All
                  </button>
                </div>
              </div>

              {/* Campaign Accordion Groups */}
              <div className="divide-y divide-slate-200">
                {campaignGroups.map((group) => {
                  const collapsed = Boolean(collapsedCampaigns[group.key])
                  const groupFormIds = group.forms.map((f) => f.formId)
                  const enabledInGroup = group.forms.filter((f) => f.active).length
                  const allGroupActive = enabledInGroup === group.forms.length

                  return (
                    <div key={group.key} className="bg-white">
                      {/* Campaign Group Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedCampaigns((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                          }
                          className="flex min-w-0 items-center gap-2 text-left"
                        >
                          {collapsed ? (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                          )}
                          <Megaphone className="h-4 w-4 shrink-0 text-brand-600" />
                          <span className="truncate text-sm font-bold text-slate-900">{group.campaignName}</span>
                          {group.campaignStatus && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                group.campaignStatus === 'ACTIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {group.campaignStatus}
                            </span>
                          )}
                        </button>

                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-slate-500">
                            {enabledInGroup}/{group.forms.length} enabled
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleAllInList(groupFormIds, !allGroupActive)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {allGroupActive ? 'Pause Group' : 'Enable Group'}
                          </button>
                        </div>
                      </div>

                      {/* Forms inside Campaign */}
                      {!collapsed && (
                        <div className="divide-y divide-slate-100">
                          {group.forms.map((form) => (
                            <div
                              key={form.formId}
                              className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/50 lg:flex-row lg:items-center lg:justify-between"
                            >
                              {/* Left: Toggle + Form Metadata */}
                              <div className="flex min-w-0 items-start gap-3">
                                <input
                                  type="checkbox"
                                  checked={Boolean(form.active)}
                                  onChange={(e) => updateFormField(form.formId, { active: e.target.checked })}
                                  aria-label={`Enable ${form.formName}`}
                                  className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-slate-900">{form.formName}</span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                        form.active
                                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                                          : 'bg-slate-100 text-slate-500'
                                      }`}
                                    >
                                      {form.active ? 'Sync ON' : 'Paused'}
                                    </span>
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                      ID: {form.formId}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Meta Submissions: <strong>{form.leadsCount ?? 0}</strong>
                                    {form.adName && ` · Ad: ${form.adName}`}
                                    {form.lastSyncAt && ` · Last Synced: ${fmtDateTime(form.lastSyncAt)}`}
                                  </p>
                                </div>
                              </div>

                              {/* Right: Default Course Mapping + Form Tag + Preview Button */}
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:w-[540px] lg:shrink-0">
                                <div>
                                  <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                    Map to KMM Course
                                  </label>
                                  <select
                                    value={form.defaultCourse || ''}
                                    onChange={(e) => updateFormField(form.formId, { defaultCourse: e.target.value })}
                                    className="field !min-h-[36px] !py-1 text-xs"
                                  >
                                    <option value="">Auto (Lead Answer / Form)</option>
                                    {courses.map((c) => (
                                      <option key={c.id || c.name} value={c.name}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                    Custom Tag (Optional)
                                  </label>
                                  <input
                                    value={form.formTag || ''}
                                    onChange={(e) => updateFormField(form.formId, { formTag: e.target.value })}
                                    placeholder="e.g. Admission 2026"
                                    className="field !min-h-[36px] !py-1 text-xs"
                                  />
                                </div>

                                <div className="flex items-end">
                                  <button
                                    type="button"
                                    onClick={() => openPreviewModal(form)}
                                    className="btn-secondary !min-h-[36px] w-full !px-3 !py-1 text-xs"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>Preview & Import</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: CREDENTIALS & WEBHOOK */}
      {activeTab === 'credentials' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card
            title="Meta Graph API Credentials"
            subtitle="Connect your Facebook Page & Ad Account to discover campaigns and sync leads into the pool."
            className="lg:col-span-2"
          >
            <form onSubmit={handleSaveCredentials} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Page Display Name
                  </label>
                  <input
                    value={pageName}
                    onChange={(e) => setPageName(e.target.value)}
                    placeholder="KMM College"
                    className="field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Facebook Page ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={pageId}
                    onChange={(e) => setPageId(e.target.value)}
                    placeholder="e.g. 104829104918234"
                    className="field font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Ad Account ID <span className="text-xs font-normal text-slate-400">(optional — auto-discovered for campaign mapping)</span>
                </label>
                <input
                  value={adAccountId}
                  onChange={(e) => setAdAccountId(e.target.value)}
                  placeholder="e.g. act_123456789012345"
                  className="field font-mono"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Page / System User Access Token <span className="text-red-500">*</span>
                  </label>
                  {config?.hasToken && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                      Saved: {config.maskedToken}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={
                    config?.hasToken
                      ? 'Leave blank to keep existing saved token, or paste a new long-lived token…'
                      : 'Paste your Meta Page Access Token or System User Token (leads_retrieval, pages_manage_ads, ads_read)…'
                  }
                  className="field font-mono text-xs"
                />
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Enable Background Auto-Sync Poller</p>
                    <p className="text-xs text-slate-500">
                      Automatically checks active Meta forms and loads new leads into the pool on a schedule.
                    </p>
                  </div>
                </label>

                <select
                  value={syncIntervalMinutes}
                  onChange={(e) => setSyncIntervalMinutes(Number(e.target.value))}
                  disabled={!autoSync}
                  className="field sm:w-40"
                >
                  <option value={5}>Every 5 mins</option>
                  <option value={15}>Every 15 mins</option>
                  <option value={30}>Every 30 mins</option>
                  <option value={60}>Every 60 mins</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="submit" disabled={savingConfig} className="btn-secondary">
                  {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Save Settings</span>
                </button>
                <button
                  type="button"
                  onClick={handleFetchForms}
                  disabled={fetchingForms}
                  className="btn-primary"
                >
                  {fetchingForms ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span>Connect & Fetch Lead Forms</span>
                </button>
              </div>
            </form>
          </Card>

          <Card
            title="Real-Time Meta Webhook"
            subtitle="Configure instant push delivery from Meta Developer Dashboard."
          >
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Callback URL</p>
                <div className="flex items-center gap-1.5">
                  <input readOnly value={webhookCallbackUrl} className="field !min-h-[36px] font-mono text-xs bg-slate-50" />
                  <button
                    type="button"
                    onClick={() => handleCopy(webhookCallbackUrl, 'url')}
                    className="btn-secondary !min-h-[36px] !px-2.5"
                    title="Copy Webhook URL"
                  >
                    {copiedField === 'url' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1 font-semibold uppercase tracking-wide text-slate-500">Verify Token</p>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={config?.webhookVerifyToken || 'kmm_meta_leadgen_webhook_2026'}
                    className="field !min-h-[36px] font-mono text-xs bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(config?.webhookVerifyToken || 'kmm_meta_leadgen_webhook_2026', 'token')
                    }
                    className="btn-secondary !min-h-[36px] !px-2.5"
                    title="Copy Verify Token"
                  >
                    {copiedField === 'token' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600 space-y-1.5">
                <p className="font-semibold text-slate-800">Setup Steps in Meta App:</p>
                <p>1. Open Webhooks → select <strong>Page</strong> object.</p>
                <p>2. Paste Callback URL & Verify Token above.</p>
                <p>3. Subscribe to the <strong>leadgen</strong> field.</p>
                <p>4. Click Subscribe Page below to link your Facebook Page.</p>
              </div>

              <button
                type="button"
                onClick={handleSubscribeWebhook}
                disabled={subscribingWebhook || !config?.hasToken}
                className="btn-secondary w-full"
              >
                {subscribingWebhook ? <Loader2 className="h-4 w-4 animate-spin" /> : <Webhook className="h-4 w-4" />}
                <span>Subscribe Page to Leadgen Webhook</span>
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* FORM LEADS PREVIEW & SELECTIVE IMPORT MODAL */}
      <Modal
        open={previewOpen}
        title={previewData ? `Preview Leads – ${previewData.formName}` : 'Loading Form Leads…'}
        onClose={() => !importingLeads && setPreviewOpen(false)}
        size="xl"
        footer={
          previewData?.leads?.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                disabled={importingLeads}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSelected}
                disabled={importingLeads || selectedLeadKeys.size === 0}
                className="btn-primary"
              >
                {importingLeads ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                <span>Import Selected ({selectedLeadKeys.size}) into Pool</span>
              </button>
            </>
          )
        }
      >
        {previewLoading ? (
          <Spinner label="Fetching latest leads from Meta Graph API…" />
        ) : !previewData?.leads?.length ? (
          <EmptyState
            title="No leads found in this form"
            message="Meta returned 0 lead submissions for this Instant Form."
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Fetched: <strong>{previewData.totalFetched}</strong>
                </span>
                <span className="text-brand-700">
                  New: <strong>{previewData.newCount}</strong>
                </span>
                <span className="text-amber-700">
                  In Pool: <strong>{previewData.inPoolCount}</strong>
                </span>
                <span className="text-emerald-700">
                  Contacted: <strong>{previewData.contactedCount}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLeadKeys(
                      new Set(
                        previewData.leads
                          .map((l, idx) => ({ key: l.metaLeadId || `idx_${idx}`, state: l.poolState }))
                          .filter((x) => x.state === 'NEW')
                          .map((x) => x.key)
                      )
                    )
                  }
                  className="font-semibold text-brand-600 hover:underline"
                >
                  Select All New ({previewData.newCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLeadKeys(new Set())}
                  className="font-semibold text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2.5">Select</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Student</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Phone</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Mapped Course</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Campaign</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Submitted</th>
                    <th className="px-3 py-2.5 font-semibold uppercase text-slate-500">Pool State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.leads.map((lead, idx) => {
                    const key = lead.metaLeadId || `idx_${idx}`
                    const disabled = lead.isExisting
                    const checked = selectedLeadKeys.has(key)
                    return (
                      <tr key={key} className={disabled ? 'bg-slate-50/60 text-slate-500' : 'hover:bg-slate-50'}>
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={checked}
                            onChange={() => toggleLeadSelection(key)}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 disabled:opacity-40"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          <div>{lead.name}</div>
                          {lead.email && <div className="text-[11px] font-normal text-slate-500">{lead.email}</div>}
                        </td>
                        <td className="px-3 py-2.5 font-mono">{lead.phone || '—'}</td>
                        <td className="px-3 py-2.5">{lead.course}</td>
                        <td className="px-3 py-2.5 max-w-[180px] truncate" title={lead.campaignName}>
                          {lead.campaignName || '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {lead.metaCreatedTime ? fmtDateTime(lead.metaCreatedTime) : '—'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {lead.poolState === 'NEW' ? (
                            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-600/20">
                              New
                            </span>
                          ) : lead.poolState === 'CONTACTED' ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                              Contacted{lead.contactedByName ? ` (${lead.contactedByName})` : ''}
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-600/20">
                              Already in Pool
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
