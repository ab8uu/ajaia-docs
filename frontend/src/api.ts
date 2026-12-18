// Typed client for the backend API. Every failure becomes an ApiError with a
// human-readable message taken from the server's `detail` field.

export type Access = 'owner' | 'editor' | 'viewer'
export type ShareRole = 'viewer' | 'editor'

export interface User {
  id: number
  email: string
  name: string
}

export interface DocumentSummary {
  id: number
  title: string
  owner: User
  access: Access
  updated_at: string
}

export interface DocumentDetail extends DocumentSummary {
  content: string
  version: number
}

export interface Share {
  user: User
  role: ShareRole
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const TOKEN_KEY = 'ajaia-docs-token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

function messageFrom(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  // FastAPI validation errors: [{ msg: "Value error, Title cannot be empty." }, ...]
  if (Array.isArray(detail) && detail[0]?.msg) {
    return String(detail[0].msg).replace(/^Value error, /, '')
  }
  return fallback
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(path, { ...init, headers })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }
  if (response.status === 401) {
    tokenStore.clear()
    window.dispatchEvent(new Event('ajaia:signed-out'))
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(response.status, messageFrom(body, `Request failed (${response.status}).`))
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', json('POST', { email, password })),
  me: () => request<User>('/api/auth/me'),
  users: () => request<User[]>('/api/users'),

  listDocuments: () => request<{ owned: DocumentSummary[]; shared: DocumentSummary[] }>('/api/documents'),
  createDocument: (title?: string) =>
    request<DocumentDetail>('/api/documents', json('POST', title ? { title } : {})),
  getDocument: (id: number) => request<DocumentDetail>(`/api/documents/${id}`),
  updateDocument: (id: number, changes: { title?: string; content?: string; base_version: number }) =>
    request<DocumentDetail>(`/api/documents/${id}`, json('PATCH', changes)),
  deleteDocument: (id: number) => request<void>(`/api/documents/${id}`, { method: 'DELETE' }),
  importDocument: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<DocumentDetail>('/api/documents/import', { method: 'POST', body: form })
  },
  exportMarkdown: async (id: number, title: string) => {
    const response = await fetch(`/api/documents/${id}/export.md`, {
      headers: { Authorization: `Bearer ${tokenStore.get()}` },
    })
    if (!response.ok) throw new ApiError(response.status, 'Export failed.')
    const url = URL.createObjectURL(await response.blob())
    const link = Object.assign(document.createElement('a'), { href: url, download: `${title || 'document'}.md` })
    link.click()
    URL.revokeObjectURL(url)
  },

  listShares: (id: number) => request<Share[]>(`/api/documents/${id}/shares`),
  share: (id: number, email: string, role: ShareRole) =>
    request<Share>(`/api/documents/${id}/shares`, json('PUT', { email, role })),
  unshare: (id: number, userId: number) =>
    request<void>(`/api/documents/${id}/shares/${userId}`, { method: 'DELETE' }),
}
