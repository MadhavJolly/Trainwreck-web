import { useEffect, useRef, useState } from 'react'
import { game, useMix } from '../game/mix'
import { engine } from '../game/engine'
import { Key, Vinyl, Eyebrow, Icon, BEAT_COLOURS } from '../ui/bits'
import { Scoring, Days, Endless, HAZARDS, fmtInt, fmt1, type DraftCard } from '../game/core'
import type { View } from '../game/mix'
import { lessonNo } from '../game/lessons'
import { Result } from './Result'

const rotOf = (d: { phase: number; spb: number; fb: number }) => (((d.phase * d.spb + d.fb) / engine.sr) * 200) % 360

export function Deck({ onExit, onNext }: { onExit: () => void; onNext: (what: 'again' | 'learn' | 'home') => void }) {
  const v = useMix()
  const aRef = useRef<HTMLDivElement>(null)
  const a2Ref = useRef<HTMLDivElement>(null)
  const bRef = useRef<HTMLDivElement>(null)

  // spin both records from the mixer's own phase, outside React
  useEffect(() => {
    let raf = 0, lastA: number | null = null, lastB: number | null = null
    const f = () => {
      raf = requestAnimationFrame(f)
      const s = engine.live()
      if (!s) return
      const ra = s.a.playing ? Math.round(rotOf(s.a) * 4) / 4 : null
      const rb = s.b.playing ? Math.round(rotOf(s.b) * 4) / 4 : 0
      if (ra !== null && ra !== lastA) { lastA = ra; for (const r of [aRef, a2Ref]) if (r.current) r.current.style.transform = `rotate(${ra}deg) translateZ(0)` }
      if (rb !== lastB && bRef.current) { lastB = rb; bRef.current.style.transform = `rotate(${rb}deg) translateZ(0)` }
    }
    f()
    return () => cancelAnimationFrame(raf)
  }, [])

  // keys for laptops
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) game.dropOrRecue() }
      else if (e.key === 'Enter') { e.preventDefault(); game.lockIn() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); game.fineStep(e.shiftKey ? -0.005 : -0.001) }
      else if (e.key === 'ArrowDown') { e.preventDefault(); game.fineStep(e.shiftKey ? 0.005 : 0.001) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (!e.repeat) game.keyNudgeSet(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) game.keyNudgeSet(-1) }
      else if (e.key === '[') { e.preventDefault(); game.setCueMix(game.v.cueMix - 0.1) }
      else if (e.key === ']') { e.preventDefault(); game.setCueMix(game.v.cueMix + 0.1) }
      else if (e.key === 's' || e.key === 'S') { if (!e.repeat) game.toggleSplit() }
      else if (e.key === 'Escape') { game.quit(); if (game.v.phase !== 'done') onExit() }
    }
    const up = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') game.keyNudgeSet(0) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [onExit])

  if (v.phase === 'done' && v.result) return <Result r={v.result} onNext={onNext} />

  const l = v.lesson
  const title = v.mode === 'daily' ? `DAILY WRECK #${Days.dropNo()} · TRY ${v.tryNo} OF 3`
    : v.mode === 'endless' ? `ENDLESS · ${v.mixes} MIXED` : v.mode === 'practice' ? `PRACTICE · ${v.a?.genre ?? ''}`
    : l ? (v.first ? 'YOUR FIRST MIX' : (lessonNo(l) ? `LESSON ${lessonNo(l)} · ${l.title}` : l.title)) : ''
  const dark = v.mode === 'endless' && v.hazards.includes('darkRoom')
  const lights = (!l || l.lights) && !dark
  const strength = game.cueStrength
  const holding = v.phase === 'hold'
  const holdCells = Array.from({ length: v.holdTarget }, (_, i) => i)
  const beats = holding ? Scoring.beatStates(game.holdBeats) : []

  return (
    <div className="deck fade-in" style={{ ['--glow' as any]: 'var(--lock)', background: dark ? '#000' : undefined }}>
      {v.alert && <div className="hazard-alert" role="alert">{v.alert}</div>}
      {v.draft && <Draft v={v} />}
      <div className="deck-top">
        <button className="row mono" style={{ color: 'var(--muted)', fontSize: 12 }} onClick={() => { game.quit(); if (game.v.phase !== 'done') onExit() }} aria-label="Leave the deck">
          {Icon.close}<span>{title}</span>
        </button>
        <div className="row" style={{ gap: 14 }}>
          {!!l?.clock && <div className="mono num" style={{ color: v.clockLeft < 15 ? 'var(--red)' : 'var(--muted)', fontSize: 12 }}>CLOCK {Math.ceil(v.clockLeft)}s</div>}
          <div className="h3 num">{fmt(v.elapsed)}</div>
        </div>
      </div>

      {v.mode === 'endless' && <EndlessBar v={v} />}

      <div className="coach" aria-live="polite">
        <div className="face">◉</div>
        <div className="text">{v.phase === 'loading' ? v.status : v.phase === 'error' ? v.error : (v.coach || v.status)}</div>
      </div>

      <div className="master mobile-only">
        <div ref={aRef} className="spinner"><Vinyl size={46} label={dark ? 'var(--surface2)' : 'var(--bone)'} /></div>
        <div className="grow">
          <div className="mono" style={{ fontSize: 10 }}>MASTER · A</div>
          <div className="small" style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: dark ? 'var(--line)' : undefined }}>{dark ? 'Use your ears' : v.a?.title ?? '...'}</div>
        </div>
        {lights && <Lights n={v.beatLight} />}
      </div>

      <div className="deck-mid">
        <div className="deck-side">
          <div className="card" style={{ padding: 18 }}>
            <Eyebrow c="var(--bone)">{dark ? 'LIGHTS OUT' : 'MASTER / IN THE ROOM'}</Eyebrow>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '16px 0' }}><div ref={a2Ref} className="spinner"><Vinyl size={170} label={dark ? 'var(--surface2)' : 'var(--bone)'}><span className="mono" style={{ fontSize: 10, color: 'var(--bg)' }}>A</span></Vinyl></div></div>
            <div style={{ fontWeight: 700, color: dark ? 'var(--line)' : undefined }}>{dark ? 'Use your ears' : v.a?.title}</div>
            <div className="small muted">{dark ? '\u00a0' : `${v.a?.artist} · ${v.a?.genre}`}</div>
            {lights && <div style={{ marginTop: 14 }}><Lights n={v.beatLight} big /></div>}
          </div>
          <div className="card">
            <Eyebrow>KEYS</Eyebrow>
            <div className="col" style={{ gap: 9, marginTop: 10 }}>
              {[['SPACE', 'Drop or re-cue B'], ['↑ ↓', 'Pitch fader (shift: bigger)'], ['← →', 'Drag or push B'], ['ENTER', 'Lock it in'], ['[ ]', 'Cue ↔ master'], ['S', 'Split ears'], ['ESC', 'Leave']].map(([k, t]) =>
                <div className="row" key={k}><span className="kbd">{k}</span><span className="small muted">{t}</span></div>)}
            </div>
          </div>
        </div>

        <Platter bRef={bRef} label={dark ? 'var(--surface2)' : v.b ? 'var(--label)' : 'var(--line)'} grabbing={v.grabbing} touch={v.touchLabel} bOn={v.bOn} phase={v.phase} />
        <Fader pitch={v.pitch} locked={!game.canPitch()} />
      </div>

      {strength > 0 && !holding && (
        <div className="meter" style={{ opacity: 0.4 + strength * 0.6 }} aria-hidden>
          <div className="mid" />
          <div className="mono" style={{ position: 'absolute', left: 12, top: 10, fontSize: 10, color: 'var(--vu)' }}>EARLY</div>
          <div className="mono" style={{ position: 'absolute', right: 12, top: 10, fontSize: 10, color: 'var(--label)' }}>LATE</div>
          {v.drift !== null && <div className="dot" style={{ left: `${50 - Math.max(-45, Math.min(45, v.drift / 2))}%`, background: Math.abs(v.drift) <= Scoring.toleranceMs ? 'var(--lock)' : 'var(--label)' }} />}
        </div>
      )}

      {holding && (
        <div className="col" style={{ gap: 8 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <Eyebrow c="var(--lock)">HOLDING · {v.holdLeft} BEATS LEFT</Eyebrow>
            <Eyebrow>{l?.ride ? 'RIDE THE FADER' : l?.knockAt ? 'NUDGE IF IT SLIPS' : 'HANDS OFF'}</Eyebrow>
          </div>
          <div className="holdbar">{holdCells.map(i => <i key={i} style={i < beats.length ? { background: BEAT_COLOURS[beats[i]] } : undefined} />)}</div>
        </div>
      )}

      {v.phase !== 'error' && v.phase !== 'loading' && <CueRow mix={v.cueMix} split={v.splitCue} />}

      {v.phase === 'error' ? <div className="deck-bottom"><div className="grow"><Key size="lg" tone="lime" onClick={() => onNext('again')}>TRY AGAIN</Key></div></div> :
      <div className="deck-bottom">
        <div style={{ width: '38%', maxWidth: 240 }}>
          <Key size="lg" disabled={!((v.phase === 'ready' && !v.bLoading) || (v.phase === 'mix' && v.bOn))} onClick={() => game.dropOrRecue()}>
            {v.phase === 'mix' && v.bOn ? 'RE-CUE' : 'DROP'}
          </Key>
        </div>
        <div className="grow">
          <Key size="lg" tone="lime" disabled={!(v.phase === 'mix' && v.bOn)} onClick={() => game.lockIn()}>{holding ? 'LOCKED' : 'LOCK IT IN'}</Key>
        </div>
      </div>}
    </div>
  )
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

function Lights({ n, big }: { n: number; big?: boolean }) {
  return <div className="lights" aria-label={n >= 0 ? `Beat ${n + 1}` : undefined}>{[0, 1, 2, 3].map(i => <i key={i} className={(i === 0 ? 'one ' : '') + (i === n ? 'on' : '')} style={big ? { width: 18, height: 18 } : undefined} />)}</div>
}

function Platter({ bRef, label, grabbing, touch, bOn, phase }: { bRef: React.RefObject<HTMLDivElement>; label: string; grabbing: boolean; touch: string; bOn: boolean; phase: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ ang: number; t: number } | null>(null)
  const size = useRef(300)
  const sizeState = useSize(wrap)
  size.current = Math.max(160, Math.min(sizeState.w, sizeState.h) - 60)

  const ang = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect()
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2)
    return { a: Math.atan2(y, x), d: Math.hypot(x, y) }
  }
  const down = (e: React.PointerEvent) => {
    const { a, d } = ang(e)
    const R = size.current / 2
    if (d > R + 24) return
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drag.current = { ang: a, t: performance.now() / 1000 }
    game.platterBegan(d > R * 0.8 ? 'edge' : 'grab')
  }
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return
    const { a } = ang(e)
    let da = a - drag.current.ang
    if (da > Math.PI) da -= 2 * Math.PI
    if (da < -Math.PI) da += 2 * Math.PI
    const t = performance.now() / 1000
    game.platterMoved(da, t - drag.current.t)
    drag.current = { ang: a, t }
  }
  const up = () => { if (!drag.current) return; drag.current = null; game.platterEnded() }

  const s = size.current
  return (
    <div className="platter-wrap" ref={wrap} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="mono" style={{ position: 'absolute', top: 16, left: 18, color: 'var(--lock)' }}>B / YOURS</div>
      {touch && <div className="mono" style={{ position: 'absolute', top: 16, right: 18, color: 'var(--bone)' }}>{touch}</div>}
      <div className={'platter' + (grabbing ? ' grabbing' : '')} style={{ width: s, height: s, boxShadow: '0 0 0 10px #1A1A1D, 0 0 0 11px var(--line)' }}>
        <div className="edge" />
        <div ref={bRef} className="spinner"><Vinyl size={s} label={label}><span style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: s * 0.08 }}>B</span></Vinyl></div>
      </div>
      <div className="mono" style={{ position: 'absolute', bottom: 14, color: 'var(--muted)', fontSize: 10, textAlign: 'center', padding: '0 12px' }}>
        {phase === 'ready' ? 'HOLD THE RECORD, LET GO ON THE ONE' : bOn ? 'DRAG THE RECORD TO GRAB · BRUSH THE EDGE TO NUDGE' : ''}
      </div>
    </div>
  )
}

function Fader({ pitch, locked }: { pitch: number; locked: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (e.clientY - r.top - 40) / (r.height - 80)))
    game.setPitch(-0.08 + f * 0.16)
  }
  const frac = (pitch + 0.08) / 0.16
  return (
    <div className={'fader' + (locked ? ' locked' : '')} ref={ref} aria-label={`Pitch ${(pitch * 100).toFixed(1)} percent`}
      onPointerDown={e => { if (locked) return; dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); set(e) }}
      onPointerMove={e => { if (dragging.current) set(e) }}
      onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}>
      <div className="end mono" style={{ top: 14, fontSize: 11 }}>−8</div>
      <div className="end mono" style={{ bottom: 14, fontSize: 11 }}>+8</div>
      <div className="rail-line" />
      {Array.from({ length: 9 }, (_, i) => <div key={i} className={'notch' + (i === 4 ? ' zero' : '')} style={{ top: `calc(40px + (100% - 80px) * ${i / 8})` }} />)}
      <div className="cap" style={{ top: `calc(40px + (100% - 80px) * ${frac})` }} />
      <div className="mono num" style={{ position: 'absolute', left: 0, right: 0, top: `calc(40px + (100% - 80px) * ${frac} + 26px)`, textAlign: 'center', fontSize: 10, color: 'var(--muted)' }}>{pitch > 0 ? '+' : ''}{(pitch * 100).toFixed(1)}</div>
    </div>
  )
}

function useSize(ref: React.RefObject<HTMLElement>) {
  const [s, setS] = useState({ w: 320, h: 320 })
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setS({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref])
  return s
}

/** Headphone mix: slide towards CUE to hear B, towards MASTER to hear A. Split ears puts them one per ear. */
function CueRow({ mix, split }: { mix: number; split: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef(false)
  const set = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); game.setCueMix((e.clientX - r.left - 14) / (r.width - 28)) }
  return (
    <div className="cue-row">
      <span className="mono" style={{ color: 'var(--label)' }}>CUE</span>
      <div className="cue-track" ref={ref} role="slider" aria-label="Headphone mix from cue to master" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(mix * 100)} tabIndex={0}
        onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); e.preventDefault(); game.setCueMix(mix + (e.key === 'ArrowRight' ? 0.05 : -0.05)) } }}
        onPointerDown={e => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); set(e) }}
        onPointerMove={e => { if (drag.current) set(e) }} onPointerUp={() => { drag.current = false }} onPointerCancel={() => { drag.current = false }}>
        <div className="cue-line" />
        <div className="cue-mid" />
        <div className="cue-thumb" style={{ left: `calc(14px + (100% - 28px) * ${mix})` }} />
      </div>
      <span className="mono">MASTER</span>
      <button className={'cue-split' + (split ? ' on' : '')} aria-pressed={split} onClick={() => game.toggleSplit()}>Split ears</button>
    </div>
  )
}

/** Endless: lives, hazards, heat and the record running out (DeckView.swift runOutBar). */
function EndlessBar({ v }: { v: View }) {
  const frac = Math.max(0, Math.min(1, v.runOutLeft / Math.max(1, v.runOutTotal)))
  const urgent = v.runOutLeft <= 15 && (v.phase === 'ready' || v.phase === 'mix')
  const m = Math.floor(v.runOutLeft / 60), sec = Math.floor(v.runOutLeft % 60)
  return (
    <div className="endless-bar">
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="hearts" aria-label={`${v.lives} lives`}>{Array.from({ length: Endless.lives }, (_, i) => <i key={i} className={i < v.lives ? 'on' : ''}>♥</i>)}</span>
        {v.hazards.map(h => <span key={h} className="hazard-chip"><b>{HAZARDS[h].icon}</b>{HAZARDS[h].title}</span>)}
        <span className="grow" />
        {v.heat > 0 && <span className="mono" style={{ color: 'var(--lock)' }}>HEAT {v.heat} · x{fmt1(Endless.multiplier(v.hazards))}</span>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <span className="mono" style={{ color: urgent ? 'var(--red)' : 'var(--muted)' }}>RECORD RUNS OUT</span>
        <span className="mono num" style={{ color: urgent ? 'var(--red)' : 'var(--bone)' }}>{m}:{String(sec).padStart(2, '0')}</span>
        <span className="grow" />
        <span className="mono num" style={{ color: v.multiplier > 1 ? 'var(--label)' : 'var(--muted)' }}>x{v.multiplier}</span>
        <span className="mono num">{fmtInt(v.score)} PTS</span>
      </div>
      <div className="runout"><i style={{ width: `${frac * 100}%`, background: urgent ? 'var(--red)' : 'var(--bone)' }} /></div>
    </div>
  )
}

/** Every couple of clean mixes the crowd wants more: take a hazard for a bigger multiplier, or play it safe. */
function Draft({ v }: { v: View }) {
  const card = (c: DraftCard) => {
    const safe = c.kind === 'slipmat'
    const h = c.kind === 'hazard' ? HAZARDS[c.hazard] : null
    return (
      <button key={safe ? 'slip' : (c as any).hazard} className={'draft-card' + (safe ? ' safe' : '')} onClick={() => game.pickDraft(c)}>
        <span className="draft-icon">{h ? h.icon : '◉'}</span>
        <span className="grow" style={{ textAlign: 'left' }}>
          <span className="row" style={{ justifyContent: 'space-between' }}><span className="h3" style={{ fontSize: 22 }}>{h ? h.title.toUpperCase() : 'FRESH SLIPMAT'}</span><span className="mono" style={{ color: safe ? 'var(--muted)' : 'var(--lock)' }}>{h ? `+${fmt1(h.bonus)}x` : 'SAFE'}</span></span>
          <span className="small muted" style={{ display: 'block', marginTop: 3 }}>{h ? h.blurb : 'Take a breather. Win back a life and clear your newest hazard.'}</span>
        </span>
      </button>
    )
  }
  return (
    <div className="draft fade-in" role="dialog" aria-label="The crowd wants more">
      <div className="col" style={{ maxWidth: 520, margin: '0 auto', gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><Eyebrow>ENDLESS · MIX {v.mixes} CLEARED</Eyebrow><span className="mono num">{fmtInt(v.score)} PTS</span></div>
        <h1 className="h1" style={{ fontSize: 46 }}>THE CROWD WANTS MORE</h1>
        <div className="muted">Take a hazard for a bigger multiplier, or play it safe.</div>
        <div className="row" style={{ gap: 10 }}>
          <span className="mono muted">HEAT {v.heat}</span>
          <div className="heat"><i style={{ width: `${Math.min(1, v.heat / 6) * 100}%` }} /></div>
          <span className="mono" style={{ color: 'var(--lock)' }}>x{fmt1(Endless.multiplier(v.hazards))}</span>
        </div>
        {v.draft!.map(card)}
        <span className="hearts big">{Array.from({ length: Endless.lives }, (_, i) => <i key={i} className={i < v.lives ? 'on' : ''}>♥</i>)}</span>
      </div>
    </div>
  )
}
