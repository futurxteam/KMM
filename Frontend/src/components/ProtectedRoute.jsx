import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import useAuth from '../hooks/useAuth'
import { LOGIN_PATH, TOKEN_KEY, getDashboardByUserType } from '../utils/constants'
import { isTokenExpired } from '../utils/token'

export default function ProtectedRoute({ role, children }) {
  const { user, verifiedToken, loading, verifyStoredToken, expireSession } = useAuth()
  const location = useLocation()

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
  }, [
    storedTokenExpired,
    loading,
    hasUnverifiedValidToken,
    user,
    storedToken,
    expireSession,
    verifyStoredToken,
    location.pathname,
  ])

  if (loading || hasUnverifiedValidToken) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>Verifying session…</span>
        </div>
      </div>
    )
  }

  if (!hasVerifiedValidSession) {
    return <Navigate to={LOGIN_PATH} state={{ from: location }} replace />
  }

  const userType = user.userType || user.role
  if (role && userType !== role) {
    return <Navigate to={getDashboardByUserType(userType)} replace />
  }

  return children
}
