
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import './LoginPage.css'

export default function LoginPage() {
  const { session, profile, loading, signIn } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (loading || !session || !profile) return

    if (profile.role === 'owner') {
      window.location.replace('/admin/dashboard')
    } else if (profile.role === 'tenant') {
      window.location.replace('/dashboard')
    }
  }, [session, profile, loading])

  const handleSubmit = async (event) => {
    event.preventDefault()

    setErrorMessage('')
    setSubmitting(true)

    const { error } = await signIn(email.trim(), password)

    if (error) {
      setErrorMessage(
        error.message === 'Invalid login credentials'
          ? 'Email atau password tidak sesuai.'
          : 'Login gagal. Silakan coba kembali.'
      )
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <a className="login-brand" href="/login">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">
            si<span>kontrakan</span>
          </span>
        </a>

        <div className="login-heading">
          <span className="login-eyebrow">SELAMAT DATANG KEMBALI</span>
          <h1>Masuk ke akunmu.</h1>
          <p>
            Kelola informasi hunian dan aktivitas pembayaran
            melalui satu tempat.
          </p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="login-email">Alamat email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@email.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="login-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Masukkan password"
              autoComplete="current-password"
              required
            />
          </div>

          {errorMessage && (
            <p className="login-error" role="alert">
              {errorMessage}
            </p>
          )}

          <button
            className="login-submit"
            type="submit"
            disabled={submitting || loading}
          >
            {submitting ? 'Memproses...' : 'Masuk ke akun'}
          </button>
        </form>

        <p className="login-footer">
          SiKontrakan · Platform pengelolaan hunian
        </p>
      </section>
    </main>
  )
}
