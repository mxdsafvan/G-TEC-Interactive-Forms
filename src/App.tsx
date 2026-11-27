import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { AdminLayout } from './components/AdminLayout'
import { LoadingState } from './components/Feedback'
import { ProtectedRoute } from './components/ProtectedRoute'

const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage').then((module) => ({ default: module.AdminLoginPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const FormsPage = lazy(() => import('./pages/FormsPage').then((module) => ({ default: module.FormsPage })))
const PublicRegistrationPage = lazy(() => import('./pages/PublicRegistrationPage').then((module) => ({ default: module.PublicRegistrationPage })))
const StudentsPage = lazy(() => import('./pages/StudentsPage').then((module) => ({ default: module.StudentsPage })))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<LoadingState label="Loading G-TEC portal…" />}>
          <Routes>
            <Route path="/login" element={<AdminLoginPage />} />
            <Route path="/register/:slug" element={<PublicRegistrationPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="forms" element={<FormsPage />} />
            </Route>
            <Route path="/" element={<Navigate to="/admin" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
