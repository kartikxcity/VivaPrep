import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ChevronRight, LayoutDashboard, LogOut, Plus, FileCode2, History, ArrowUpRight, UploadCloud, X, ShieldCheck, GraduationCap, BriefcaseBusiness } from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/jetbrains-mono'
import { api, account, save } from './api'
import Auth from './Auth'
import { Logo, Waves } from './Art'
import Session from './Session'
import './style.css'
import './learning.css'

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
    if (!f || busy) return
    setDrag(false)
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
  return <div className="narrow">
    <div className="eyebrow">New viva</div>
    <h1>Upload your code</h1>
    <p>Practice three questions and up to two follow-ups.</p>
    {config && <div className="card upload">
      <label className={'drop ' + (drag ? 'drag' : '')}
        onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]) }}>
        <input type="file" aria-label="Choose source file" disabled={busy} accept={types.join(',')}
          onChange={e => { choose(e.target.files[0]); e.target.value = '' }} />
        {file ? <><FileCode2 /><h3>{file.name}</h3><small>{file.size.toLocaleString()} bytes · Click to replace</small></> :
          <><UploadCloud /><h3>Drop your file here or <b>browse</b></h3><small>{Object.keys(config.languages).join(' · ')} · 64 KB max</small></>}
      </label>
      {file && <button className="remove" disabled={busy} onClick={() => { setFile(null); setError('') }}><X /> Remove file</button>}
      <fieldset className="modes" disabled={busy}>
        <legend>Practice mode</legend>
        <div>
          <label>
            <input type="radio" name="mode" value="learning" checked={mode === 'learning'}
              disabled={!config.hosted} onChange={() => setMode('learning')} />
            <strong><GraduationCap />Learning</strong>
            <small>{config.hosted ? 'Get two hints per question or reveal a worked answer.' : 'AI help needs a Groq key.'}</small>
          </label>
          <label>
            <input type="radio" name="mode" value="interview" checked={mode === 'interview'}
              onChange={() => setMode('interview')} />
            <strong><BriefcaseBusiness />Interview</strong>
            <small>Answer on your own and get feedback after each attempt.</small>
          </label>
        </div>
      </fieldset>
      <p className="note"><ShieldCheck /> <span>Your code is parsed, never run. {config.hosted ?
        'Groq receives selected code and your answers. Remove secrets before uploading.' :
        'Local practice is active. Scores estimate keyword and example coverage, not correctness.'}</span></p>
      <button className="primary" disabled={!file || busy} onClick={start}>{busy ? 'Preparing questions…' : 'Start viva'} <ArrowRight /></button>
    </div>}
    {error && <p role="alert">{error}</p>}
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
    <main className="workspace">
      {page === 'upload' ? <Upload /> : (page === 'session' || page === 'report') && id ?
        <Session id={id} /> : <Dashboard user={user} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
