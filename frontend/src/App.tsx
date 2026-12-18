import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import { useAuth } from './authContext'
import DocumentList from './pages/DocumentList'
import Login from './pages/Login'

// The editor pulls in TipTap/ProseMirror; load it only when a document is opened.
const EditorPage = lazy(() => import('./pages/EditorPage'))

const loading = <p className="p-8 text-stone-500">Loading…</p>

function AppRoutes() {
  const { user, loading: restoringSession } = useAuth()
  if (restoringSession) return loading
  if (!user) return <Login />
  return (
    <Suspense fallback={loading}>
      <Routes>
        <Route path="/" element={<DocumentList />} />
        <Route path="/documents/:id" element={<EditorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}
