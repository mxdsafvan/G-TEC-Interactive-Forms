import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [authError, setAuthError] = useState('')
  const [isLoading, setIsLoading] = useState(Boolean(supabase))

  const checkRole = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession)
    if (!nextSession || !supabase) {
      setIsAdmin(false)
      setAuthError('')
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', nextSession.user.id)
      .maybeSingle()
    setIsAdmin(!error && data?.role === 'admin')
    setAuthError(error?.message ?? (data?.role === 'admin' ? '' : 'This account does not have an administrator profile.'))
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) void checkRole(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) window.setTimeout(() => { if (active) void checkRole(nextSession) }, 0)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [checkRole])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured. Add your project URL and anon key.')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, isAdmin, isLoading, authError, signIn, signOut }),
    [session, isAdmin, isLoading, authError, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
