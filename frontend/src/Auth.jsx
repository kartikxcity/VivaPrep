import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { api, save } from './api'
import { Logo, Waves } from './Art'

export default function Auth({ onLogin }) {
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
  return <main className="auth">
    <section className="intro">
      <Logo />
      <div className="pitch">
        <h1>Know your code.<br /><span>Own your viva.</span></h1>
        <p>Practice interviews with questions drawn from your own code and get feedback on every answer.</p>
      </div>
      <Waves tiles />
      <div className="languages">{['C++', 'Python', 'Java', 'JavaScript'].map(l => <span key={l}>{l}</span>)}</div>
    </section>
    <section className="entry">
      <form onSubmit={submit}>
        <h2>{signup ? 'Create an account' : 'Welcome back'}</h2>
        <p>{signup ? 'Start practicing with your own code.' : 'Sign in to continue your practice.'}</p>
        {signup && <label>Your name<div className="field"><UserRound />
          <input required name="name" autoComplete="name" placeholder="Full name" maxLength={80} />
        </div></label>}
        <label>Email address<div className="field"><Mail />
          <input required name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={150} />
        </div></label>
        <label htmlFor="password">Password</label>
        <div className="field">
          <LockKeyhole />
          <input id="password" name="password" required maxLength={256} minLength={signup ? 8 : 1}
            type={visible ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'}
            placeholder={signup ? 'At least 8 characters' : 'Enter your password'} />
          <button type="button" className="icon" aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <ArrowRight /></button>
        <div className="switch">{signup ? 'Already have an account?' : 'Don’t have an account?'}{' '}
          <button type="button" disabled={busy} onClick={() => {
            setError(''); setVisible(false); setSignup(!signup)
          }}>{signup ? 'Sign in' : 'Sign up'}</button>
        </div>
      </form>
    </section>
  </main>
}
