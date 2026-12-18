import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import { AuthProvider } from '../features/auth/AuthProvider'
import LoginPage from '../features/auth/LoginPage'
import DocumentsPage from '../features/documents/DocumentsPage'
import { ApiError } from '../shared/lib/api'
import { ToastProvider } from '../shared/ui/Toast'

// The editor pulls in TipTap/ProseMirror; load it only when a document is opened.
const EditorPage = lazy(() => import('../features/editor/EditorPage'))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Do not retry "not found" or permission errors; do retry flaky networks.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})

function DocumentRoute() {
  const { id } = useParams()
  return <EditorPage key={id} />
}

function PageLoading() {
  return (
    <p role="status" className="text-muted p-10 text-center text-sm">
      Loading…
    </p>
  )
}

function AppRoutes() {
  const { user, restoring } = useAuth()
  if (restoring) return <PageLoading />
  if (!user) return <LoginPage />
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<DocumentsPage />} />
        <Route path="/documents/:id" element={<DocumentRoute />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            {/* WCAG 2.4.1: let keyboard users jump past the header. */}
            <a
              href="#main"
              className="bg-ink text-on-ink sr-only z-50 rounded-lg px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
              Skip to main content
            </a>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
