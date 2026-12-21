import { TOKEN_KEY } from './constants.js'

export function decodeTokenPayload(token) {
  if (typeof token !== 'string' || !token) return null
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
    const json = new TextDecoder().decode(bytes)
    const payload = JSON.parse(json)
    return payload && typeof payload === 'object' ? payload : null
  } catch {
    return null
  }
}

export function getTokenExpiryMs(token) {
  const payload = decodeTokenPayload(token)
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return null
  }
  return payload.exp * 1000
}

export function isTokenExpired(token, skewMs = 0) {
  if (!token) return true
  const expiryMs = getTokenExpiryMs(token)
  if (expiryMs === null) return true
  return Date.now() + skewMs >= expiryMs
}

export function readValidStoredToken() {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return { token: null, expired: false }
  if (isTokenExpired(token)) {
    localStorage.removeItem(TOKEN_KEY)
    return { token: null, expired: true }
  }
  return { token, expired: false }
}
