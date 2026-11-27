import { useEffect, useState } from 'react'

/** Hash-routing: werkt op GitHub Pages zonder serverconfiguratie. */
export function currentPath(): string {
  const h = window.location.hash.replace(/^#/, '')
  return h.startsWith('/') ? h : '/dashboard'
}

export function useRoute(): string {
  const [path, setPath] = useState(currentPath)
  useEffect(() => {
    const on = () => {
      setPath(currentPath())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return path
}

export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace) {
    window.location.replace(`${window.location.pathname}${window.location.search}#${path}`)
  } else {
    window.location.hash = path
  }
}

export function goBack(fallback: string): void {
  if (window.history.length > 1) window.history.back()
  else navigate(fallback, { replace: true })
}

export interface Match {
  params: Record<string, string>
  query: URLSearchParams
}

/** match('/voorraad/abc?x=1', '/voorraad/:id') -> { params: { id: 'abc' }, query } */
export function match(path: string, pattern: string): Match | null {
  const [p, q = ''] = path.split('?')
  const a = p.split('/').filter(Boolean)
  const b = pattern.split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < b.length; i++) {
    if (b[i].startsWith(':')) params[b[i].slice(1)] = decodeURIComponent(a[i])
    else if (a[i] !== b[i]) return null
  }
  return { params, query: new URLSearchParams(q) }
}
