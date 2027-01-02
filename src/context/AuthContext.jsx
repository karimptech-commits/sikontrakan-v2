import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react'
import { supabase } from '../lib/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    const loadProfile = async (userId) => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, role')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Gagal mengambil profil:', error)
        return null
      }

      return data
    }

    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (error) {
        console.error('Gagal mengambil session:', error)
      }

      if (!mounted) return

      const currentSession = data?.session ?? null
      setSession(currentSession)

      if (currentSession?.user) {
        const userProfile = await loadProfile(currentSession.user.id)

        if (mounted) {
          setProfile(userProfile)
        }
      }

      if (mounted) {
        setLoading(false)
      }
    }

    initializeAuth()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return

      setSession(newSession)

      if (event === 'SIGNED_OUT' || !newSession) {
        setProfile(null)
        setLoading(false)
        return
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setLoading(true)

        setTimeout(async () => {
          if (!mounted) return

          const userProfile = await loadProfile(newSession.user.id)

          if (mounted) {
            setProfile(userProfile)
            setLoading(false)
          }
        }, 0)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async (email, password) => {
    return await supabase.auth.signInWithPassword({
      email,
      password,
    })
  }

  const updateProfile = async (updates) => {
    if (!session?.user) {
      return {
        data: null,
        error: new Error('User belum login.'),
      }
    }

    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: updates.full_name,
        phone: updates.phone,
      })
      .eq('id', session.user.id)
      .select('id, full_name, email, phone, role')
      .single()

    if (error) {
      return { data: null, error }
    }

    setProfile(data)

    return { data, error: null }
  }

  const signOut = async () => {
    return await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        signIn,
        signOut,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.')
  }

  return context
}
