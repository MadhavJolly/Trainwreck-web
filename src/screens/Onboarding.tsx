import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useCloud } from '../game/cloud'
import { AccountCard } from '../ui/Account'
import { engine } from '../game/engine'
import { haptics } from '../game/haptics'
import { store, useSave, loadCrate } from '../game/store'
import { game } from '../game/mix'
import { FIRST_DROP } from '../game/lessons'
import { Eyebrow, Key, Logo, Sheet, Toggle } from '../ui/bits'
import { Deck } from './Deck'
import { NameForm } from './Social'
import { share, appUrl } from './Result'

const STEPS = 6

export function Onboarding({ done, only }: { done: () => void; only?: 'sound' }) {
  const s = useSave()
  const [step, setStep] = useState(only === 'sound' ? 1 : 0)
  const [level, setLevel] = useState<0 | 1 | 2>(s.level)
  const [name, setName] = useState(s.name)
  const [colour, setColour] = useState(s.colour)
  const [remind, setRemind] = useState(true)
  const [friends, setFriends] = useState(true)
  const cloud = useCloud()
  const [door, setDoor] = useState<'login' | 'signup' | null>(null)

  const progress = <div className="steps" aria-hidden>{Array.from({ length: STEPS }, (_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</div>

  if (step === 0) return (
    <div className="ob fade-in">
      <div style={{ flex: 1 }} />
      <Logo stacked />
      <h1 className="h1" style={{ fontSize: 46 }}>TWO RECORDS.<br />ONE KICK.</h1>
      <div className="muted" style={{ fontSize: 17 }}>One record pair a day. Beatmatch it by ear, then see how your mates did.</div>
      <div style={{ flex: 1 }} />
      <Key tone="lime" size="lg" onClick={async () => { await engine.start(); setStep(1) }}>PLAY TODAY'S WRECK</Key>
      {cloud.status !== 'off' && <>
        <Key size="lg" onClick={() => setDoor('login')}>I HAVE AN ACCOUNT</Key>
        <button className="text-btn" onClick={() => setDoor('signup')}>NEW HERE? SIGN UP FIRST</button>
      </>}
      <div className="small muted" style={{ textAlign: 'center' }}>Headphones on. Wired feels tightest.</div>
      {door && <Door mode={door} close={() => setDoor(null)} onSignedUp={async () => { setDoor(null); await engine.start(); setStep(1) }} />}
    </div>
  )

  if (step === 1) return (
    <div className="ob fade-in">
      {!only && progress}
      <SoundCheck onDone={() => only ? done() : setStep(2)} />
    </div>
  )

  if (step === 2) return (
    <div className="ob fade-in">
      {progress}
      <Eyebrow c="var(--lock)">STEP 2 · WHERE YOU'RE AT</Eyebrow>
      <h1 className="h1">EVER BEAT&shy;MATCHED?</h1>
      <div className="muted">We'll start you in the right chapter. You can always go back.</div>
      {([['Never', 'Start at The beat: find the kick, count the bar'], ['A bit, with sync', 'Start at Tempo ear: hear which record is faster'], ['On real decks', 'Start at Hands: drop, nudge and pitch']] as const).map(([t, d], i) => (
        <button key={t} className={'choice' + (level === i ? ' sel' : '')} onClick={() => { setLevel(i as 0 | 1 | 2); haptics.tick() }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{t}</div><div className="small" style={{ opacity: 0.75 }}>{d}</div>
        </button>
      ))}
      <div style={{ flex: 1 }} />
      <Key tone="lime" size="lg" onClick={async () => { store.set({ level }); await loadCrate(); game.start('lesson', { lesson: FIRST_DROP, first: true }); setStep(3) }}>CONTINUE</Key>
    </div>
  )

  if (step === 3) return <Deck onExit={() => { game.leave(); setStep(2) }} onNext={() => { game.leave(); setStep(4) }} />

  if (step === 4) return <SaveStep progress={progress} next={() => setStep(5)} />

  if (step === 5) {
    const ok = /^[a-z0-9_]{3,16}$/.test(name)
    return (
      <div className="ob fade-in">
        {progress}
        <Eyebrow c="var(--lock)">STEP 4 · YOUR NAME IN THE BOOTH</Eyebrow>
        <NameForm name={name} setName={setName} colour={colour} setColour={setColour} />
        <div style={{ flex: 1 }} />
        {ok ? <Key tone="lime" size="lg" onClick={() => { store.set({ name, colour }); setStep(6) }}>THAT'S ME</Key> : <Key size="lg" disabled>THAT'S ME</Key>}
        <button className="mono muted" style={{ padding: 8 }} onClick={() => setStep(6)}>SKIP FOR NOW</button>
      </div>
    )
  }

  return (
    <div className="ob fade-in">
      {progress}
      <Eyebrow c="var(--lock)">STEP 5 · BRING SOMEONE</Eyebrow>
      <h1 className="h1">MIX WITH A MATE</h1>
      <div className="muted">Send your link and get a mate mixing too. Friends and shared streaks are coming next.</div>
      <div className="card">
        <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Daily Wreck reminder</div><div className="small muted">One nudge in the evening if you haven't played</div></div><Toggle on={remind} onChange={setRemind} label="Daily Wreck reminder" /></div>
        <div className="row" style={{ marginTop: 14 }}><div className="grow"><div style={{ fontWeight: 700 }}>Friends</div><div className="small muted">When a friend challenges or messages you</div></div><Toggle on={friends} onChange={setFriends} label="Friend notifications" /></div>
        <div className="small muted" style={{ marginTop: 10 }}>Reminders are coming soon. Your choice is saved.</div>
      </div>
      <div style={{ flex: 1 }} />
      <Key tone="lime" size="lg" onClick={() => share(`Learn to beatmatch by ear with me on Trainwreck${s.name ? ' (I\'m @' + s.name + ')' : ''}: ${appUrl()}`)}>SEND MY INVITE</Key>
      <Key size="md" onClick={() => { store.set({ onboarded: true }); done() }}>START PLAYING</Key>
    </div>
  )
}

/** Eight taps against a click: the lag between what the mixer plays and what you hear and feel. */
function SoundCheck({ onDone }: { onDone: () => void }) {
  const [taps, setTaps] = useState<number[]>([])
  const [hit, setHit] = useState(false)
  const [phase, setPhase] = useState<'taps' | 'feel'>('taps')
  const clicks = useRef<number[]>([])
  const timer = useRef(0)

  useEffect(() => {
    let stop = false
    engine.start().then(() => engine.sfxReady).then(() => {
      const ctx = engine.ctx!
      const go = () => {
        if (stop) return
        // keep two seconds of clicks scheduled ahead, 120 bpm
        const last = clicks.current[clicks.current.length - 1] ?? ctx.currentTime + 0.3
        let t = last
        while (t < ctx.currentTime + 2) { t += 0.5; clicks.current.push(t); engine.playAt('thunk_0', t, 0.7) }
        timer.current = window.setTimeout(go, 400)
      }
      go()
    })
    return () => { stop = true; clearTimeout(timer.current) }
  }, [])

  const tap = () => {
    const ctx = engine.ctx
    if (!ctx || phase !== 'taps') return
    haptics.tick()
    setHit(true); setTimeout(() => setHit(false), 90)
    const now = ctx.currentTime
    const near = clicks.current.reduce((b, c) => Math.abs(c - now) < Math.abs(b - now) ? c : b, Infinity)
    const ms = (now - near) * 1000 - engine.lagMs
    const next = [...taps, ms]
    setTaps(next)
    if (next.length >= 8) {
      const sorted = [...next].sort((a, b) => a - b)
      const med = (sorted[3] + sorted[4]) / 2
      store.set({ lagMs: Math.max(-80, Math.min(250, med)) })
      clearTimeout(timer.current)
      if (haptics.supported) setPhase('feel'); else { store.set({ feltTap: null }); onDone() }
    }
  }
  const sofar = taps.length ? Math.round([...taps].sort((a, b) => a - b)[Math.floor(taps.length / 2)] + engine.lagMs) : null

  if (phase === 'feel') return (
    <>
      <Eyebrow c="var(--lock)">STEP 1 · SOUND CHECK</Eyebrow>
      <h1 className="h1">DID YOU FEEL A TAP?</h1>
      <div className="muted">Each press should have ticked under your finger. It tells us if haptics work on this device.</div>
      <div style={{ flex: 1 }} />
      <Key tone="lime" size="lg" onClick={() => { store.set({ feltTap: true, haptics: true }); onDone() }}>YES, I FELT IT</Key>
      <Key size="md" onClick={() => { store.set({ feltTap: false }); onDone() }}>NO, NOTHING</Key>
    </>
  )

  return (
    <>
      <Eyebrow c="var(--lock)">STEP 1 · SOUND CHECK</Eyebrow>
      <h1 className="h1">TAP ON THE KICK</h1>
      <div className="muted">Wired is best. Tap the pad on every kick, so we can measure this device's audio lag. Space works too.</div>
      <div style={{ flex: 1 }} />
      <button className={'pad' + (hit ? ' hit' : '')} onPointerDown={e => { e.preventDefault(); tap() }} onKeyDown={e => { if (e.code === 'Space') { e.preventDefault(); tap() } }} autoFocus aria-label="Tap on the kick">
        <div className="h2">TAP</div>
      </button>
      <div className="mono muted num" style={{ textAlign: 'center' }}>{taps.length} OF 8{sofar !== null ? ` · LAG SO FAR ${sofar}MS` : ''}</div>
      <div style={{ flex: 1 }} />
      <button className="mono muted" style={{ padding: 8 }} onClick={() => { store.set({ lagMs: 0 }); clearTimeout(timer.current); onDone() }}>SKIP THE SOUND CHECK</button>
    </>
  )
}

/** Step 4: make an account right after the first lock, or skip and keep playing on this device. */
function SaveStep({ progress, next }: { progress: ReactNode; next: () => void }) {
  const c = useCloud()
  useEffect(() => { if (c.status === 'in') { const t = setTimeout(next, 900); return () => clearTimeout(t) } }, [c.status])
  return (
    <div className="ob fade-in">
      {progress}
      <div className="locked-flash sweep">KEEP IT.</div>
      <div className="muted" style={{ fontSize: 17 }}>Make an account to keep your streak, get on the Daily board and add friends.</div>
      {c.status === 'off'
        ? <div className="preview-note">Everything saves in this browser for now.</div>
        : c.status === 'in' ? <div className="card" style={{ color: 'var(--lock)', fontWeight: 700 }}>You're in. Saved to {c.email}.</div>
        : <AccountCard />}
      <div style={{ flex: 1 }} />
      {c.status === 'in' ? <Key tone="lime" size="lg" onClick={next}>CONTINUE</Key> : <button className="text-btn" onClick={next}>SKIP FOR NOW</button>}
    </div>
  )
}

/** The front door for someone who already has an account, or wants one before playing. */
function Door({ mode, close, onSignedUp }: { mode: 'login' | 'signup'; close: () => void; onSignedUp: () => void }) {
  const c = useCloud()
  const s = useSave()
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (c.status !== 'in' || c.syncing) return
    if (mode === 'signup') { onSignedUp(); return }
    // logged in: their save has come down from the cloud. Skip the tutorial either way, they've played before
    setWaiting(true)
    const t = setTimeout(() => { if (!store.get().onboarded) store.set({ onboarded: true }) }, 600)
    return () => clearTimeout(t)
  }, [c.status, c.syncing])
  return (
    <Sheet onClose={close}>
      <h2 className="h2">{mode === 'login' ? 'WELCOME BACK' : 'SIGN UP'}</h2>
      <div className="small muted" style={{ margin: '6px 0 12px' }}>{mode === 'login' ? 'Log in and your streak, results and friends come with you.' : "Make your account, then we'll warm you up with a quick first mix."}</div>
      {waiting || (c.status === 'in' && mode === 'login') ? <div className="card" style={{ color: 'var(--lock)', fontWeight: 700 }}>{s.name ? `Hey ${s.name}. Loading your progress…` : 'Loading your progress…'}</div>
        : <AccountCard start={mode} fixed />}
      <button className="text-btn" onClick={close}>BACK</button>
    </Sheet>
  )
}
