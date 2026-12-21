import { useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import LoginForm from '../components/LoginForm'
import useAuth from '../hooks/useAuth'
import { TOKEN_KEY, getDashboardByUserType } from '../utils/constants'
import { isTokenExpired } from '../utils/token'

export default function LoginPage() {
  const { user, verifiedToken, loading, login, verifyStoredToken, expireSession, sessionExpired } = useAuth()
  const navigate = useNavigate()

  const storedToken = localStorage.getItem(TOKEN_KEY)
  const storedTokenExpired = Boolean(storedToken && isTokenExpired(storedToken))
  const hasUnverifiedValidToken = Boolean(
    storedToken && !storedTokenExpired && (!user || verifiedToken !== storedToken)
  )
  const hasVerifiedValidSession = Boolean(
    user && storedToken && verifiedToken === storedToken && !storedTokenExpired
  )

  useEffect(() => {
    if (storedTokenExpired) {
      expireSession()
    } else if (!loading && hasUnverifiedValidToken) {
      verifyStoredToken()
    } else if (!loading && user && !storedToken) {
      expireSession()
    }
  }, [storedTokenExpired, loading, hasUnverifiedValidToken, user, storedToken, expireSession, verifyStoredToken])

  if (loading || hasUnverifiedValidToken) {
    return (
      <AuthLayout title="Sign In" subtitle="Verifying your session…">
        <div className="flex items-center justify-center gap-2 py-8 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>Verifying session…</span>
        </div>
      </AuthLayout>
    )
  }

  if (hasVerifiedValidSession) {
    return <Navigate to={getDashboardByUserType(user)} replace />
  }

  const handleSubmit = async (credentials) => {
    const authenticatedUser = await login(credentials)
    navigate(getDashboardByUserType(authenticatedUser), { replace: true })
  }

  return (
    <AuthLayout title="Sign In" subtitle="Sign in with your account to access your dashboard">
      <LoginForm
        identifierLabel="Username or email"
        identifierPlaceholder="Enter your username or email"
        onSubmit={handleSubmit}
        notice={sessionExpired ? 'Your session has expired. Please sign in again.' : ''}
      />
    </AuthLayout>
  )
}
