import { ArrowLeft, GraduationCap } from 'lucide-react'
import { Link } from 'react-router-dom'
import EnquiryForm from '../components/EnquiryForm'

export default function EnquiryPage() {
  return (
    <div className="min-h-screen px-4 py-8 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-brand-600"
          >
            <ArrowLeft className="h-4 w-4" />
            All Courses
          </Link>
        </div>

        <div className="mb-6 text-center">
          <img
            src="/kmm.webp"
            alt="KMM College of Arts and Science"
            className="mx-auto mb-3 h-14 w-auto object-contain sm:h-16"
          />
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Admission Enquiry</h1>
          <p className="mt-1 text-sm text-slate-500">Fill in your details and we will get back to you.</p>
        </div>
        <EnquiryForm />
      </div>
    </div>
  )
}
