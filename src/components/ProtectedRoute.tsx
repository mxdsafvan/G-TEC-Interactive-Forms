import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { LoadingState } from './Feedback'

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isLoading, user, isAdmin } = useAuth()
  if (isLoading) return <LoadingState label="Verifying administrator access…" />
  if (!user || !isAdmin) return <Navigate to="/login" replace />
  return children
}
