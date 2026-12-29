import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { api, save } from './api'
import { BiolumeMesh, Logo, ThemeToggle } from './Art'
import { Studio } from './Studio'

export default function Auth({ onLogin, theme, onToggleTheme }) {
  const [signup, setSignup] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = await api(signup ? 'signup' : 'login', Object.fromEntries(new FormData(e.target)))
      save(user)
      onLogin(user)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <BiolumeMesh intensity={0.95} showWave={false} />

      <div className="auth-topbar">
        <Logo beta />
        <div className="auth-topbar-actions">
          <span className="auth-pill">C++ · Python · Java · JS</span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>

      <div className="auth-grid">
        <section className="intro">
          <Studio />
          <div className="status-pill">
            <span className="status-dot" />
            AI Technical Viva Simulator
          </div>
          <div className="pitch">
            <h1>Master Your<br /><span>Code Viva.</span></h1>
            <p>Upload your source code and defend your architecture with an adaptive interviewer, progressive hints, and scored feedback.</p>
          </div>
        </section>

        <section className="entry">
          <form className="upright-glass" onSubmit={submit}>
            <div className="form-eyebrow">{signup ? 'Get started' : 'Account access'}</div>
            <h2>{signup ? 'Create an account' : 'Welcome back'}</h2>
            <p>{signup ? 'Start practicing with your own code.' : 'Sign in to continue your practice.'}</p>

            {signup && (
              <label>
                Your name
                <div className="field">
                  <UserRound />
                  <input required name="name" autoComplete="name" placeholder="Full name" maxLength={80} />
                </div>
              </label>
            )}

            <label>
              Email address
              <div className="field">
                <Mail />
                <input required name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={150} />
              </div>
            </label>

            <label htmlFor="password">Password</label>
            <div className="field">
              <LockKeyhole />
              <input
                id="password"
                name="password"
                required
                maxLength={256}
                minLength={signup ? 8 : 1}
                type={visible ? 'text' : 'password'}
                autoComplete={signup ? 'new-password' : 'current-password'}
                placeholder={signup ? 'At least 8 characters' : 'Enter your password'}
              />
              <button
                type="button"
                className="icon"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>

            {error && <p role="alert">{error}</p>}

            <button className="primary" disabled={busy}>
              {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <ArrowRight />
            </button>

            <div className="switch">
              {signup ? 'Already have an account?' : 'Don’t have an account?'}{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('')
                  setVisible(false)
                  setSignup(!signup)
                }}
              >
                {signup ? 'Sign in' : 'Sign up'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  )
}
