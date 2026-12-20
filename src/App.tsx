import { useCallback, useEffect, useState } from 'react'
import { loadCrate, store, useSave } from './game/store'
import { game } from './game/mix'
import { drill } from './game/drill'
import { engine } from './game/engine'
import { findLesson, todaysEars, type Lesson } from './game/lessons'
import { Icon, Logo, Toaster, Toggle, Key, toast } from './ui/bits'
import { Home, type Go } from './screens/Home'
import { You, ResidentSheet } from './screens/Social'
import { Friends } from './screens/Friends'
import { BoardPage } from './ui/DailyBoard'
import { HandleSheet } from './ui/HandleSheet'
import { Deck } from './screens/Deck'
import { DrillScreen } from './screens/DrillScreen'
import { Onboarding } from './screens/Onboarding'
import { TopBar } from './ui/TopBar'
import { startCloud, arrivedFromEmail, useCloud, clearNotice, captureInvite, pendingInvite } from './game/cloud'
import { RecoverySheet } from './ui/Account'

type Tab = 'play' | 'board' | 'friends' | 'you'
type Screen = { kind: 'tab' } | { kind: 'deck'; again: () => void } | { kind: 'drill'; lesson: Lesson } | { kind: 'sound' }

const TABS: [Tab, string, (c: string) => JSX.Element][] = [['play', 'PLAY', Icon.play], ['board', 'BOARD', Icon.league], ['friends', 'FRIENDS', Icon.club], ['you', 'YOU', Icon.you]]
const GLOW: Record<Tab, string> = { play: 'var(--lock)', board: 'var(--vu)', friends: 'var(--label)', you: 'var(--platter)' }

export function App() {
  const s = useSave()
  const [ready, setReady] = useState(false)
  const [tab, setTab] = useState<Tab>(() => { const h = location.hash.slice(1) as Tab; return (['play', 'board', 'friends', 'you'] as Tab[]).includes(h) ? h : arrivedFromEmail ? 'you' : 'play' })
  const cloud = useCloud()
  useEffect(() => { if (cloud.notice) { toast(cloud.notice); clearNotice() } }, [cloud.notice])
  const [screen, setScreen] = useState<Screen>({ kind: 'tab' })
  const [resident, setResident] = useState(false)
  const [handleLater, setHandleLater] = useState(false)

  useEffect(() => {
    const invited = captureInvite()
    startCloud()
    if (invited) setTimeout(() => { if (pendingInvite()) { toast('Log in or sign up to add your friend.'); setTab('you') } }, 2500)
  }, [])
  useEffect(() => { loadCrate().then(() => setReady(true)).catch(() => setReady(true)) }, [])
  useEffect(() => { if (screen.kind === 'tab' && !/access_token|error_description/.test(location.hash)) history.replaceState(null, '', location.pathname + (/error/.test(location.search) ? '' : location.search) + '#' + tab) }, [tab, screen, cloud.status])

  const toTab = useCallback((t: Tab) => { setTab(t); setScreen({ kind: 'tab' }); window.scrollTo(0, 0) }, [])

  const startMix = useCallback(async (mode: 'daily' | 'practice' | 'endless', seed?: number) => {
    await engine.start()
    // Practice goes again on the same pair, like the iPhone's SAME AGAIN
    const again = () => startMix(mode, mode === 'practice' ? game.v.result?.run.seed : undefined)
    setScreen({ kind: 'deck', again })
    game.start(mode, { seed })
  }, [])

  const startLesson = useCallback(async (l: Lesson) => {
    if (!store.canStart(l.id)) { setResident(true); return }
    await engine.start()
    store.countStart(l.id)
    if (l.drill) { setScreen({ kind: 'drill', lesson: l }); drill.start(l) }
    else { setScreen({ kind: 'deck', again: () => startLesson(l) }); game.start('lesson', { lesson: l }) }
  }, [])

  // a challenge link opens the same pair in Practice
  useEffect(() => {
    if (!ready || !s.onboarded) return
    const seed = Number(new URLSearchParams(location.search).get('seed'))
    if (seed > 0) { history.replaceState(null, '', location.pathname + '#play'); toast('Your friend\'s pair. Beat their time.'); startMix('practice', seed) }
  }, [ready, s.onboarded, startMix])

  const go: Go = (where) => {
    if (where === 'daily' || where === 'practice' || where === 'endless') startMix(where)
    else if (where === 'resident') setResident(true)
    else toTab(where)
  }

  const afterRun = (what: 'again' | 'learn' | 'home') => {
    const cur = screen
    if (what === 'again' && cur.kind === 'deck') { cur.again(); return }
    if (what === 'again' && cur.kind === 'drill') { startLesson(cur.lesson); return }
    game.leave(); drill.leave()
    toTab('play')
  }

  if (!ready) return <div className="ob" style={{ justifyContent: 'center', alignItems: 'center' }}><Logo stacked /></div>
  // arriving from a reset-password email: set the new password before anything else, tutorial included
  if (cloud.recovering) return <><div className="app" /><RecoverySheet /><Toaster /></>
  if (!s.onboarded) return <><Onboarding done={() => toTab('play')} /><Toaster /></>
  if (screen.kind === 'sound') return <><Onboarding only="sound" done={() => toTab('you')} /><Toaster /></>
  if (screen.kind === 'deck') return <><Deck onExit={() => { game.leave(); toTab(tab) }} onNext={afterRun} /><Toaster /></>
  if (screen.kind === 'drill') return <><DrillScreen onExit={() => toTab('play')} onNext={afterRun} /><Toaster /></>

  return (
    <div className="shell" style={{ ['--glow' as any]: GLOW[tab] }}>
      <div className="glow" />
      <nav className="rail" aria-label="Main">
        <div style={{ height: 52, marginBottom: 26 }}><Logo stacked size={0.55} /></div>
        {TABS.map(([t, label, ic]) => <button key={t} className={'item' + (tab === t ? ' on' : '')} onClick={() => toTab(t)} aria-current={tab === t ? 'page' : undefined}>{ic(tab === t ? '#D9FF4A' : '#A9A6B0')}{label}</button>)}
        <div style={{ flex: 1 }} />
        <div className="card tight row" style={{ borderRadius: 14 }}>
          <div className="grow"><div className="small" style={{ fontWeight: 700 }}>Haptics</div><div style={{ fontSize: 11 }} className="muted">Taps and locks</div></div>
          <Toggle on={s.haptics} onChange={v => store.set({ haptics: v })} label="Haptics" />
        </div>
        <div className="card tight" style={{ borderRadius: 14, marginTop: 10 }}>
          <div className="small" style={{ fontWeight: 700 }}>Feel every beat</div>
          <div style={{ fontSize: 11, lineHeight: 1.4 }} className="muted">The iPhone app ticks under your finger as the record turns.</div>
          <div style={{ marginTop: 10 }}><Key size="sm" disabled>APP COMING SOON</Key></div>
        </div>
      </nav>
      <main className="main">
        <TopBar go={w => w === 'daily' ? startMix('daily') : toTab(w)} />
        <RecoverySheet />
        {tab === 'play' && <Home go={go} />}
        {tab === 'board' && <BoardPage onPlay={() => startMix('daily')} onSignIn={() => toTab('you')} onFriends={() => toTab('friends')} />}
        {tab === 'friends' && <Friends onSignIn={() => toTab('you')} onBoard={() => toTab('board')} />}
        {tab === 'you' && <You onResident={() => setResident(true)} onSoundCheck={() => setScreen({ kind: 'sound' })} />}
      </main>
      <nav className="tabs" aria-label="Main">
        {TABS.map(([t, label, ic]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => toTab(t)}>{ic(tab === t ? '#D9FF4A' : '#A9A6B0')}<span className="mono" style={{ fontSize: 10 }}>{label}</span></button>)}
      </nav>
      {resident && <ResidentSheet onClose={() => setResident(false)} />}
      {cloud.status === 'in' && cloud.social && !cloud.social.handle && !handleLater && <HandleSheet first onClose={() => setHandleLater(true)} />}
      <Toaster />
    </div>
  )
}
