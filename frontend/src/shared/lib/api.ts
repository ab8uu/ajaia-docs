// Typed client for the backend API. Every failure becomes an ApiError with a
// human-readable message taken from the server's `detail` field.

export type Access = 'owner' | 'editor' | 'viewer'
export type ShareRole = 'viewer' | 'editor'

export interface User {
  id: number
  email: string
  name: string
}

export interface Preferences {
  font: 'sans' | 'serif'
  width: 'normal' | 'wide'
  spellcheck: boolean
}

/** The signed-in user, with private settings. */
export interface Me extends User {
  preferences: Preferences
  /** Shared demo accounts cannot change their password. */
  is_demo: boolean
}

export interface DocumentSummary {
  id: number
  title: string
  owner: User
  access: Access
  updated_at: string
  last_edited_by: User | null
  starred: boolean
  /** Plain-text start of the document, for previews. */
  snippet: string
}

export interface DocumentDetail extends DocumentSummary {
  content: string
  version: number
}

export interface DocumentLists {
  owned: DocumentSummary[]
  shared: DocumentSummary[]
}

export interface VersionSummary {
  id: number
  title: string
  author: User | null
  reason: 'edit' | 'created' | 'imported' | 'copied' | 'restored'
  created_at: string
  updated_at: string
}

export interface VersionDetail extends VersionSummary {
  content: string
}

export interface Share {
  user: User
  role: ShareRole
}

export class ApiError extends Error {
  readonly status: number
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

export const SIGNED_OUT_EVENT = 'ajaia:signed-out'

function messageFrom(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  // FastAPI validation errors: [{ msg: "Value error, Title cannot be empty." }, ...]
  if (Array.isArray(detail) && detail[0]?.msg) {
    return String(detail[0].msg).replace(/^Value error, /, '')
  }
  return fallback
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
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
  if (response.status === 401 && token) {
    tokenStore.clear()
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const requestId = response.headers.get('X-Request-ID')
    const message = messageFrom(body, `Something went wrong (error ${response.status}).`)
    throw new ApiError(response.status, response.status >= 500 && requestId ? `${message} Reference: ${requestId.slice(0, 8)}` : message)
  }
  return response
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: Me }>('/api/auth/login', json('POST', { email, password })),
  register: (name: string, email: string, password: string) =>
    request<{ token: string; user: Me }>('/api/auth/register', json('POST', { name, email, password })),
  me: () => request<Me>('/api/auth/me'),
  updateMe: (changes: { name?: string; preferences?: Preferences }) =>
    request<Me>('/api/auth/me', json('PATCH', changes)),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('/api/auth/password', json('POST', { current_password: currentPassword, new_password: newPassword })),
  users: () => request<User[]>('/api/users'),

  listDocuments: () => request<DocumentLists>('/api/documents'),
  createDocument: (start: { title?: string; content?: string } = {}) =>
    request<DocumentDetail>('/api/documents', json('POST', start)),
  getDocument: (id: number) => request<DocumentDetail>(`/api/documents/${id}`),
  updateDocument: (id: number, changes: { title?: string; content?: string; base_version: number }) =>
    request<DocumentDetail>(`/api/documents/${id}`, json('PATCH', changes)),
  duplicateDocument: (id: number) => request<DocumentDetail>(`/api/documents/${id}/duplicate`, { method: 'POST' }),
  deleteDocument: (id: number) => request<void>(`/api/documents/${id}`, { method: 'DELETE' }),
  importDocument: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<DocumentDetail>('/api/documents/import', { method: 'POST', body: form })
  },
  exportMarkdown: async (id: number, title: string) => {
    const response = await send(`/api/documents/${id}/export.md`)
    const url = URL.createObjectURL(await response.blob())
    const link = Object.assign(document.createElement('a'), { href: url, download: `${title || 'document'}.md` })
    link.click()
    URL.revokeObjectURL(url)
  },

  setStarred: (id: number, starred: boolean) =>
    request<void>(`/api/documents/${id}/star`, { method: starred ? 'PUT' : 'DELETE' }),

  listVersions: (id: number) => request<VersionSummary[]>(`/api/documents/${id}/versions`),
  getVersion: (id: number, versionId: number) => request<VersionDetail>(`/api/documents/${id}/versions/${versionId}`),
  restoreVersion: (id: number, versionId: number, baseVersion: number) =>
    request<DocumentDetail>(
      `/api/documents/${id}/versions/${versionId}/restore`,
      json('POST', { base_version: baseVersion }),
    ),

  listShares: (id: number) => request<Share[]>(`/api/documents/${id}/shares`),
  share: (id: number, email: string, role: ShareRole) =>
    request<Share>(`/api/documents/${id}/shares`, json('PUT', { email, role })),
  unshare: (id: number, userId: number) => request<void>(`/api/documents/${id}/shares/${userId}`, { method: 'DELETE' }),
}

export const queryKeys = {
  documents: ['documents'] as const,
  document: (id: number) => ['documents', id] as const,
  shares: (id: number) => ['documents', id, 'shares'] as const,
  versions: (id: number) => ['documents', id, 'versions'] as const,
  users: ['users'] as const,
}
