import { useEffect } from 'react'
import { drill, useDrill } from '../game/drill'
import { Drill, TapRound, ON_DECKS, lessonNo } from '../game/lessons'
import { Key, Eyebrow, Icon, Vinyl } from '../ui/bits'

export function DrillScreen({ onExit, onNext }: { onExit: () => void; onNext: (w: 'again' | 'learn' | 'home') => void }) {
  const v = useDrill()
  const r = v.rounds[v.index]
  const isTap = r?.kind === 'tap'

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.repeat) return
      const d = drill.v
      const cur = d.rounds[d.index]
      if (e.code === 'Space') { e.preventDefault(); if (cur?.kind === 'tap' && d.phase === 'ask') drill.tap() }
      else if (e.key === 'Enter') { e.preventDefault(); if (d.phase === 'answered') drill.next() }
      else if (e.key === 'r' || e.key === 'R') drill.replay()
      else if (/^[1-3]$/.test(e.key) && d.phase === 'ask' && cur && cur.kind !== 'tap') drill.answer(Number(e.key) - 1)
      else if (e.key === 'Escape') { drill.leave(); onExit() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onExit])

  if (!v.lesson) return null
  const l = v.lesson

  if (v.phase === 'done') return (
    <div className="ob fade-in" style={{ justifyContent: 'center' }}>
      <Eyebrow c={v.passed ? 'var(--lock)' : 'var(--red)'}>{l.title.toUpperCase()}</Eyebrow>
      <div className={'locked-flash ' + (v.passed ? 'sweep' : 'bad')}>{v.passed ? 'PASSED.' : 'NOT YET.'}</div>
      <div className="h3">{v.correct} of {v.rounds.length} right · {l.pass} to pass</div>
      {v.passed && ON_DECKS[l.id] && <div className="card"><Eyebrow c="var(--vu)">ON REAL DECKS</Eyebrow><div className="small" style={{ marginTop: 6 }}>{ON_DECKS[l.id]}</div></div>}
      <div style={{ flex: 1 }} />
      {v.passed ? <><Key tone="lime" size="lg" onClick={() => onNext('learn')}>NEXT</Key><Key size="md" onClick={() => onNext('again')}>GO AGAIN</Key></>
        : <><Key tone="lime" size="lg" onClick={() => onNext('again')}>TRY AGAIN</Key><Key size="md" onClick={() => onNext('learn')}>BACK TO LEARN</Key></>}
    </div>
  )

  const n = lessonNo(l)
  const total = isTap ? TapRound.count(!!r?.bar) : 0
  return (
    <div className="ob fade-in" style={{ maxWidth: 560 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button className="row mono muted" onClick={() => { drill.leave(); onExit() }} aria-label="Leave the lesson">{Icon.close}<span>{n ? `LESSON ${n} · ` : ''}{l.title.toUpperCase()}</span></button>
        <div className="mono num muted">{Math.min(v.index + 1, v.rounds.length || 1)} / {v.rounds.length || '…'}</div>
      </div>
      <div className="steps">{v.rounds.map((_, i) => <i key={i} className={i < v.index || (i === v.index && v.phase === 'answered') ? 'on' : ''} />)}</div>

      <div className="coach" aria-live="polite"><div className="face">◉</div><div className="text">{v.phase === 'error' ? v.error : v.coach}</div></div>

      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 18, justifyContent: 'center', padding: 22 }}>
        <div className="col" style={{ alignItems: 'center', gap: 8 }}>
          <Vinyl size={110} label="var(--bone)" spin={v.phase !== 'loading'}><span className="mono" style={{ color: 'var(--bg)' }}>A</span></Vinyl>
          <div className="lights">{[0, 1, 2, 3].map(i => <i key={i} className={(i === 0 ? 'one ' : '') + (i === v.beatLight ? 'on' : '')} />)}</div>
        </div>
        {!isTap && <Vinyl size={110} label="var(--label)" spin={v.phase === 'ask' || v.phase === 'answered'}><span className="mono" style={{ color: 'var(--bg)' }}>B</span></Vinyl>}
      </div>

      <div style={{ flex: 1 }} />

      {v.phase === 'error' && <Key tone="lime" size="lg" onClick={() => onNext('again')}>TRY AGAIN</Key>}

      {isTap && v.phase === 'ask' && (
        <>
          <div className="row" style={{ justifyContent: 'center', gap: 6 }}>{Array.from({ length: total }, (_, i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 4, background: i < v.taps.length ? (Math.abs(v.taps[i]) <= TapRound.windowMs ? 'var(--lock)' : 'var(--red)') : 'var(--line)' }} />)}</div>
          <button className="pad" onPointerDown={e => { e.preventDefault(); drill.tap() }} aria-label="Tap">
            <div className="h2">{r?.bar ? 'TAP THE ONE' : 'TAP'}</div>
          </button>
          <div className="mono muted" style={{ textAlign: 'center' }}>OR PRESS SPACE</div>
        </>
      )}

      {!isTap && r && (v.phase === 'ask' || v.phase === 'answered') && (
        <>
          <Eyebrow>{Drill.lead(r)}</Eyebrow>
          <div className="row" style={{ alignItems: 'stretch' }}>
            {Drill.choices(r).map((c, i) => {
              const answered = v.phase === 'answered'
              const tone = answered ? (i === r.answer ? 'lime' : (i === v.picked ? 'red' : 'dark')) : 'dark'
              return <div className="grow" key={c}><Key size="lg" tone={tone as any} disabled={answered && tone === 'dark'} onClick={() => drill.answer(i)}>{c}</Key></div>
            })}
          </div>
          {v.phase === 'ask' && <button className="mono muted" style={{ padding: 8 }} onClick={() => drill.replay()}>HEAR IT AGAIN (R)</button>}
        </>
      )}

      {v.phase === 'answered' && (isTap
        ? <Key tone="lime" size="lg" onClick={() => drill.next()}>CONTINUE</Key>
        : <Key size="md" onClick={() => drill.next()}>CONTINUE</Key>)}
    </div>
  )
}
