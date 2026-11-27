import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Navigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '../auth/useAuth'
import { Brand } from '../components/Brand'
import { ErrorNotice } from '../components/Feedback'
import { errorMessage } from '../lib/error-message'
import { isSupabaseConfigured } from '../lib/supabase'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})
type LoginValues = z.infer<typeof loginSchema>

export function AdminLoginPage() {
  const { signIn, user, isAdmin, isLoading, authError } = useAuth()
  const [error, setError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })

  if (user && isAdmin && !isLoading) return <Navigate to="/admin" replace />

  async function onSubmit(values: LoginValues) {
    setError('')
    try {
      await signIn(values.email, values.password)
    } catch (cause) {
      setError(errorMessage(cause, 'Sign in failed. Please try again.'))
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand"><Brand /></div>
        <div className="login-heading">
          <div className="login-icon"><LockKeyhole size={21} /></div>
          <p className="eyebrow">ADMINISTRATOR ACCESS</p>
          <h1>Welcome back</h1>
          <p>Sign in to manage student registrations and QR forms.</p>
        </div>
        {!isSupabaseConfigured && (
          <ErrorNotice message="Add your Supabase project URL and anon key to .env.local before signing in." />
        )}
        {error && <ErrorNotice message={error} />}
        {user && !isAdmin && (
          <ErrorNotice message={authError || 'This account does not have an administrator profile. Ask your project owner to grant access.'} />
        )}
        <form className="login-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="form-label" htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="email" placeholder="admin@gtec.edu" className="input-control" {...register('email')} />
          {errors.email && <span className="field-error">{errors.email.message}</span>}
          <label className="form-label mt-4" htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" placeholder="Enter your password" className="input-control" {...register('password')} />
          {errors.password && <span className="field-error">{errors.password.message}</span>}
          <button className="button button-primary w-full mt-6" disabled={isSubmitting || !isSupabaseConfigured}>
            {isSubmitting ? 'Signing in…' : <>Sign in securely <ArrowRight size={17} /></>}
          </button>
        </form>
        <div className="login-footnote"><LockKeyhole size={13} /> Protected by Supabase Authentication</div>
      </section>
      <p className="login-footer">G-TEC Global Campus <span>•</span> Student Registration Portal</p>
    </main>
  )
}
