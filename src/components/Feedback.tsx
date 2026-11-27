import { AlertCircle, LoaderCircle } from 'lucide-react'

export function LoadingState({ label = 'Loading your workspace…' }: { label?: string }) {
  return (
    <div className="loading-state" role="status">
      <LoaderCircle className="loading-spinner animate-spin" size={24} />
      <span>{label}</span>
    </div>
  )
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <div className="error-notice" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  )
}
