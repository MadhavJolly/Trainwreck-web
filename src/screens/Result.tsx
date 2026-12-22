import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Key, Eyebrow, Sheet, toast, BEAT_COLOURS, Icon, Vinyl } from '../ui/bits'
import { haptics } from '../game/haptics'
import { Days, DailyWreck, DailyShare, Endless, HAZARDS, HoldStory, Scoring, fmt1, fmtInt, revealLine } from '../game/core'
import { game } from '../game/mix'
import { engine } from '../game/engine'
import { level } from '../game/store'
import markSvg from '../mark.html?raw'
import type { Result as R } from '../game/mix'
import { ON_DECKS } from '../game/lessons'
import { store, useSave } from '../game/store'
import { publicUrl } from '../game/platform'

export const appUrl = publicUrl

/** Same formats as the iPhone app: spoiler-free, no track names on the daily. */
export function shareText(r: R) {
  const sv = store.get(); const streak = sv.streak.count
  const grid = Scoring.beatText(r.run.beats) + (r.rode ? '' : ' 💥')
  const streakLine = streak > 1 ? `\n🔥 ${streak}` : ''
  if (r.mode === 'daily') return DailyShare.text(sv.runs, streak) + `\n${appUrl()}`
  if (r.mode === 'endless') return `Trainwreck Endless 🎧\n${fmtInt(r.score ?? 0)} pts / ${r.mixes} ${r.mixes === 1 ? 'mix' : 'mixes'} / ${r.grade}\n${grid}${streakLine}`
  return `Trainwreck practice 🎧\n${r.a.title} into ${r.b.title}\n${fmt1(r.time)}s / ${r.grade}\n${grid}\nSame pair: ${appUrl()}?seed=${r.run.seed}`
}

export async function share(text: string) {
  try {
    if (navigator.share && /Mobi|Android|iPhone/.test(navigator.userAgent)) { await navigator.share({ text }); return }
  } catch { /* closed the sheet */ return }
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it anywhere.') } catch { toast('Could not copy here') }
}

export function BeatGrid({ beats, of }: { beats: number[]; of: number }) {
  const cells: (number | null)[] = []
  for (let i = 0; i < of; i++) { if (i > 0 && i % 4 === 0) cells.push(null); cells.push(i < beats.length ? beats[i] : -1) }
  return <div className="grid16" style={{ gridTemplateColumns: `repeat(${cells.length}, 1fr)` }}>{cells.map((c, i) => c === null ? <span key={i} /> : <i key={i} style={{ background: c < 0 ? 'rgba(0,0,0,0.15)' : BEAT_COLOURS[c] }} />)}</div>
}

export function Result({ r, onNext }: { r: R; onNext: (what: 'again' | 'learn' | 'home') => void }) {
  const s = useSave()
  const daily = r.mode === 'daily'
  const left = daily ? DailyWreck.state(s.runs) : null
  const triesLeft = left?.kind === 'open' ? left.left : 0

  const [flash, setFlash] = useState(!!r.flash)
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(false), 2600); return () => clearTimeout(t) }, [flash])
  if (flash) return <LockFlash r={r} onDone={() => setFlash(false)} />

  if (r.mode === 'lesson') {
    const l = r.lesson!
    if (r.first) return (
      <div className="ob fade-in" style={{ justifyContent: 'center' }}>
        <div className={'locked-flash ' + (r.passed ? 'sweep' : 'neutral')}>{r.passed ? 'LOCKED.' : 'NEARLY.'}</div>
        <div className="h2">{r.held} of {r.of} beats held</div>
        <div className="muted">{r.passed ? 'That sound, two kicks landing as one, is the whole game.' : "That's the hard bit done: you dropped it. Two kicks landing as one is the whole game. Today's Wreck is next."}</div>
        <div style={{ flex: 1 }} />
        <Key tone="lime" size="lg" onClick={() => onNext('learn')}>KEEP IT</Key>
      </div>
    )
    return (
      <div className="ob fade-in" style={{ justifyContent: 'center' }}>
        <Eyebrow c={r.passed ? 'var(--lock)' : 'var(--red)'}>{l.title.toUpperCase()}</Eyebrow>
        <div className={'locked-flash ' + (r.passed ? 'sweep' : 'bad')}>{r.passed ? 'PASSED.' : r.grade === 'Out of time' ? 'OUT OF TIME.' : 'NOT YET.'}</div>
        <div className="h3">{r.held} of {r.of} beats in time · {l.pass} to pass</div>
        <div className="card tight" style={{ background: 'var(--surface)' }}><BeatGrid beats={r.run.beats} of={r.of} /></div>
        {r.passed && ON_DECKS[l.id] && <div className="card"><Eyebrow c="var(--vu)">ON REAL DECKS</Eyebrow><div className="small" style={{ marginTop: 6 }}>{ON_DECKS[l.id]}</div></div>}
        <div style={{ flex: 1 }} />
        {r.passed ? <>
          <Key tone="lime" size="lg" onClick={() => onNext('learn')}>NEXT</Key>
          <Key size="md" onClick={() => onNext('again')}>GO AGAIN</Key>
        </> : <>
          <Key tone="lime" size="lg" onClick={() => onNext('again')}>TRY AGAIN</Key>
          <Key size="md" onClick={() => onNext('learn')}>BACK TO LEARN</Key>
        </>}
      </div>
    )
  }

  return <Reveal r={r} onNext={onNext} triesLeft={triesLeft} />
}

const MODE_TITLE: Record<string, string> = { daily: 'Daily Wreck', practice: 'Practice', endless: 'Endless' }

/** Full Lime moment when you ride it (DrillView.swift LockFlashView). Tap or wait to see the reveal. */
function LockFlash({ r, onDone }: { r: R; onDone: () => void }) {
  return (
    <button className="lockflash" onClick={onDone} aria-label="Locked. Tap to see your result">
      <div className="lockflash-in">
        <div className="lockflash-word">LOCKED</div>
        <div className="lockflash-title">{r.mode === 'daily' ? `TRY ${r.tryNo} OF 3` : 'YOU RODE IT'}</div>
        <div className="lockflash-cells">{Array.from({ length: r.of }, (_, i) => <i key={i} className={i < r.held ? 'on' : ''} />)}</div>
        <div className="row mono" style={{ justifyContent: 'space-between', color: 'var(--bg)' }}><span>{r.held} OF {r.of} BEATS HELD</span><span>+{r.xp} XP</span></div>
      </div>
    </button>
  )
}

type Feat = { title: string; line: string }

/** Named things you did, best first (the Duolingo "Mustache Magic!" moment). Only real ones, never filler. */
export function feats(r: R, streak: number): Feat[] {
  const out: Feat[] = []
  if (r.mode === 'endless') {
    const chain = r.chain ?? []
    if (chain.length >= 2 && chain.every(c => c.held >= Scoring.endlessHoldBeats)) out.push({ title: 'Clean chain', line: `All ${chain.length} mixes held every single beat.` })
    if ((r.heat ?? 0) >= 2) out.push({ title: 'Hot room', line: `You kept mixing with ${r.heat} hazards running.` })
    if ((r.mixes ?? 0) >= 5) out.push({ title: 'Marathon set', line: `${r.mixes} records in a row without losing the floor.` })
    if (!r.wrecked && (r.mixes ?? 0) > 0) out.push({ title: 'Walked off clean', line: 'Left the booth with lives to spare.' })
    return out
  }
  if (!r.rode) return out
  const worst = r.hold.length ? Math.max(...r.hold.map(Math.abs)) : 999
  if (r.mode === 'daily' && r.tryNo === 1) out.push({ title: 'First try', line: "You rode today's Wreck before it could warm up." })
  if (r.run.held === Scoring.holdBeats && worst <= 15) out.push({ title: 'Surgical', line: 'Sixteen beats and B never drifted past 15ms.' })
  else if (r.run.held === Scoring.holdBeats) out.push({ title: 'Glued', line: 'All 16 beats held. Not one slipped.' })
  if (r.lock < 1) out.push({ title: 'Quick hands', line: `Dropped, matched and locked in ${fmt1(r.lock)}s.` })
  if (r.run.touches === 0) out.push({ title: 'Hands off', line: 'Never touched the platter. The pitch fader did it all.' })
  if (r.mode === 'daily' && streak >= 3) out.push({ title: 'On a roll', line: `${streak} days in a row now.` })
  return out
}

type Tile = { label: string; value: number; decimals: number; suffix: string; colour: string; icon: ReactNode }

/** Counts up from zero once its turn comes, then ticks. */
function StatTile({ t, delay }: { t: Tile; delay: number }) {
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [v, setV] = useState(reduce ? t.value : 0)
  useEffect(() => {
    if (reduce) return
    let raf = 0; let start = 0
    const dur = 650
    const step = (ts: number) => {
      if (!start) start = ts
      const k = Math.min(1, (ts - start) / dur)
      setV(t.value * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf = requestAnimationFrame(step)
      else { haptics.tick(); engine.play('pop_0', 0.25) }
    }
    const timer = setTimeout(() => { raf = requestAnimationFrame(step) }, delay)
    return () => { clearTimeout(timer); cancelAnimationFrame(raf) }
  }, [t.value, delay, reduce])
  return (
    <div className="stat-tile" style={{ ['--c' as any]: t.colour, animationDelay: `${delay - 250}ms` }}>
      <div className="stat-tile-head">{t.label}</div>
      <div className="stat-tile-body">{t.icon}<span className="num">{v.toFixed(t.decimals)}{t.suffix}</span></div>
    </div>
  )
}

/** Celebrate first, then three tiles, then one Lime key. The detail lives one step away in Review the mix. */
function Reveal({ r, onNext, triesLeft }: { r: R; onNext: (w: 'again' | 'learn' | 'home') => void; triesLeft: number }) {
  const s = useSave()
  const [step, setStep] = useState<'celebrate' | 'review'>('celebrate')
  const endless = r.mode === 'endless'
  const daily = r.mode === 'daily'
  const lv = level(s.xp)
  const text = shareText(r)
  const shareIt = useShareCard(r, text)
  const fs = useMemo(() => feats(r, s.streak.count), [r])
  const good = endless ? (r.mixes ?? 0) > 0 : r.rode
  const again = daily ? (triesLeft > 0 && !r.rode ? 'TRY AGAIN' : null) : r.mode === 'practice' ? 'SAME AGAIN' : 'GO AGAIN'
  const head = fs[0] ?? { title: endless ? (good ? r.grade : 'Trainwrecked') : r.rode ? r.grade : r.grade === 'Out of time' ? 'Out of time' : 'Trainwrecked', line: revealLine(r.mode, r.grade, !!r.ranOut, Math.round(r.run.ts / 1000)) }
  const tiles: Tile[] = endless
    ? [{ label: 'POINTS', value: r.score ?? 0, decimals: 0, suffix: '', colour: 'var(--lock)', icon: Icon.bolt },
       { label: 'MIXES', value: r.mixes ?? 0, decimals: 0, suffix: '', colour: 'var(--label)', icon: <span className="tile-disc" /> },
       { label: 'PEAK HEAT', value: r.heat ?? 0, decimals: 0, suffix: '', colour: 'var(--splatter)', icon: Icon.fire }]
    : [{ label: 'XP', value: r.xp, decimals: 0, suffix: '', colour: 'var(--vu)', icon: Icon.bolt },
       { label: 'TIME', value: r.time, decimals: 1, suffix: 's', colour: 'var(--label)', icon: Icon.clock },
       { label: 'HELD', value: r.run.held, decimals: 0, suffix: '/16', colour: good ? 'var(--lock)' : 'var(--red)', icon: <span className="tile-disc" /> }]
  if (endless) tiles[0].label = 'POINTS'

  const primary = again
    ? <Key size="lg" tone="lime" onClick={() => onNext('again')}>{again}</Key>
    : <Key size="lg" tone="lime" onClick={shareIt.go}>SHARE YOUR CARD</Key>

  if (step === 'review') return (
    <div className="reveal fade-in">
      <div className="reveal-scroll">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="icon-circle" onClick={() => { setStep('celebrate'); window.scrollTo(0, 0) }} aria-label="Back to your result">←</button>
          <div style={{ textAlign: 'center' }}><Eyebrow>REVIEW THE MIX</Eyebrow><div className="small" style={{ fontWeight: 700, marginTop: 2 }}>{MODE_TITLE[r.mode]}{r.a.genre ? ' / ' + r.a.genre : ''}</div></div>
          <button className="icon-circle" onClick={() => { game.leave(); onNext('home') }} aria-label="Back to Play">✕</button>
        </div>
        {r.hold.length > 0 && <HoldCard r={r} endless={endless} />}
        {endless && (r.chain ?? []).length > 0 && (
          <div>
            <Eyebrow>THE CHAIN</Eyebrow>
            <div style={{ marginTop: 6 }}>{r.chain!.map(e => { const ok = e.held >= Scoring.endlessPassBeats; return (
              <div key={e.id} className="chain-row">
                <span className="mono muted" style={{ width: 22 }}>{e.id + 1}</span>
                <div className="grow col" style={{ gap: 5, minWidth: 0, padding: '8px 0' }}><span className="small" style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.title}</span>{e.states && <BeatStrip states={e.states} cell={7} />}</div>
                <span className="mono muted num">{fmt1(e.lock)}s</span>
                <span className="mono num" style={{ width: 44, textAlign: 'right', color: ok ? 'var(--lock)' : 'var(--red)' }}>{e.held}/{Scoring.endlessHoldBeats}</span>
                <span className="mono num" style={{ width: 82, textAlign: 'right' }}>{ok ? `x${e.mult} +${e.points}` : 'wreck'}</span>
              </div>) })}</div>
          </div>
        )}
        {!endless && (
          <div className="row" style={{ gap: 8 }}>
            {[[`${r.run.tempoOff > 0 ? '+' : ''}${r.run.tempoOff.toFixed(2)}%`, 'Tempo off'], [`${fmt1(r.lock)}s`, 'To lock'], [String(r.run.touches), 'Touches']].map(([v, l]) =>
              <div key={l} className="card tight grow"><div className="h3 num">{v}</div><div style={{ fontSize: 11 }} className="muted">{l}</div></div>)}
          </div>
        )}
        <ShareCard r={r} text={text} />
      </div>
      <div className="action-bar">
        <div className="grow">{again ? primary : <Key size="lg" onClick={() => { game.leave(); onNext('home') }}>DONE</Key>}</div>
      </div>
      {shareIt.sheet}
    </div>
  )

  return (
    <div className="reveal celebrate fade-in">
      <div className="reveal-scroll">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><Eyebrow>{MODE_TITLE[r.mode].toUpperCase()}{daily && r.tryNo ? ` · TRY ${r.tryNo} OF 3` : ''}</Eyebrow><div className="small muted" style={{ marginTop: 2 }}>{r.a.genre}</div></div>
          <button className="icon-circle" onClick={() => { game.leave(); onNext('home') }} aria-label="Back to Play">✕</button>
        </div>
        <div className="celebrate-hero">
          <div className={'celebrate-disc' + (good ? '' : ' bad')}>
            <Vinyl size={150} label={good ? 'var(--lock)' : 'var(--red)'} spin={good}>
              <span style={{ color: 'var(--bg)' }}>{good ? Icon.tick : Icon.cross}</span>
            </Vinyl>
            {good && <><i className="spark s1" /><i className="spark s2" /><i className="spark s3" /></>}
          </div>
          <span className={'stamp' + (good ? '' : ' bad')} style={{ alignSelf: 'center' }}>{r.grade.toUpperCase()}</span>
          <h1 className="celebrate-title" style={{ color: good ? 'var(--lock)' : 'var(--red)' }}>{head.title}{good ? '!' : '.'}</h1>
          <div className="celebrate-line">{head.line}</div>
          {fs.length > 1 && <div className="row" style={{ gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>{fs.slice(1, 4).map(f => <span key={f.title} className="feat-chip">{Icon.tick}{f.title}</span>)}</div>}
        </div>
        <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>{tiles.map((t, i) => <StatTile key={t.label} t={t} delay={500 + i * 380} />)}</div>
        <div className="card row" style={{ gap: 12 }}>
          <span className="mono" style={{ color: 'var(--vu)' }}>+{r.xp} XP</span>
          <div className="grow col" style={{ gap: 5 }}>
            <div className="row small" style={{ justifyContent: 'space-between' }}><span style={{ fontWeight: 700 }}>Level {lv.level}</span><span className="muted num">{lv.into}/{lv.need}</span></div>
            <div className="progress"><i className="grow-in" style={{ width: `${(lv.into / lv.need) * 100}%`, background: 'var(--vu)' }} /></div>
          </div>
          {s.streak.count > 0 && <span className="row mono" style={{ gap: 4, color: 'var(--splatter)' }}>{Icon.flameSmall}{s.streak.count}</span>}
        </div>
      </div>
      <div className="action-bar col" style={{ gap: 4 }}>
        {primary}
        <Key size="md" onClick={() => { setStep('review'); window.scrollTo(0, 0) }}>REVIEW THE MIX</Key>
        <button className="text-btn" onClick={() => { game.leave(); onNext('home') }}>DONE</button>
      </div>
      {shareIt.sheet}
    </div>
  )
}

/** Sixteen cells in four bars of four. Lock held, VU close, red slipped (RevealView.swift BeatStrip). */
export function BeatStrip({ states, cell = 16, numbered = false, of = 16 }: { states: number[]; cell?: number; numbered?: boolean; of?: number }) {
  const full = Array.from({ length: Math.max(of, states.length) }, (_, i) => i < states.length ? states[i] : -1)
  const bars: number[][] = []; for (let i = 0; i < full.length; i += 4) bars.push(full.slice(i, i + 4))
  return (
    <div className="row" style={{ gap: cell * 0.55, alignItems: 'flex-start' }} aria-label={`${states.filter(x => x === 0).length} held, ${states.filter(x => x === 1).length} close, ${states.filter(x => x >= 2).length} slipped`}>
      {bars.map((b, bi) => (
        <div key={bi} className="col" style={{ gap: 4 }}>
          <div className="row" style={{ gap: Math.max(2, cell * 0.16) }}>{b.map((v, j) => <i key={j} style={{ width: cell, height: cell * 1.5, borderRadius: cell * 0.28, background: v < 0 ? 'var(--line)' : BEAT_COLOURS[v], display: 'block' }} />)}</div>
          {numbered && <span className="mono muted" style={{ fontSize: 10 }}>{bi * 4 + 1}</span>}
        </div>
      ))}
    </div>
  )
}

function HoldCard({ r, endless }: { r: R; endless: boolean }) {
  const [show, setShow] = useState(false)
  const states = Scoring.beatStates(r.hold)
  return (
    <div className="card" style={{ padding: 16, borderRadius: 20 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow"><Eyebrow>{endless ? 'YOUR HOLD, LAST MIX' : 'YOUR HOLD'}</Eyebrow><div style={{ fontWeight: 700, fontSize: 16, marginTop: 2 }}>{HoldStory.headline(states)}</div></div>
        {r.canReplay && <button className="icon-circle filled" onClick={() => game.playBlend()} aria-label="Play ten seconds of your blend">▶</button>}
      </div>
      <div style={{ margin: '12px 0' }}><BeatStrip states={states} cell={15} numbered of={r.of} /></div>
      <div className="row small muted" style={{ gap: 14 }}>{[['var(--lock)', 'Held'], ['var(--vu)', 'Close'], ['var(--red)', 'Slipped']].map(([c, t]) => <span key={t} className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 14, borderRadius: 3, background: c, display: 'block' }} />{t}</span>)}</div>
      <div className="small muted" style={{ marginTop: 12 }}>{HoldStory.detail(r.hold)}</div>
      {r.trace.length > 1 && <button className="small" style={{ fontWeight: 600, minHeight: 44 }} onClick={() => setShow(!show)}>{show ? 'Hide the drift graph ⌃' : 'Show the drift graph ⌄'}</button>}
      {show && <TraceChart r={r} />}
    </div>
  )
}

/** How far B sat from A on every beat, from the drop to the end of the hold (RevealView.swift TraceChart). */
function TraceChart({ r }: { r: R }) {
  const W = 600, H = 130, range = 150, tol = Scoring.toleranceMs
  const pts = r.trace; const b0 = pts[0].beat, span = Math.max(1, pts[pts.length - 1].beat - b0)
  const x = (b: number) => 2 + (b - b0) / span * (W - 4)
  const y = (o: number) => H / 2 - Math.max(-range, Math.min(range, o)) / range * (H / 2 - 12)
  const lockX = x(Math.max(b0, Math.min(pts[pts.length - 1].beat, r.lockBeat)))
  let d = ''; let prev: { beat: number; off: number } | null = null
  for (const p of pts) { d += (prev && Math.abs(p.off - prev.off) <= r.halfBeatMs ? 'L' : 'M') + x(p.beat).toFixed(1) + ' ' + y(p.off).toFixed(1); prev = p }
  const dots = pts.filter(p => p.beat > r.lockBeat && Math.abs(p.off) > tol).map(p => `M${x(p.beat).toFixed(1)} ${y(p.off).toFixed(1)}l0 0`).join('')
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 6 }}>How far B sat from A on every beat. The band in the middle is the tolerance, the shaded part is your hold.</div>
      <div style={{ position: 'relative', height: H }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} style={{ display: 'block' }}>
          <defs><linearGradient id="wake" x1="0" x2="1"><stop offset="0" stopColor="#FF5B1F" /><stop offset=".35" stopColor="#FF8AD0" /><stop offset=".7" stopColor="#FFC93D" /><stop offset="1" stopColor="#D9FF4A" /></linearGradient></defs>
          <rect x={lockX} y={0} width={W - lockX} height={H} fill="rgba(244,241,234,0.05)" />
          <rect x={0} y={y(tol)} width={W} height={y(-tol) - y(tol)} fill="rgba(244,241,234,0.08)" />
          <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#2E2C36" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          <line x1={lockX} x2={lockX} y1={0} y2={H} stroke="rgba(244,241,234,0.6)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke="url(#wake)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={dots} stroke="#FF4FD8" strokeWidth={6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="mono" style={{ position: 'absolute', left: 2, top: 0, fontSize: 10, color: 'var(--label)' }}>B AHEAD</span>
        <span className="mono" style={{ position: 'absolute', left: 2, bottom: 0, fontSize: 10, color: 'var(--label)' }}>B BEHIND</span>
        <span className="mono" style={{ position: 'absolute', right: 2, top: 0, fontSize: 10 }}>HANDS OFF</span>
      </div>
      <div className="row mono muted" style={{ justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}><span>DROP</span><span>END OF HOLD</span></div>
    </div>
  )
}

/** The story-shaped share card (RevealView.swift ShareFlyer): Ink on the lock gradient frame, no track names. */
function flyerData(r: R) {
  const sv = store.get()
  if (r.mode === 'daily') {
    const st = DailyWreck.state(sv.runs)
    const rows = DailyShare.rows(sv.runs)
    return { kicker: `Daily Wreck #${Days.dropNo()} · ${new Date().getDate()} ${Days.month()}`, value: DailyShare.scoreLine(sv.runs), sub: st.kind === 'won' ? `LOCKED IN ${fmt1(st.run.lock)}s` : 'TRAINWRECKED', rows: rows.map(x => x.levels), wrecks: rows.map(x => x.wrecked) }
  }
  return { kicker: MODE_TITLE[r.mode] + (r.a.genre ? ' · ' + r.a.genre : ''), value: r.mode === 'endless' ? fmtInt(r.score ?? 0) : fmt1(r.time) + 's', sub: r.grade.toUpperCase(), rows: r.mode === 'endless' && r.chain?.length ? r.chain.slice(-6).map(c => c.states ?? []) : [Scoring.beatStates(r.hold)], wrecks: r.mode === 'endless' && r.chain?.length ? r.chain.slice(-6).map(c => c.held < Scoring.endlessPassBeats) : [!r.rode] }
}

function useShareCard(r: R, text: string) {
  const s = useSave()
  const f = useMemo(() => flyerData(r), [r])
  const [img, setImg] = useState<string | null>(null)
  const go = async () => {
    const blob = await renderFlyer(f, s.name || 'you', s.streak.count)
    const file = new File([blob], 'trainwreck.png', { type: 'image/png' })
    try { if ((navigator as any).canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return } } catch { return }
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Card copied. Paste it anywhere.'); return } catch { /* fall through */ }
    setImg(URL.createObjectURL(blob))
  }
  const sheet = img ? <Sheet onClose={() => setImg(null)}><Eyebrow>YOUR CARD</Eyebrow><img src={img} alt="Your Trainwreck share card" style={{ width: '100%', borderRadius: 22, marginTop: 10 }} /><div className="small muted" style={{ margin: '10px 0' }}>Press and hold the card to save or share it.</div><Key onClick={() => setImg(null)}>DONE</Key></Sheet> : null
  return { f, go, sheet }
}

function ShareCard({ r, text }: { r: R; text: string }) {
  const s = useSave()
  const { f, go, sheet } = useShareCard(r, text)
  return (
    <div className="col" style={{ gap: 12 }}>
      <Eyebrow>YOUR CARD</Eyebrow>
      <Flyer f={f} name={s.name || 'you'} streak={s.streak.count} />
      <div className="row" style={{ gap: 10 }}>
        <div className="grow"><Key size="lg" tone="bone" onClick={go}>SHARE CARD</Key></div>
        <div style={{ width: 130 }}><Key size="lg" onClick={() => share(text)}>TEXT</Key></div>
      </div>
      <pre className="share-text">{text}</pre>
      {sheet}
    </div>
  )
}

function Flyer({ f, name, streak }: { f: ReturnType<typeof flyerData>; name: string; streak: number }) {
  return (
    <div className="flyer-story" aria-label={`Share card: ${f.value}, ${f.sub}`}>
      <div className="flyer-ink">
        <div className="row" style={{ gap: 5 }}><span dangerouslySetInnerHTML={{ __html: markSvg }} style={{ transform: 'scale(0.4)', transformOrigin: 'left center', width: 22, height: 20, display: 'inline-flex', alignItems: 'center' }} /><span style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: 16, letterSpacing: '-0.03em' }}>TRAINWRECK</span></div>
        <div className="mono muted" style={{ marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden' }}>{f.kicker.toUpperCase()}</div>
        <div className="flyer-value num">{f.value}</div>
        <div style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: 20 }}>{f.sub}</div>
        <div className="col" style={{ gap: 8, marginTop: 20 }}>{f.rows.map((row, i) => <div key={i} className="row" style={{ gap: 6 }}><BeatStrip states={row} cell={11} />{f.wrecks[i] && <span style={{ fontSize: 12 }}>💥</span>}</div>)}</div>
        <div className="grow" />
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="grow"><div className="small" style={{ fontWeight: 700 }}>{name}</div><div className="muted" style={{ fontSize: 12 }}>{streak > 0 ? `${streak} day streak` : 'Trainwreck'}</div></div>
          <div className="mono muted" style={{ fontSize: 10, textAlign: 'right' }}>CAN YOU<br />BEAT IT?</div>
        </div>
      </div>
    </div>
  )
}

/** Draws the same card at 3x for sharing as an image. */
async function renderFlyer(f: ReturnType<typeof flyerData>, name: string, streak: number): Promise<Blob> {
  await document.fonts.ready
  const S = 3, W = 300, H = 533
  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S
  const g = c.getContext('2d')!; g.scale(S, S)
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
  const grad = g.createLinearGradient(0, 0, W, H); [['#FF5B1F', 0], ['#FF8AD0', 0.35], ['#FFC93D', 0.7], ['#D9FF4A', 1]].forEach(([col, o]) => grad.addColorStop(o as number, col as string))
  rr(0, 0, W, H, 22); g.fillStyle = grad; g.fill()
  rr(16, 64, 268, 453, 14); g.fillStyle = '#07070A'; g.fill()
  const X = 36; let Y = 84
  const mark = new Image(); mark.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markSvg.replace(/<svg /, '<svg xmlns="http://www.w3.org/2000/svg" '))
  await new Promise(res => { mark.onload = res; mark.onerror = res })
  try { g.drawImage(mark, X, Y, 26, 20) } catch { /* no mark */ }
  g.fillStyle = '#F4F1EA'; g.font = '900 16px "Work Sans"'; g.textBaseline = 'middle'; g.fillText('TRAINWRECK', X + 31, Y + 11)
  Y += 30; g.fillStyle = '#A9A6B0'; g.font = '800 11px Inter'; g.textBaseline = 'top'; g.fillText(f.kicker.toUpperCase().slice(0, 34), X, Y)
  let size = 110; g.font = `900 ${size}px "Work Sans"`; while (g.measureText(f.value).width > 228 && size > 40) { size -= 4; g.font = `900 ${size}px "Work Sans"` }
  Y += 26; g.fillStyle = '#D9FF4A'; g.fillText(f.value, X - 2, Y); Y += size * 0.95
  g.fillStyle = '#F4F1EA'; g.font = '900 20px "Work Sans"'; g.fillText(f.sub, X, Y); Y += 44
  const cols = ['#D9FF4A', '#FFC93D', '#FF3B30']
  for (let i = 0; i < f.rows.length; i++) {
    let x = X
    for (let b = 0; b < 16; b++) { const v = f.rows[i][b]; if (b && b % 4 === 0) x += 6; rr(x, Y, 11, 16.5, 3); g.fillStyle = v === undefined ? '#2E2C36' : cols[Math.max(0, Math.min(2, v))]; g.fill(); x += 13 }
    if (f.wrecks[i]) { g.font = '12px sans-serif'; g.fillText('💥', x + 4, Y + 1) }
    Y += 24
  }
  g.textBaseline = 'alphabetic'; g.fillStyle = '#F4F1EA'; g.font = '700 14px Inter'; g.fillText(name, X, 478)
  g.fillStyle = '#A9A6B0'; g.font = '400 12px Inter'; g.fillText(streak > 0 ? `${streak} day streak` : 'Trainwreck', X, 496)
  g.font = '800 10px Inter'; g.textAlign = 'right'; g.fillText('CAN YOU', 264, 484); g.fillText('BEAT IT?', 264, 497)
  return new Promise(res => c.toBlob(b => res(b!), 'image/png'))
}
