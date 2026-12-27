import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown, FileCode2, Plus, Sparkles, Target } from 'lucide-react'
import { api } from './api'

function Source({ viva }) {
  const focus = viva.symbols.find(s => s.name === viva.question?.focus)
  return <details className="card code" open={window.innerWidth > 840}>
    <summary><FileCode2 /><strong>{viva.filename}</strong><small>{viva.language}</small><ChevronDown /></summary>
    <pre ref={el => {
      const line = el?.querySelector('.focus')
      if (line) el.scrollTop = Math.max(0, line.offsetTop - 50)
    }}>
      {viva.source.split('\n').map((line, index) =>
        <span className={index + 1 >= focus?.first && index + 1 <= focus?.last ? 'focus' : ''} key={index}>
          <em>{index + 1}</em>{line || ' '}
        </span>)}
    </pre>
  </details>
}

function Feedback({ result }) {
  return <div className="feedback">
    <div className="row"><strong>{result.mode === 'Local' ? 'Local estimate' : 'AI feedback'}</strong><b>{result.score}/10</b></div>
    <p>{result.feedback}</p>
  </div>
}

function Report({ viva }) {
  const weak = viva.topics.filter(t => t.percent < 70)
  return <div className="report">
    <div className="row">
      <div><div className="eyebrow"><CheckCircle2 /> Viva completed</div>
        <h1>Session report</h1><p>{viva.filename} · {viva.language}</p></div>
      <a className="primary" href="/upload"><Plus /> New viva</a>
    </div>
    <div className="results">
      <div className="card score">
        <div className="ring" style={{'--score': viva.score + '%'}}><strong>{viva.score}%</strong></div>
        <h3>Overall score</h3><small>{viva.answered} answers</small>
      </div>
      <div className="card breakdown"><h2><Target /> Topic scores</h2>
        {viva.topics.map(t => <div key={t.topic}><div className="row"><strong>{t.topic}</strong>{t.percent}%</div>
          <div className="track"><div style={{ width: t.percent + '%', background: t.percent < 70 ? '#f4b27d' : undefined }} /></div>
        </div>)}
      </div>
    </div>
    {viva.answers.some(a => a.mode === 'Local') && <p className="notice">Includes local estimates based on keywords, code references and examples. These scores cannot verify correctness.</p>}
    <h2>{weak.length ? 'Weak areas' : 'What to practice next'}</h2>
    {(weak.length ? weak : viva.topics.slice(0, 1)).map(t =>
      <div className="tip" key={t.topic}><strong>{t.topic}</strong><p>{t.tip}</p></div>)}
    <h2>Answer review</h2>
    {viva.answers.map((a, i) => <details className="card review" key={i}>
      <summary><span>{i + 1}. {a.text}</span><b>{a.score}/10</b><ChevronDown /></summary>
      <small>Your answer</small><p>{a.answer}</p><Feedback result={a} />
    </details>)}
    <Source viva={viva} />
  </div>
}

export default function Session({ id }) {
  const [viva, setViva] = useState()
  const [answer, setAnswer] = useState('')
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    api('sessions/' + id).then(setViva).catch(e => setError(e.message))
  }, [id])
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const next = await api('sessions/' + id, { answer, index: viva.answered })
      setReview(true)
      setViva(next)
      setAnswer('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  if (!viva) return error ? <p role="alert">{error} <a href="/">Back to dashboard</a></p> : <p>Loading session…</p>
  if (viva.score !== null && !review) return <Report viva={viva} />
  const last = viva.answers.at(-1)
  const q = review ? last : viva.question
  return <>
    <div className="row"><h1>Viva session</h1><small>{viva.answered} of {viva.total} answered</small></div>
    <div className="track"><div style={{width: (100 * viva.answered / viva.total) + '%'}} /></div>
    <div className="session">
      <Source viva={{...viva, question: q}} />
      <div className="card question">
        <div className="eyebrow"><Sparkles /> {q.followup ? 'Follow-up' : 'Question ' + (viva.answered + (review ? 0 : 1))} · {q.topic}</div>
        <h2>{q.text}</h2>
        {review ? <>
          <small>Your answer</small><p>{last.answer}</p>
          <Feedback result={last} />
          <button className="primary" onClick={() => {
            if (viva.score !== null) location.replace('/report/' + id)
            else setReview(false)
          }}>{viva.score !== null ? 'View report' : viva.question.followup ? 'Continue to follow-up' : 'Next question'} <ArrowRight /></button>
        </> : <form onSubmit={submit}>
          <label htmlFor="answer">Your answer</label>
          <textarea id="answer" required value={answer} disabled={busy} onChange={e => setAnswer(e.target.value)}
            placeholder="Explain your reasoning here…" rows="7" maxLength={3000} />
          <div className="row"><small>{viva.mode === 'Local' ? 'Local practice · estimated scores' : 'AI practice'}</small><small>{answer.length}/3000</small></div>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy || !answer.trim()}>{busy ? 'Checking answer…' : 'Submit answer'} <ArrowRight /></button>
        </form>}
      </div>
    </div>
  </>
}
