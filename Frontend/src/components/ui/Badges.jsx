export function StatusBadge({ status }) {
  const contacted = status === 'CONTACTED'
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        contacted ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20' : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${contacted ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {contacted ? 'CONTACTED' : 'NOT CONTACTED'}
    </span>
  )
}

export function ActiveBadge({ active }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20' : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/20'
      }`}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

export function SourceBadge({ source, platform }) {
  const isMeta = source === 'META'
  if (!isMeta) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-500/15">
        Website Form
      </span>
    )
  }

  const plat = String(platform || '').toLowerCase()
  const isIg = plat === 'instagram' || plat === 'ig'
  const isFb = plat === 'facebook' || plat === 'fb'
  const tone = isIg
    ? 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20'
    : isFb
      ? 'bg-blue-50 text-blue-700 ring-blue-600/20'
      : 'bg-indigo-50 text-indigo-700 ring-indigo-600/20'

  const label = isIg ? 'Meta · Instagram' : isFb ? 'Meta · Facebook' : 'Meta Ads'

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone}`}
    >
      {label}
    </span>
  )
}
