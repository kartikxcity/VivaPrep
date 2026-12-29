import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ChevronRight, LayoutDashboard, LogOut, Plus, FileCode2, History, ArrowUpRight, X, ShieldCheck, LoaderCircle } from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/jetbrains-mono'
import { api, account, save } from './api'
import Auth from './Auth'
import { Logo, Waves } from './Art'
import Session from './Session'
import './style.css'
import './learning.css'
import { Studio } from './Studio'
import './studio.css'

function Dashboard({ user }) {
  const [history, setHistory] = useState()
  const [error, setError] = useState('')
  useEffect(() => { api('sessions').then(setHistory).catch(e => setError(e.message)) }, [])
  const completed = history?.filter(item => item.score !== null) || []
  return <>
    <div className="banner card">
      <Waves />
      <div>
        <div className="eyebrow">Practice dashboard</div>
        <h1>Hi, {user.name.split(' ')[0]}.</h1>
        <p>Ready to walk through your code?</p>
        <a className="primary" href="/upload"><Plus />New viva</a>
      </div>
    </div>
    <div className="sectionTitle">
      <h2><History /> Session history</h2>
      {completed.length > 0 && <small>{completed.length} completed · {Math.round(completed.reduce((sum, v) => sum + v.score, 0) / completed.length)}% average</small>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!history && !error && <p>Loading history…</p>}
    {history?.length === 0 && <div className="card blank">
      <FileCode2 /><h3>No sessions yet</h3><p>Upload a source file to start your first viva.</p>
      <a href="/upload">Choose a file <ArrowUpRight /></a>
    </div>}
    <div className="list">{history?.map(v =>
      <a key={v.id} className="card item" href={(v.score === null ? '/session/' : '/report/') + v.id}>
        <div className="fileIcon"><FileCode2 /></div>
        <div className="fileInfo"><strong>{v.filename}</strong><small>{v.language} · {v.practice_mode === 'learning' ? 'Learning' : 'Interview'} · {new Date(v.updated).toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'})}</small></div>
        {v.score !== null ? <><b className="mint">{v.score}%</b><span>View report</span></> : <><small>{v.answered}/{v.total} answered</small><b>Resume</b></>}
        <ChevronRight />
      </a>)}</div>
  </>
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
    if (!f.size || f.size > config.limit) return setError('Choose a nonempty file up to 64 KB.')
    setFile(f)
  }
  async function start() {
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
  return <div className="launch">
    <Studio>{config && !config.hosted
      ? 'Upload your code and explain your logic in a practice viva.'
      : 'Upload your source code and defend your logic with an interactive AI examiner.'}</Studio>
    <section className="glass upload" aria-label="New viva" aria-busy={busy}>
      {!config && !error && <p role="status">Loading practice modes…</p>}
      {config && <>
        <fieldset className="selector" disabled={busy}>
          <legend className="srOnly">Practice mode</legend>
          {['learning', 'interview'].map(value =>
            <label key={value}>
              <input type="radio" name="mode" value={value} checked={mode === value}
                disabled={value === 'learning' && !config.hosted} onChange={() => setMode(value)} />
              {value === 'learning' ? 'Learning' : 'Interview'}
            </label>
          )}
        </fieldset>
        <p className="guidance" aria-live="polite">{!config.hosted
          ? 'Learning requires a Groq key. Interview works locally.'
          : mode === 'learning' ? 'Get up to two hints or reveal a worked answer.'
            : 'Answer without hints and get feedback after each attempt.'}</p>
        <label className={'drop ' + (drag ? 'drag' : '')}
          onDragOver={e => { e.preventDefault(); if (!busy) setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]) }}>
          <input type="file" aria-label="Choose source file" disabled={busy} accept={types.join(',')}
            onChange={e => { choose(e.target.files[0]); e.target.value = '' }} />
          <FileCode2 />
          <strong>{drag ? 'Drop your file here' : file?.name || 'Upload source code'}</strong>
          <small>{file ? file.size.toLocaleString() + ' bytes · Click to replace'
            : Object.keys(config.languages).join(' · ') + ' · ' + config.limit / 1024 + ' KB max'}</small>
        </label>
        {file && <button className="remove" disabled={busy} onClick={() => { setFile(null); setError('') }}><X /> Remove file</button>}
        <p className="note"><ShieldCheck /><span>Your code is parsed, never run. {config.hosted
          ? 'Groq receives selected code and your answers. Remove secrets before uploading.'
          : 'Local scores estimate keyword and example coverage, not correctness.'}</span></p>
        <button className="primary" disabled={!file || busy} onClick={start}>{busy
          ? <><LoaderCircle className="spin" /> Preparing questions…</> : <>Start viva <ArrowRight /></>}</button>
      </>}
      {error && <p role="alert">{error}</p>}
      {!config && error && <button className="primary" onClick={() => location.reload()}>Retry</button>}
    </section>
  </div>
}

function App() {
  const [user, setUser] = useState(account)
  const [, page, id] = location.pathname.split('/')
  useEffect(() => {
    const restore = e => { if (e.persisted) location.reload() }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])
  if (!user) return <Auth onLogin={setUser} />
  async function logout() {
    try { await api('logout', {refresh: user.refresh}) } catch { /* Clear the tab even when offline. */ }
    save(null)
    location.replace('/')
  }
  return <>
    <header><nav>
      <a href="/" aria-label="VivaPrep home"><Logo /></a>
      <a className={'navLink ' + (!page ? 'active' : '')} href="/"><LayoutDashboard />Dashboard</a>
      <a className={'navLink ' + (page === 'upload' ? 'active' : '')} href="/upload"><Plus />New viva</a>
      <div title={user.email} className="avatar">{user.name[0].toUpperCase()}</div>
      <button title="Sign out" aria-label="Sign out" className="icon" onClick={logout}><LogOut /></button>
    </nav></header>
    <main className={page === 'upload' ? 'workspace launchPage' : 'workspace'}>
      {page === 'upload' ? <Upload /> : (page === 'session' || page === 'report') && id ?
        <Session id={id} /> : <Dashboard user={user} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
