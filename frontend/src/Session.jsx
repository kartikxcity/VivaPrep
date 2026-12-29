import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown, FileCode2, Plus, Sparkles, Target, Lightbulb, Eye } from 'lucide-react'
import { api } from './api'
import { TiltCard } from './Art'

function Source({ viva }) {
  const focus = viva.question?.solution || viva.symbols.find(s => s.name === viva.question?.focus)
  return (
    <details className="card code" open={window.innerWidth > 840}>
      <summary>
        <span className="window-dots" aria-hidden="true"><i /><i /><i /></span>
        <FileCode2 />
        <strong>{viva.filename}</strong>
        <small>{viva.language}</small>
        <ChevronDown />
      </summary>
      <pre
        ref={el => {
          const line = el?.querySelector('.focus')
          if (line) el.scrollTop = Math.max(0, line.offsetTop - 50)
        }}
      >
        {viva.source.split('\n').map((line, index) => (
          <span className={index + 1 >= focus?.first && index + 1 <= focus?.last ? 'focus' : ''} key={index}>
            <em>{index + 1}</em>
            {line || ' '}
          </span>
        ))}
      </pre>
    </details>
  )
}

function Hints({ items = [] }) {
  return items.map((hint, index) => (
    <div className="clue" key={index}>
      <strong><Lightbulb />Hint {index + 1}</strong>
      <p>{hint}</p>
    </div>
  ))
}

function Solution({ solution }) {
  const { first, last } = solution
  return (
    <div className="feedback solution">
      <div className="row"><strong>Answer revealed</strong><b>0/10</b></div>
      <p>{solution.answer}</p>
      <h3>How it works</h3>
      <small>{first === last ? 'Line ' + first : 'Lines ' + first + '–' + last}</small>
      <p>{solution.explanation}</p>
      <h3>How to say it in an interview</h3>
      <p>{solution.example}</p>
      {solution.check && (
        <>
          <h3>Check yourself · ungraded</h3>
          <p>{solution.check}</p>
        </>
      )}
    </div>
  )
}

function Feedback({ result }) {
  if (result.solution) return <Solution solution={result.solution} />
  return (
    <>
      <small>Your answer</small>
      <p>{result.answer}</p>
      <div className="feedback">
        <div className="row">
          <strong>{result.mode === 'Local' ? 'Local estimate' : 'AI feedback'}</strong>
          <b>{result.score}/10</b>
        </div>
        {result.cap < 10 && <small>Maximum after hints · {result.cap}/10</small>}
        <p>{result.feedback}</p>
      </div>
    </>
  )
}

function Help({ question, busy, act }) {
  const [confirm, setConfirm] = useState(false)
  const used = question.hints?.length || 0
  if (confirm) {
    return (
      <div className="confirm" role="group" aria-label="Confirm reveal">
        <strong>Reveal the answer?</strong>
        <p>This ends the question with 0/10. Your draft will be discarded.</p>
        <div className="tools">
          <button type="button" disabled={!!busy} onClick={() => setConfirm(false)}>Keep trying</button>
          <button type="button" disabled={!!busy} onClick={() => act('reveal')}>
            <Eye />
            {busy === 'reveal' ? 'Preparing…' : 'Reveal for 0/10'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="tools">
        <button type="button" disabled={!!busy || used >= 2} onClick={() => act('hint')}>
          <Lightbulb />
          {busy === 'hint' ? 'Thinking…' : ['Get hint', 'Get hint 2', 'Hints used'][used]}
        </button>
        <button type="button" disabled={!!busy} onClick={() => setConfirm(true)}>
          <Eye />Show answer
        </button>
      </div>
      <small className="cost">
        Max {10 - used}/10 now{used < 2 && ' · ' + (9 - used) + '/10 after a hint'} · 0/10 if revealed
      </small>
    </>
  )
}

function Stats({ stats }) {
  return (
    <section className="assistance" aria-label="Practice statistics">
      <div><strong>{stats.independent}</strong><small>Unaided answers</small></div>
      <div><strong>{stats.accuracy === null ? '—' : stats.accuracy + '%'}</strong><small>Unaided average</small></div>
      <div><strong>{stats.hints}</strong><small>Hints used</small></div>
      <div><strong>{stats.reveals}</strong><small>Revealed answers</small></div>
    </section>
  )
}

function Mode({ viva }) {
  return (
    <span className="modeName">
      {viva.practice_mode === 'learning' ? 'Learning' : 'Interview'} mode
    </span>
  )
}

function ReviewLabel({ result }) {
  if (result.solution) return <small>Revealed</small>
  const n = result.hints?.length
  return <small>{n ? n + (n === 1 ? ' hint' : ' hints') : 'Unaided'}</small>
}

function PreviousSolution({ previous }) {
  if (!previous?.solution) return null
  return (
    <details className="previous">
      <summary>Review previous answer <ChevronDown /></summary>
      <Solution solution={previous.solution} />
    </details>
  )
}

function Report({ viva }) {
  const weak = viva.topics.filter(t => t.percent < 70)
  return (
    <div className="report">
      <div className="row">
        <div>
          <div className="eyebrow"><CheckCircle2 /> Viva completed</div>
          <h1>Session report</h1>
          <p>{viva.filename} · {viva.language} · <Mode viva={viva} /></p>
        </div>
        <a className="primary" href="/upload"><Plus /> New viva</a>
      </div>
      <div className="results">
        <TiltCard className="card score" strength={5}>
          <div className="ring" style={{ '--score': viva.score + '%' }}>
            <strong>{viva.score}%</strong>
          </div>
          <h3>Overall score</h3>
          <small>{viva.answered} answers</small>
        </TiltCard>
        <div className="card breakdown">
          <h2><Target /> Topic scores</h2>
          {viva.topics.map(t => (
            <div key={t.topic}>
              <div className="row"><strong>{t.topic}</strong>{t.percent}%</div>
              <div className="track">
                <div
                  style={{
                    width: t.percent + '%',
                    background: t.percent < 70 ? 'var(--coral)' : undefined,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      {viva.stats && <Stats stats={viva.stats} />}
      {viva.answers.some(a => a.mode === 'Local') && (
        <p className="notice">
          Includes local estimates based on keywords, code references and examples. These scores cannot verify correctness.
        </p>
      )}
      <h2>{weak.length ? 'Weak areas' : 'What to practice next'}</h2>
      {(weak.length ? weak : viva.topics.slice(0, 1)).map(t => (
        <div className="tip" key={t.topic}>
          <strong>{t.topic}</strong>
          <p>{t.tip}</p>
        </div>
      ))}
      <h2>Answer review</h2>
      {viva.answers.map((a, i) => (
        <details className="card review" key={i}>
          <summary>
            <span>{i + 1}. {a.text}<ReviewLabel result={a} /></span>
            <b>{a.score}/10</b>
            <ChevronDown />
          </summary>
          <Hints items={a.hints} />
          <Feedback result={a} />
        </details>
      ))}
      <Source viva={viva} />
    </div>
  )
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

  useEffect(() => {
    if (!viva) return
    const target = document.querySelector('.question .clue:last-child') || document.querySelector('.question')
    if (target && target.getBoundingClientRect().top < 0) target.scrollIntoView({ block: 'start' })
  }, [viva, review])

  async function act(action) {
    if (busy) return
    setBusy(action)
    setError('')
    try {
      const data = { action, index: viva.answered }
      if (action === 'answer') data.answer = answer
      if (action === 'hint') data.hint_number = (viva.question.hints?.length || 0) + 1
      const next = await api('sessions/' + id, data)
      if (action !== 'hint') {
        setReview(true)
        setAnswer('')
      }
      setViva(next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!viva) {
    return error
      ? <p role="alert">{error} <a href="/">Back to dashboard</a></p>
      : <p>Loading session…</p>
  }
  if (viva.score !== null && !review) return <Report viva={viva} />

  const last = viva.answers.at(-1)
  const q = review ? last : viva.question

  return (
    <>
      <div className="row">
        <h1>Viva session</h1>
        <small>{viva.answered} of {viva.total} answered</small>
      </div>
      <Mode viva={viva} />
      <div className="track">
        <div style={{ width: (100 * viva.answered / viva.total) + '%' }} />
      </div>
      <div className="session">
        <Source viva={{ ...viva, question: q }} />
        <div className="card question">
          <div className="eyebrow">
            <Sparkles /> {q.followup ? 'Follow-up' : 'Question ' + (viva.answered + (review ? 0 : 1))} · {q.topic}
          </div>
          <h2>{q.text}</h2>
          {review ? (
            <>
              <Feedback result={last} />
              <button
                className="primary"
                onClick={() => {
                  if (viva.score !== null) location.replace('/report/' + id)
                  else setReview(false)
                }}
              >
                {viva.score !== null ? 'View report' : viva.question.followup ? 'Continue to follow-up' : 'Next question'}{' '}
                <ArrowRight />
              </button>
            </>
          ) : (
            <form onSubmit={e => { e.preventDefault(); act('answer') }}>
              <PreviousSolution previous={last} />
              <div aria-live="polite"><Hints items={q.hints} /></div>
              <label htmlFor="answer">Your answer</label>
              <textarea
                id="answer"
                required
                value={answer}
                disabled={!!busy && busy !== 'hint'}
                onChange={e => setAnswer(e.target.value)}
                placeholder="Explain your reasoning here…"
                rows="5"
                maxLength={3000}
              />
              <div className="row">
                <small>{viva.mode === 'Local' ? 'Local practice · estimated scores' : 'AI practice'}</small>
                <small>{answer.length}/3000</small>
              </div>
              {viva.practice_mode === 'learning' && (
                viva.help_available
                  ? <Help question={q} busy={busy} act={act} />
                  : <p className="notice">AI help is offline. You can still answer on your own.</p>
              )}
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={!!busy || !answer.trim()}>
                {busy === 'answer' ? 'Checking answer…' : 'Submit answer'} <ArrowRight />
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  )
}
