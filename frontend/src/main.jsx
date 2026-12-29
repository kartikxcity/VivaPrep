import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Plus,
  FileCode2,
  History,
  ArrowUpRight,
  UploadCloud,
  LoaderCircle,
  X,
  ShieldCheck,
  GraduationCap,
  BriefcaseBusiness,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/jetbrains-mono'
import { api, account, save } from './api'
import Auth from './Auth'
import { BiolumeMesh, Logo, ThemeToggle, Waves } from './Art'
import { Studio } from './Studio'
import Session from './Session'
import './style.css'
import './learning.css'

function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('vivaprep-theme')
      return saved === 'light' || saved === 'dark' ? saved : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'light' ? '#edf5f6' : '#031016')
    try {
      localStorage.setItem('vivaprep-theme', theme)
    } catch {}
  }, [theme])

  return [theme, () => setTheme(t => (t === 'dark' ? 'light' : 'dark'))]
}

function Dashboard({ user }) {
  const [history, setHistory] = useState()
  const [error, setError] = useState('')
  useEffect(() => { api('sessions').then(setHistory).catch(e => setError(e.message)) }, [])
  const completed = history?.filter(item => item.score !== null) || []
  const activeCount = (history?.length || 0) - completed.length
  const avg = completed.length
    ? Math.round(completed.reduce((sum, v) => sum + v.score, 0) / completed.length)
    : null

  return (
    <>
      <div className="banner card">
        <Waves />
        <div>
          <div className="eyebrow">Practice dashboard</div>
          <h1>Hi, {user.name.split(' ')[0]}.</h1>
          <p>Ready to walk through your code in an adaptive viva?</p>
          <a className="primary" href="/upload"><Plus />New viva</a>
        </div>
      </div>

      {history && history.length > 0 && (
        <div className="stats-strip" aria-label="Dashboard overview">
          <div className="stat-tile">
            <small>Total sessions</small>
            <strong>{history.length}</strong>
          </div>
          <div className="stat-tile">
            <small>Average score</small>
            <strong className="accent">{avg === null ? '—' : avg + '%'}</strong>
          </div>
          <div className="stat-tile">
            <small>In progress</small>
            <strong className={activeCount > 0 ? 'coral' : ''}>{activeCount}</strong>
          </div>
        </div>
      )}

      <div className="sectionTitle">
        <h2><History /> Session history</h2>
        {completed.length > 0 && <small>{completed.length} completed · {avg}% average</small>}
      </div>

      {error && <p role="alert">{error}</p>}
      {!history && !error && <p>Loading history…</p>}

      {history?.length === 0 && (
        <div className="card blank">
          <FileCode2 />
          <h3>No sessions yet</h3>
          <p>Upload a source file to start your first viva.</p>
          <a href="/upload">Choose a file <ArrowUpRight /></a>
        </div>
      )}

      <div className="list">
        {history?.map(v => (
          <a
            key={v.id}
            className="card item"
            href={(v.score === null ? '/session/' : '/report/') + v.id}
          >
            <div className="fileIcon"><FileCode2 /></div>
            <div className="fileInfo">
              <strong>{v.filename}</strong>
              <small>
                {v.language} · {v.practice_mode === 'learning' ? 'Learning' : 'Interview'} ·{' '}
                {new Date(v.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              </small>
            </div>
            {v.score !== null ? (
              <>
                <b className="mint">{v.score}%</b>
                <span>View report</span>
              </>
            ) : (
              <>
                <small>{v.answered}/{v.total} answered</small>
                <b>Resume</b>
              </>
            )}
            <ChevronRight />
          </a>
        ))}
      </div>
    </>
  )
}

function Upload() {
  const [config, setConfig] = useState()
  const [mode, setMode] = useState('learning')
  const [file, setFile] = useState()
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api('config').then(data => {
      setConfig(data)
      if (!data.hosted) setMode('interview')
    }).catch(e => setError(e.message))
  }, [])

  const types = Object.values(config?.languages || {}).flat()

  function choose(f) {
    setDrag(false)
    if (!f || busy) return
    setError('')
    setFile(null)
    if (!types.some(ext => f.name.toLowerCase().endsWith(ext))) return setError('Select a supported code file.')
    if (!f.size || f.size > config.limit) return setError('Choose a nonempty file up to ' + config.limit / 1024 + ' KB.')
    setFile(f)
  }

  async function start() {
    if (!file || busy) return
    const data = new FormData()
    data.append('file', file)
    data.append('practice_mode', mode)
    setBusy(true)
    setError('')
    try {
      const viva = await api('sessions', data)
      location.assign('/session/' + viva.id)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className="upload-split">
      <section className="upload-hero">
        <Studio compact />
        <div className="status-pill">
          <span className="status-dot" />
          New viva session
        </div>
        <h1>Master Your<br /><span>Code Viva.</span></h1>
        <p>Upload a single source file and practice three core questions plus up to two adaptive follow-ups.</p>
      </section>

      <section className="upload-panel" aria-label="New viva" aria-busy={busy}>
        {!config && !error && <p role="status">Loading practice modes…</p>}
        {config && (
          <div className="card upright-glass upload-card">
            <fieldset className="modes modes-pill" disabled={busy}>
              <legend className="sr-only">Practice mode</legend>
              <div>
                <label>
                  <input
                    type="radio"
                    name="mode"
                    value="learning"
                    checked={mode === 'learning'}
                    disabled={!config.hosted}
                    onChange={() => setMode('learning')}
                  />
                  <strong><GraduationCap />Learning</strong>
                </label>
                <label>
                  <input
                    type="radio"
                    name="mode"
                    value="interview"
                    checked={mode === 'interview'}
                    onChange={() => setMode('interview')}
                  />
                  <strong><BriefcaseBusiness />Interview</strong>
                </label>
              </div>
              <p className="mode-desc" aria-live="polite">
                {!config.hosted
                  ? 'Learning requires a Groq key. Interview works locally.'
                  : mode === 'learning'
                    ? 'Get up to two progressive hints per question or reveal a worked answer.'
                    : 'Answer on your own and receive scored feedback after each attempt.'}
              </p>
            </fieldset>

            <label
              className={'drop ' + (drag ? 'drag' : '')}
              onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]) }}
            >
              <input
                type="file"
                aria-label="Choose source file"
                disabled={busy}
                accept={types.join(',')}
                onChange={e => { choose(e.target.files[0]); e.target.value = '' }}
              />
              {drag ? (
                <><UploadCloud /><h3>Drop your file here</h3></>
              ) : file ? (
                <>
                  <FileCode2 />
                  <h3>{file.name}</h3>
                  <small>{file.size.toLocaleString()} bytes · Click to replace</small>
                </>
              ) : (
                <>
                  <UploadCloud />
                  <h3>Upload source code or <b>browse</b></h3>
                  <small>{Object.keys(config.languages).join(' · ')} · {config.limit / 1024} KB max</small>
                </>
              )}
            </label>
            {file && (
              <button className="remove" disabled={busy} onClick={() => { setFile(null); setError('') }}>
                <X /> Remove file
              </button>
            )}

            <p className="note">
              <ShieldCheck />
              <span>
                Your code is parsed, never run.{' '}
                {config.hosted
                  ? 'Groq receives selected code and your answers. Remove secrets before uploading.'
                  : 'Local practice is active. Scores estimate keyword and example coverage, not correctness.'}
              </span>
            </p>
            <button className="primary" disabled={!file || busy} onClick={start}>
              {busy ? <><LoaderCircle className="spin" /> Preparing questions…</> : <>Start viva <ArrowRight /></>}
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {!config && error && <button className="primary" onClick={() => location.reload()}>Retry</button>}
      </section>
    </div>
  )
}

function App() {
  const [user, setUser] = useState(account)
  const [theme, toggleTheme] = useTheme()
  const [, page, id] = location.pathname.split('/')

  useEffect(() => {
    const restore = e => { if (e.persisted) location.reload() }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  if (!user) return <Auth onLogin={setUser} theme={theme} onToggleTheme={toggleTheme} />

  async function logout() {
    try { await api('logout', { refresh: user.refresh }) } catch { /* Clear the tab even when offline. */ }
    save(null)
    location.replace('/')
  }

  return (
    <div className="app-shell">
      <BiolumeMesh intensity={0.62} showWave={page !== 'upload'} />
      <header>
        <nav>
          <a href="/" aria-label="VivaPrep home"><Logo beta /></a>
          <a className={'navLink ' + (!page ? 'active' : '')} href="/"><LayoutDashboard />Dashboard</a>
          <a className={'navLink ' + (page === 'upload' ? 'active' : '')} href="/upload"><Plus />New viva</a>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <div title={user.email} className="avatar">{user.name[0].toUpperCase()}</div>
          <button title="Sign out" aria-label="Sign out" className="icon" onClick={logout}><LogOut /></button>
        </nav>
      </header>
      <main className="workspace">
        {page === 'upload' ? (
          <Upload />
        ) : (page === 'session' || page === 'report') && id ? (
          <Session id={id} />
        ) : (
          <Dashboard user={user} />
        )}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
