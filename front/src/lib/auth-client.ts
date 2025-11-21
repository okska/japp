import { createAuthClient } from 'better-auth/react'

// Better Auth requires an absolute base URL; guard against invalid env values.
const resolveSiteOrigin = () => {
  const normalize = (value: unknown) => {
    const trimmed = String(value ?? '').trim()
    return trimmed && !['false', 'null', 'undefined'].includes(trimmed)
      ? trimmed
      : undefined
  }

  const candidate =
    normalize(import.meta.env.VITE_SITE_URL) ??
    (typeof window !== 'undefined' ? normalize(window.location.origin) : undefined) ??
    'http://localhost:3001'

  try {
    const normalized = new URL(candidate.startsWith('http') ? candidate : `http://${candidate}`)
    return normalized.origin
  } catch {
    return 'http://localhost:3001'
  }
}

const toAbsoluteUrl = (maybeRelative: string, origin: string) => {
  try {
    return new URL(maybeRelative).toString()
  } catch {
    return new URL(maybeRelative, origin).toString()
  }
}

const siteOrigin = resolveSiteOrigin()
const rawBase = import.meta.env.VITE_BETTER_AUTH_URL ?? '/api/auth'
const baseURL = toAbsoluteUrl(String(rawBase), siteOrigin)

export const authClient = createAuthClient({
  baseURL,
})
