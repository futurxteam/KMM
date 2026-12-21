import { useState } from 'react'
import { Eye, EyeOff, Loader2, AlertCircle, Lock, User, ShieldCheck, UserCheck } from 'lucide-react'

const DEMO_ACCOUNTS = {
  admin: {
    username: 'demo.admin@kmmcollege.com',
    password: 'DemoAdmin@123',
  },
  pa: {
    username: 'demo.pa',
    password: 'DemoPA123',
  },
}

export default function LoginForm({ identifierLabel, identifierPlaceholder, onSubmit, notice }) {
  const [values, setValues] = useState({ username: '', password: '' })
  const [errors, setErrors] = useState({})
  const [show, setShow] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [demoRole, setDemoRole] = useState('')
  const [serverError, setServerError] = useState('')

  const handleChange = (e) => {
    setValues((v) => ({ ...v, [e.target.name]: e.target.value }))
    setErrors((er) => ({ ...er, [e.target.name]: '' }))
  }

  const runLogin = async (credentials, roleTag = '') => {
    setServerError('')
    setDemoRole(roleTag)
    setSubmitting(true)
    try {
      await onSubmit(credentials)
    } catch (err) {
      setServerError(
        err.response ? err.response.data?.message || 'Login failed' : 'Unable to reach the server. Please try again.'
      )
      setSubmitting(false)
      setDemoRole('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    const errs = {}
    if (!values.username.trim()) errs.username = `${identifierLabel} is required`
    if (!values.password) errs.password = 'Password is required'
    setErrors(errs)
    if (Object.keys(errs).length) return

    await runLogin({ username: values.username.trim(), password: values.password })
  }

  const handleDemoLogin = async (role) => {
    if (submitting) return
    const creds = DEMO_ACCOUNTS[role]
    setValues(creds)
    setErrors({})
    await runLogin(creds, role)
  }

  const inputCls = (name) =>
    `w-full rounded-lg border bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:ring-2 focus:ring-brand-500/40 ${
      errors[name] ? 'border-red-400' : 'border-slate-300 focus:border-brand-500'
    }`

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {(notice || serverError) && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError || notice}</span>
        </div>
      )}

      <div>
        <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-700">
          {identifierLabel}
        </label>
        <div className="relative">
          <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="username"
            name="username"
            autoComplete="username"
            value={values.username}
            onChange={handleChange}
            placeholder={identifierPlaceholder}
            className={inputCls('username')}
          />
        </div>
        {errors.username && <p className="mt-1 text-xs text-red-600">{errors.username}</p>}
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
          Password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="password"
            name="password"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            value={values.password}
            onChange={handleChange}
            placeholder="Enter your password"
            className={`${inputCls('password')} pr-10`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting && !demoRole && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitting && !demoRole ? 'Signing in…' : 'Sign in'}
      </button>

      {/* 1-Click Demo Login */}
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5">
        <p className="mb-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          1-Click Demo Login
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDemoLogin('admin')}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && demoRole === 'admin' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
            )}
            <span>Demo Admin</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDemoLogin('pa')}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && demoRole === 'pa' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
            )}
            <span>Demo PA</span>
          </button>
        </div>
      </div>
    </form>
  )
}
