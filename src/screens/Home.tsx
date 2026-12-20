import { useEffect, useState } from 'react'
import { dailySummary, friendsList, shown, useCloud, type Friend, type Summary } from '../game/cloud'
import { Days, DailyWreck, makeDrop } from '../game/core'
import { engine } from '../game/engine'
import { useSave, playTracks } from '../game/store'
import { Avatar, Eyebrow, Icon, Key, Vinyl } from '../ui/bits'
import { share, appUrl } from './Result'
import { Scoring } from '../game/core'

export type Go = (where: 'daily' | 'practice' | 'endless' | 'board' | 'friends' | 'you' | 'resident') => void



export function Home({ go }: { go: Go }) {
  const s = useSave()
  const daily = DailyWreck.state(s.runs)
  const cloud = useCloud()
  const [sum, setSum] = useState<Summary | null>(null)
  const [friends, setFriends] = useState<Friend[] | null>(null)
  useEffect(() => {
    let live = true
    const load = () => {
      dailySummary(Days.key()).then(x => { if (live) setSum(x) })
      if (cloud.status === 'in') friendsList(Days.key()).then(x => { if (live) setFriends(x) })
    }
    load(); const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [cloud.status, cloud.friendsTick, daily.kind])
  const live = sum && sum.played > 0 ? `${sum.played} played today · ${Math.round(sum.rode / sum.played * 100)}% rode it` : null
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
        {live && <div className="mono" style={{ fontSize: 9, marginTop: 4, opacity: 0.75 }}>{live.toUpperCase()}</div>}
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
        {live && <div className="mono" style={{ fontSize: 9, marginTop: 2 }}>{live.toUpperCase()}</div>}
      </div>
      <div className="slab" style={{ width: 100, background: 'var(--surface3)' }}>
        <Vinyl size={84} label={daily.kind === 'won' ? 'var(--lock)' : 'var(--red)'}><span style={{ color: 'var(--bg)' }}>{daily.kind === 'won' ? Icon.tick : Icon.cross}</span></Vinyl>
      </div>
    </button>
  )

  const tray = (
    <div className="tray">
      <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
        <button className="modekey" style={{ width: 86, height: 112, flex: 'none', alignItems: 'flex-end', justifyContent: 'center', gap: 6, paddingBottom: 32 }} onClick={() => go('board')} aria-label="Today's Daily Wreck board">
          {[18, 34, 24].map((h, i) => <span key={i} style={{ width: 10, height: h, borderRadius: 2, background: 'var(--lock)' }} />)}
        </button>
        {dailyKey}
      </div>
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




  const friendsCard = (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <Eyebrow>FRIENDS · WRECK #{Days.dropNo()}</Eyebrow>
        {friends && friends.some(f => f.status === 'friend') && <button className="mono" style={{ fontSize: 11, color: 'var(--lock)' }} onClick={() => go('friends')}>ALL →</button>}
      </div>
      {cloud.status !== 'in' ? <>
        <div className="small muted" style={{ margin: '4px 0 12px' }}>Log in to add friends and see how they did on today's pair.</div>
        <Key size="sm" onClick={() => go('you')}>LOG IN OR SIGN UP</Key>
      </> : friends && friends.filter(f => f.status === 'friend').length === 0 ? <>
        <div className="small muted" style={{ margin: '4px 0 12px' }}>{friends.some(f => f.status === 'incoming') ? 'Someone wants to be your friend.' : 'No friends yet. Send your invite and play the same pair every day.'}</div>
        <Key size="sm" onClick={() => go('friends')}>{friends.some(f => f.status === 'incoming') ? 'SEE REQUEST' : 'ADD FRIENDS'}</Key>
      </> : (friends ?? []).filter(f => f.status === 'friend').slice(0, 5).map((f, i) => (
        <div key={f.id} className="row" style={{ padding: '8px 4px' }}>
          <div className="mono muted" style={{ width: 12 }}>{f.rode ? i + 1 : '–'}</div>
          <Avatar name={shown(f).replace('@', '')} colour={f.colour || '#B8BAC0'} size={28} />
          <div className="grow"><div style={{ fontWeight: 700, fontSize: 14 }}>{shown(f)}</div><div style={{ fontSize: 11 }} className="muted">{f.rode ? `try ${f.rode_on}` : f.tries >= 3 ? '3 tries' : f.tries ? `${f.tries} of 3 tries` : 'not played yet'}</div></div>
          <div className="h3" style={{ fontSize: 16, color: f.rode ? 'var(--lock)' : f.tries >= 3 ? 'var(--red)' : 'var(--muted)' }}>{f.rode ? `${f.best_time!.toFixed(1)}s` : f.tries >= 3 ? 'WRECKED' : '–'}</div>
        </div>
      ))}
    </div>
  )

  return (
    <div className="fade-in">
      {cloud.status === 'out' && !later && (
        <div className="card row" style={{ gap: 12, marginBottom: 14 }}>
          <div className="grow"><div style={{ fontWeight: 800 }}>Make an account</div><div className="small muted">Keep your streak, get on the Daily board and play with friends.</div></div>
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
          <div className="mobile-only col">{friendsCard}</div>
          <div className="small muted" style={{ textAlign: 'center', marginTop: 4 }}>Wired headphones feel much tighter than Bluetooth.</div>
        </div>
        <div className="desk-only col" style={{ flex: 1, maxWidth: 420, paddingTop: 60, gap: 14 }}>{friendsCard}</div>
      </div>
    </div>
  )
}
