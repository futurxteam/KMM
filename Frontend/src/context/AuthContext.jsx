import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './authContextObject'
import { fetchMe, loginUser, logoutRequest } from '../services/authService'
import { TOKEN_KEY } from '../utils/constants'
import { getTokenExpiryMs, isTokenExpired, readValidStoredToken } from '../utils/token'

const MAX_TIMEOUT_MS = 2_147_483_647

const normalizeUser = (u, fallbackType) => {
  if (!u) return null
  const userType = u.userType || fallbackType || u.role
  return {
    ...u,
    role: u.role || userType,
    userType,
  }
}

export function AuthProvider({ children }) {
  const initialTokenState = useMemo(() => readValidStoredToken(), [])
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(Boolean(initialTokenState.token))
  const [sessionExpired, setSessionExpired] = useState(Boolean(initialTokenState.expired))
  const verifyingRef = useRef(null)

  const clearSession = useCallback((markExpired = false) => {
    localStorage.removeItem(TOKEN_KEY)
    setSession(null)
    if (markExpired) setSessionExpired(true)
  }, [])

  const expireSession = useCallback(() => {
    clearSession(true)
  }, [clearSession])

  const verifyStoredToken = useCallback(async () => {
    const { token, expired } = readValidStoredToken()
    if (!token) {
      setSession(null)
      if (expired) setSessionExpired(true)
      setLoading(false)
      return null
    }

    if (verifyingRef.current) return verifyingRef.current

    setLoading(true)
    const promise = (async () => {
      try {
        const me = await fetchMe()
        const latestToken = localStorage.getItem(TOKEN_KEY)
        if (!latestToken || latestToken !== token || isTokenExpired(latestToken)) {
          clearSession(Boolean(latestToken && isTokenExpired(latestToken)))
          return null
        }
        const normalized = normalizeUser(me)
        setSession({ user: normalized, token: latestToken })
        setSessionExpired(false)
        return normalized
      } catch (err) {
        clearSession(err?.response?.status === 401)
        return null
      } finally {
        verifyingRef.current = null
        setLoading(false)
      }
    })()

    verifyingRef.current = promise
    return promise
  }, [clearSession])

  // Restore and verify session on initial mount.
  useEffect(() => {
    const initialToken = initialTokenState.token
    if (!initialToken) return undefined
    let cancelled = false

    fetchMe()
      .then((me) => {
        if (cancelled) return
        const latestToken = localStorage.getItem(TOKEN_KEY)
        if (!latestToken || latestToken !== initialToken || isTokenExpired(latestToken)) {
          clearSession(Boolean(latestToken && isTokenExpired(latestToken)))
          return
        }
        setSession({ user: normalizeUser(me), token: latestToken })
        setSessionExpired(false)
      })
      .catch((err) => {
        if (!cancelled) clearSession(err?.response?.status === 401)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [initialTokenState.token, clearSession])

  // Listen for 401/expired events from the API client.
  useEffect(() => {
    const onExpired = () => {
      clearSession(true)
      setLoading(false)
    }
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [clearSession])

  // Schedule exact expiration timer whenever an active session exists so no expired token stays on a dashboard.
  useEffect(() => {
    if (!session?.token) return undefined

    const expiryMs = getTokenExpiryMs(session.token)
    const remainingMs =
      expiryMs === null ? 0 : Math.min(Math.max(0, expiryMs - Date.now()), MAX_TIMEOUT_MS)

    const timerId = window.setTimeout(() => {
      if (isTokenExpired(session.token)) {
        clearSession(true)
      }
    }, remainingMs)

    return () => window.clearTimeout(timerId)
  }, [session, clearSession])

  // Re-check token validity on tab focus / visibility wakeup and cross-tab localStorage changes.
  useEffect(() => {
    const checkActiveSession = () => {
      const stored = localStorage.getItem(TOKEN_KEY)
      if (!stored) {
        if (session) clearSession(false)
        return
      }
      if (isTokenExpired(stored)) {
        clearSession(true)
        return
      }
      if (!session || session.token !== stored) {
        verifyStoredToken()
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkActiveSession()
    }
    const onStorage = (e) => {
      if (e.key === null || e.key === TOKEN_KEY) checkActiveSession()
    }

    window.addEventListener('focus', checkActiveSession)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('focus', checkActiveSession)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('storage', onStorage)
    }
  }, [session, clearSession, verifyStoredToken])

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials)
    const { token, user: u, userType } = data || {}
    if (!token || isTokenExpired(token)) {
      throw new Error('Received invalid or expired authentication token')
    }
    const normalized = normalizeUser(u, userType)
    localStorage.setItem(TOKEN_KEY, token)
    setSessionExpired(false)
    setSession({ user: normalized, token })
    return normalized
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    clearSession(false)
  }, [clearSession])

  const user = session?.user || null
  const verifiedToken = session?.token || null

  const value = useMemo(
    () => ({
      user,
      userType: user?.userType || user?.role || null,
      verifiedToken,
      loading,
      login,
      logout,
      verifyStoredToken,
      expireSession,
      sessionExpired,
      isAuthenticated: Boolean(user && verifiedToken && !isTokenExpired(verifiedToken)),
    }),
    [user, verifiedToken, loading, login, logout, verifyStoredToken, expireSession, sessionExpired]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
