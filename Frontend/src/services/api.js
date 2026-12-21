import axios from 'axios'
import { TOKEN_KEY } from '../utils/constants'
import { isTokenExpired } from '../utils/token'

const DEFAULT_API_BASE_URL = 'https://kmm-2.onrender.com/api'

function resolveBaseUrl(raw) {
  const trimmed = (raw || '').trim().replace(/\/+$/, '')
  if (!trimmed) return DEFAULT_API_BASE_URL
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`
  return withProtocol.endsWith('/api') ? withProtocol : `${withProtocol}/api`
}

const api = axios.create({
  baseURL: resolveBaseUrl(import.meta.env.VITE_API_BASE_URL),
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const url = config.url || ''
  const isLoginRequest = url.includes('/login')
  const token = localStorage.getItem(TOKEN_KEY)

  if (token) {
    if (isTokenExpired(token)) {
      localStorage.removeItem(TOKEN_KEY)
      if (!isLoginRequest) {
        window.dispatchEvent(new CustomEvent('auth:expired'))
        const expiredError = new Error('Session expired, please log in again')
        expiredError.config = config
        expiredError.response = {
          status: 401,
          data: { success: false, message: 'Session expired, please log in again' },
        }
        return Promise.reject(expiredError)
      }
    } else if (!isLoginRequest) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
})

// On 401 for an authenticated request (expired/invalid token), notify the auth layer.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    const url = error.config?.url || ''
    if (error.response?.status === 401 && !url.includes('/login') && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new CustomEvent('auth:expired'))
    }
    return Promise.reject(error)
  }
)

export const getErrorInfo = (error) => {
  if (!error.response) {
    return { message: 'Unable to reach the server. Please check your connection and try again.', errors: {} }
  }
  const { message, errors } = error.response.data || {}
  return { message: message || 'Something went wrong. Please try again.', errors: errors || {} }
}

export default api
