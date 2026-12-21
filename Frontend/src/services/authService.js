import api from './api'

export const loginAdmin = (payload) => api.post('/auth/admin/login', payload).then((r) => r.data.data)
export const loginPA = (payload) => api.post('/auth/pa/login', payload).then((r) => r.data.data)

export const loginUser = async (payload) => {
  try {
    const res = await api.post('/auth/login', payload)
    return res.data.data
  } catch (err) {
    // Seamless fallback if connected to an older backend deployment without /auth/login
    if (err.response?.status !== 404) throw err
    const identifier = String(payload?.username ?? payload?.email ?? '').trim()
    const [primary, secondary] = identifier.includes('@') ? [loginAdmin, loginPA] : [loginPA, loginAdmin]
    try {
      return await primary(payload)
    } catch (primaryErr) {
      if (primaryErr.response?.status === 401) {
        return await secondary(payload)
      }
      throw primaryErr
    }
  }
}

export const fetchMe = () => api.get('/auth/me').then((r) => r.data.data.user)
export const logoutRequest = () => api.post('/auth/logout').catch(() => {})
