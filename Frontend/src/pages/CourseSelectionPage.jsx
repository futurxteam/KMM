import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  Atom,
  BookOpen,
  Briefcase,
  Calculator,
  Check,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Laptop,
  Loader2,
  Microscope,
  Palette,
  Pill,
  RefreshCw,
  Scale,
  ScanLine,
  Stethoscope,
} from 'lucide-react'
import useCourses from '../hooks/useCourses'

const FALLBACK_ICONS = [
  GraduationCap,
  BookOpen,
  FlaskConical,
  Calculator,
  Briefcase,
  Laptop,
  Atom,
  Scale,
  Palette,
]

function getCourseIcon(name = '', index = 0) {
  const n = name.toLowerCase()
  if (n.includes('b.sc. nursing') || n.includes('bsc nursing')) return GraduationCap
  if (n.includes('m.sc. nursing') || n.includes('msc nursing') || n.includes('nurs')) return Stethoscope
  if (n.includes('lab') || n.includes('mlt') || n.includes('chem') || n.includes('biotech')) return FlaskConical
  if (n.includes('radiology') || n.includes('imaging') || n.includes('x-ray')) return ScanLine
  if (n.includes('operation') || n.includes('theatre') || n.includes('cardiac') || n.includes('medical')) return HeartPulse
  if (n.includes('physio') || n.includes('b.p.t') || n.includes('bpt')) return Activity
  if (n.includes('d.pharm') || n.includes('b.pharm') || n.includes('pharm')) return Pill
  if (n.includes('micro')) return Microscope
  if (n.includes('bca') || n.includes('mca') || n.includes('computer') || n.includes('it') || n.includes('data') || n.includes('ai')) return Laptop
  if (n.includes('b.com') || n.includes('m.com') || n.includes('commerce') || n.includes('finance') || n.includes('account')) return Calculator
  if (n.includes('bba') || n.includes('mba') || n.includes('manage') || n.includes('business')) return Briefcase
  if (n.includes('law') || n.includes('llb')) return Scale
  if (n.includes('design') || n.includes('fashion') || n.includes('media')) return Palette
  if (n.includes('b.sc') || n.includes('m.sc') || n.includes('science')) return Atom
  if (n.includes('b.a') || n.includes('m.a') || n.includes('english') || n.includes('arts')) return BookOpen
  return FALLBACK_ICONS[index % FALLBACK_ICONS.length]
}

export default function CourseSelectionPage() {
  const navigate = useNavigate()
  const { courses, loading, error, reload } = useCourses()
  const navLock = useRef(false)
  const [selectedId, setSelectedId] = useState(null)

  const handleSelect = (course) => {
    if (navLock.current) return
    navLock.current = true
    setSelectedId(course.id)
    navigate(`/enquiry?courseId=${encodeURIComponent(course.id)}`)
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-950 text-white">
      {/* KMM College Full Campus Background */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/kmm_full.webp')" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-900/40 to-slate-950/65"
      />

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div>
          {/* Header */}
          <header className="mx-auto max-w-2xl text-center">
            <div className="mx-auto mb-3 inline-flex items-center justify-center rounded-2xl border border-white/45 bg-white/60 px-5 py-2.5 shadow-lg backdrop-blur-md">
              <img
                src="/kmm.webp"
                alt="KMM College of Arts and Science"
                className="h-14 w-auto object-contain sm:h-16"
              />
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] sm:text-4xl lg:text-5xl">
              Select a Course
            </h1>
            <p className="mt-2 text-sm font-medium text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)] sm:text-base">
              Choose your preferred programme to continue to the admission enquiry form.
            </p>
          </header>

          {/* Course Cards Area */}
          <section className="mt-6 sm:mt-10" aria-label="Available courses">
            {loading ? (
              <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-white/25 bg-slate-950/60 px-6 py-14 text-center backdrop-blur-md">
                <Loader2 className="h-8 w-8 animate-spin text-white" />
                <p className="mt-3 text-sm font-medium text-slate-100">Loading available courses…</p>
              </div>
            ) : error ? (
              <div className="mx-auto max-w-md rounded-2xl border border-red-300/40 bg-slate-950/80 p-6 text-center shadow-xl backdrop-blur-md">
                <p className="text-sm font-medium text-red-200">{error}</p>
                <button
                  type="button"
                  onClick={() => reload(false)}
                  className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry
                </button>
              </div>
            ) : !courses.length ? (
              <div className="mx-auto max-w-lg rounded-2xl border border-white/20 bg-slate-950/75 px-6 py-12 text-center shadow-xl backdrop-blur-md">
                <GraduationCap className="mx-auto h-10 w-10 text-slate-200" />
                <p className="mt-3 text-base font-medium text-slate-100">
                  Admissions for courses are currently unavailable. Please contact the college for assistance.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                {courses.map((course, idx) => {
                  const Icon = getCourseIcon(course.name, idx)
                  const isSelecting = selectedId === course.id
                  return (
                    <button
                      key={course.id}
                      type="button"
                      disabled={isSelecting}
                      onClick={() => handleSelect(course)}
                      className={`group relative flex min-h-[118px] cursor-pointer flex-col items-center justify-center rounded-xl border p-3.5 text-center shadow-lg backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-white/85 hover:bg-white/80 hover:shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 active:scale-[0.99] disabled:opacity-80 sm:min-h-[144px] sm:p-5 ${
                        isSelecting
                          ? 'border-brand-600 bg-white/85 ring-2 ring-brand-500/40'
                          : 'border-white/45 bg-white/55 text-slate-900'
                      }`}
                    >
                      <span
                        className={`absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full transition ${
                          isSelecting
                            ? 'bg-brand-600 text-white opacity-100'
                            : 'bg-brand-600 text-white opacity-0 group-hover:opacity-100'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>

                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50/90 text-brand-800 transition group-hover:bg-brand-600 group-hover:text-white sm:h-11 sm:w-11">
                        <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                      </div>

                      <h2 className="mt-2.5 w-full break-words text-[13px] font-bold leading-snug text-slate-900 sm:mt-3 sm:text-base">
                        {course.name}
                      </h2>
                      {course.description && (
                        <p className="mt-1 line-clamp-2 w-full break-words text-xs leading-relaxed text-slate-600">
                          {course.description}
                        </p>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        <footer className="mt-10 text-center text-xs font-medium text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
          KMM College of Arts and Science, Thrikkakara • Admission Enquiry Portal
        </footer>
      </div>
    </div>
  )
}
