import { useEffect, useState } from 'react'
import { useCloud } from '../game/cloud'
import { DailyBoard } from '../ui/DailyBoard'
import { Days, DailyWreck, makeDrop } from '../game/core'
import { engine } from '../game/engine'
import { LESSONS, CHAPTERS, chapterOf, todaysEars, EARS_NAMES, lessonNo } from '../game/lessons'
import { store, useSave, playTracks, FREE_LESSONS_A_DAY } from '../game/store'
import { Avatar, Eyebrow, Icon, Key, Vinyl } from '../ui/bits'
import { nextUp } from './Learn'
import { share, appUrl } from './Result'
import { Scoring } from '../game/core'

export type Go = (where: 'daily' | 'practice' | 'endless' | 'ears' | 'learn' | 'you' | 'club' | 'league' | 'resident', lessonId?: number) => void


export const SAMPLE_FRIENDS = [
  { name: 'Priya', colour: '#B8BAC0', val: '5.2s', sub: 'try 1 · 12 day friend streak', res: true },
  { name: 'Sam', colour: '#FFC93D', val: '7.1s', sub: 'try 3', res: false },
  { name: 'Jules', colour: '#FF5B1F', val: 'WRECKED', sub: '3 tries', res: false },
  { name: 'Theo', colour: '#6E6A78', val: '—', sub: 'not played yet', res: false },
]

export function Home({ go }: { go: Go }) {
  const s = useSave()
  const daily = DailyWreck.state(s.runs)
  const next = nextUp(s)
  const dailyDone = daily.kind !== 'open'
  const left = store.lessonsLeft()
  const ears = todaysEars(s.skills)
  const earsDone = s.earsDay === Days.key()
  const weakest = ears.kind === 'faster' ? 0 : ears.kind === 'timing' ? 1 : 2
  const cloud = useCloud()
  const [board, setBoard] = useState(false)
  const [later, setLater] = useState(() => { try { return sessionStorage.getItem('tw.later') === '1' } catch { return false } })

  // start downloading today's pair as soon as Play opens, so the Wreck starts fast
  useEffect(() => {
    if (daily.kind !== 'open') return
    const t = playTracks(); const d = makeDrop(Days.seed(), t)
    // after a pause, so it never fights a record you've just asked for
    const timer = setTimeout(() => { if (d && !engine.busy) { engine.prefetch(t[d.a]); engine.prefetch(t[d.b]) } }, 4000)
    return () => clearTimeout(timer)
  }, [daily.kind])

  const dailyKey = daily.kind === 'open' ? (
    <button className="modekey lime" style={{ height: 112, flex: 1 }} onClick={() => go('daily')} aria-label="Play the Daily Wreck">
      <div className="body">
        <div className="mono" style={{ fontSize: 10 }}>#{Days.dropNo()} · {daily.left} {daily.left === 1 ? 'TRY' : 'TRIES'}</div>
        <div className="t" style={{ fontSize: 27, lineHeight: 0.92 }}>DAILY<br />WRECK</div>
        <div className="row" style={{ gap: 4, marginTop: 2 }}>{[0, 1, 2].map(i => <span key={i} style={{ width: 26, height: 7, borderRadius: 4, background: 'var(--bg)', opacity: i < 3 - daily.left ? 0.9 : 0.25 }} />)}</div>
      </div>
      <div className="slab" style={{ width: 100, background: '#C5EB2E' }}>
        <Vinyl size={84} label="var(--bone)" spin><span style={{ fontSize: 6, fontWeight: 900 }}>{Days.month()}</span><span style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: 14 }}>{new Date().getDate()}</span></Vinyl>
      </div>
    </button>
  ) : (
    <button className="modekey" style={{ height: 112, flex: 1 }} aria-label="Share today's result"
      onClick={() => {
        const r = daily.run
        const grid = Scoring.beatText(r.beats)
        share(`Trainwreck #${Days.dropNo()} · ${daily.kind === 'won' ? `rode it in ${r.time.toFixed(1)}s · try ${daily.on} of 3` : 'WRECKED · 3 tries'}\n${grid}${daily.kind === 'won' ? '' : ' 💥'}\nCan you beat it? ${appUrl()}`)
      }}>
      <div className="body">
        <div className="mono" style={{ fontSize: 10, color: daily.kind === 'won' ? 'var(--lock)' : 'var(--red)' }}>{daily.kind === 'won' ? 'RODE IT' : 'WRECKED'}</div>
        <div className="t" style={{ fontSize: 27, lineHeight: 0.92 }}>DAILY<br />WRECK</div>
        <div className="s">{daily.kind === 'won' ? `${daily.run.time.toFixed(1)}s · try ${daily.on} of 3 · tap to share` : 'Three tries gone · tap to share'}</div>
      </div>
      <div className="slab" style={{ width: 100, background: 'var(--surface3)' }}>
        <Vinyl size={84} label={daily.kind === 'won' ? 'var(--lock)' : 'var(--red)'}><span style={{ color: 'var(--bg)' }}>{daily.kind === 'won' ? Icon.tick : Icon.cross}</span></Vinyl>
      </div>
    </button>
  )

  const lessonKey = next && (
    <button className={'modekey' + (dailyDone ? ' lime' : '')} style={{ height: 82 }} onClick={() => go('learn', next.id)}>
      <div className="body">
        <div className="mono" style={{ fontSize: 10 }}>{CHAPTERS[chapterOf(next.id)].toUpperCase()} · LESSON {lessonNo(next)}</div>
        <div className="t" style={{ fontSize: 19 }}>{next.title}</div>
        <div className="s">{left > 0 || s.passed.includes(next.id) ? next.blurb : `${FREE_LESSONS_A_DAY} new a day. Back tomorrow, or replay one.`}</div>
      </div>
      <div className="slab" style={{ width: 92, background: 'var(--vu)' }}>
        <div className="big">{s.passed.length}<span style={{ fontSize: 16 }}>/{LESSONS.length}</span></div><div className="lbl">PASSED</div>
      </div>
    </button>
  )

  const tray = (
    <div className="tray">
      <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
        <button className="modekey" style={{ width: 86, height: 112, flex: 'none', alignItems: 'flex-end', justifyContent: 'center', gap: 6, paddingBottom: 32 }} onClick={() => setBoard(true)} aria-label="Today's Daily Wreck board">
          {[18, 34, 24].map((h, i) => <span key={i} style={{ width: 10, height: h, borderRadius: 2, background: 'var(--lock)' }} />)}
        </button>
        {dailyKey}
      </div>
      {lessonKey}
    </div>
  )

  const modes = (
    <div className="row" style={{ gap: 12, alignItems: 'stretch' }}>
      <div className="grow">
        <button className="modekey" onClick={() => go('endless')}>
          <div className="body"><div className="t">ENDLESS</div><div className="s">Three lives</div></div>
          <div className="slab" style={{ background: 'var(--label)' }}><div className="big">{s.bestEndless}</div><div className="lbl">BEST</div></div>
        </button>
      </div>
      <div className="grow">
        <button className="modekey" onClick={() => go('practice')}>
          <div className="body"><div className="t">PRACTICE</div><div className="s">Any genre</div></div>
          <div className="slab" style={{ background: 'var(--platter)' }}><div className="big">{playTracks().length}</div><div className="lbl">TRACKS</div></div>
        </button>
      </div>
    </div>
  )

  const versus = (
    <div className="modekey dashed" style={{ alignItems: 'center', padding: '0 16px', gap: 12 }}>
      <div className="t" style={{ fontSize: 19, opacity: 0.55, fontFamily: 'var(--ws)', fontWeight: 900 }}>WRECK A FRIEND</div>
      <div className="grow small muted">Head to head</div>
      <span className="chip mono" style={{ fontSize: 10, background: 'var(--surface3)' }}>SOON</span>
    </div>
  )

  const earsCard = (
    <div className="card">
      <Eyebrow c="var(--lock)">TODAY'S EARS</Eyebrow>
      <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6 }}>{earsDone ? 'Done for today. Back tomorrow.' : `Your weakest right now: ${EARS_NAMES[weakest].toLowerCase()}.`}</div>
      <div className="small muted" style={{ marginTop: 2 }}>One short drill. Doesn't count towards your lessons.</div>
      <div style={{ marginTop: 12 }}>{earsDone ? <Key size="sm" disabled>DONE</Key> : <Key size="sm" onClick={() => go('ears')}>TRAIN IT</Key>}</div>
    </div>
  )

  const statsCard = (
    <div className="card">
      <Eyebrow>YOUR EARS</Eyebrow>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        {[[s.skills.tempo ? s.skills.tempo.toFixed(1) + '%' : '—', 'Tempo gap'], [s.skills.timing ? Math.round(s.skills.timing) + 'ms' : '—', 'Early or late'], [s.skills.tap ? Math.round(s.skills.tap) + 'ms' : '—', 'Tap']].map(([val, lab]) =>
          <div key={lab} className="grow" style={{ borderRadius: 12, background: 'var(--surface2)', padding: 10 }}><div className="h3 num">{val}</div><div style={{ fontSize: 10 }} className="muted">{lab}</div></div>)}
      </div>
    </div>
  )

  const friendsCard = (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <Eyebrow>FRIENDS · WRECK #{Days.dropNo()}</Eyebrow>
        <span className="chip mono" style={{ fontSize: 9, height: 22 }}>PREVIEW</span>
      </div>
      {SAMPLE_FRIENDS.map((f, i) => (
        <div key={f.name} className="row" style={{ padding: '8px 4px' }}>
          <div className="mono muted" style={{ width: 12 }}>{f.val[0].match(/\d/) ? i + 1 : '–'}</div>
          <Avatar name={f.name} colour={f.colour} size={28} />
          <div className="grow"><div className="row" style={{ gap: 6 }}><span style={{ fontWeight: 700, fontSize: 14 }}>{f.name}</span>{f.res && <span className="tag-res">RES</span>}</div><div style={{ fontSize: 11 }} className="muted">{f.sub}</div></div>
          <div className="h3" style={{ fontSize: 16, color: /\d/.test(f.val[0]) ? 'var(--lock)' : f.val === 'WRECKED' ? 'var(--red)' : 'var(--muted)' }}>{f.val}</div>
        </div>
      ))}
      <div className="preview-note" style={{ margin: '8px 0 10px' }}>Sample friends for now. Adding real friends is coming next.</div>
      <Key size="sm" onClick={() => share(`Learn to beatmatch by ear with me on Trainwreck. Today's pair is waiting: ${appUrl()}`)}>CHALLENGE A FRIEND</Key>
    </div>
  )

  return (
    <div className="fade-in">
      {cloud.status === 'out' && !later && (
        <div className="card row" style={{ gap: 12, marginBottom: 14 }}>
          <div className="grow"><div style={{ fontWeight: 800 }}>Make an account</div><div className="small muted">Keep your streak and XP, play on any device and race real people in the League.</div></div>
          <div className="col" style={{ gap: 2, width: 128 }}>
            <Key size="sm" tone="bone" onClick={() => go('you')}>SIGN UP</Key>
            <button className="text-btn" style={{ height: 30, fontSize: 12 }} onClick={() => { setLater(true); try { sessionStorage.setItem('tw.later', '1') } catch { /* private */ } }}>LATER</button>
          </div>
        </div>
      )}
      <div className="row" style={{ gap: 36, alignItems: 'flex-start', marginTop: 4 }}>
        <div className="col grow" style={{ maxWidth: 620, gap: 14 }}>
          <div className="desk-only"><div className="mono muted" style={{ fontSize: 12 }}>{Days.long()}</div><h1 className="h1" style={{ fontSize: 44, margin: '4px 0 6px' }}>TODAY'S WRECK</h1></div>
          {tray}
          {modes}
          {versus}
          <div className="mobile-only col">{earsCard}{friendsCard}</div>
          <div className="small muted" style={{ textAlign: 'center', marginTop: 4 }}>Wired headphones feel much tighter than Bluetooth.</div>
        </div>
        <div className="desk-only col" style={{ flex: 1, maxWidth: 420, paddingTop: 60, gap: 14 }}>{friendsCard}{earsCard}{statsCard}</div>
      </div>
      {board && <DailyBoard onClose={() => setBoard(false)} onPlay={() => { setBoard(false); go('daily') }} onSignIn={() => { setBoard(false); go('you') }} />}
    </div>
  )
}
