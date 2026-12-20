import { useEffect, useState } from 'react'
import { DailyWreck, Days } from '../game/core'
import { useSave } from '../game/store'
import { dailyBoard, flush, shown, useCloud, type BoardRow } from '../game/cloud'
import { Avatar, Eyebrow, Key } from './bits'

const MEDAL = ['var(--vu)', 'var(--platter)', 'var(--splatter)']

/** Today's Daily Wreck across everyone or just your friends: how many played, how many rode it, who was fastest. */
export function DailyBoard({ onPlay, onSignIn, onFriends }: { onPlay: () => void; onSignIn: () => void; onFriends: () => void }) {
  const s = useSave()
  const c = useCloud()
  const day = Days.key()
  const mine = DailyWreck.state(s.runs, day)
  const [scope, setScope] = useState<'all' | 'friends'>('all')
  const [rows, setRows] = useState<BoardRow[] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    setLoading(true)
    const load = async () => { await flush(); const r = await dailyBoard(day, scope); if (live) { setRows(r); setLoading(false) } }
    load(); const t = setInterval(load, 30000)
    return () => { live = false; clearInterval(t) }
  }, [c.status, day, scope, c.friendsTick])

  const played = rows?.length ?? 0
  const rode = rows?.filter(r => r.rode).length ?? 0
  const fastest = rows?.find(r => r.rode && r.best_lock !== null)
  const meIn = rows?.some(r => r.you)
  const signedIn = c.status === 'in'

  return (
    <div>
      {signedIn && (
        <div className="seg" role="tablist" aria-label="Board" style={{ marginBottom: 14, maxWidth: 360 }}>
          <button role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>EVERYONE</button>
          <button role="tab" aria-selected={scope === 'friends'} className={scope === 'friends' ? 'on' : ''} onClick={() => setScope('friends')}>FRIENDS</button>
        </div>
      )}

      <div className="row" style={{ gap: 8 }}>
        {[['PLAYED', String(played), 'var(--label)'], ['RODE IT', String(rode), 'var(--lock)'], ['FASTEST', fastest ? `${fastest.best_lock!.toFixed(1)}s` : '–', 'var(--vu)']].map(([l, v, col]) => (
          <div key={l} className="stat-tile" style={{ ['--c' as any]: col, animation: 'none' }}>
            <div className="stat-tile-head">{l}</div>
            <div className="stat-tile-body" style={{ height: 52, fontSize: 22 }}><span className="num">{loading && !rows ? '…' : v}</span></div>
          </div>
        ))}
      </div>
      {played > 0 && <div className="small muted" style={{ marginTop: 8 }}>{Math.round((rode / played) * 100)}% {scope === 'friends' ? 'of you' : 'of players'} rode it today.</div>}

      <div className="col" style={{ gap: 0, marginTop: 14 }}>
        {loading && !rows && <div className="small muted" style={{ padding: 12 }}>Loading today's board…</div>}
        {!loading && rows === null && <div className="small muted" style={{ padding: 12 }}>Couldn't load the board. Check your connection.</div>}
        {rows && rows.length === 0 && scope === 'friends' && (
          <div style={{ padding: 12 }}>
            <div style={{ fontWeight: 700 }}>None of your friends have played yet.</div>
            <div className="small muted" style={{ marginTop: 4 }}>Add some, or nudge them: today's pair is waiting.</div>
            <div style={{ marginTop: 10, maxWidth: 260 }}><Key size="sm" onClick={onFriends}>GO TO FRIENDS</Key></div>
          </div>
        )}
        {rows && rows.length === 0 && scope === 'all' && <div className="small muted" style={{ padding: 12 }}>No one's played today's Wreck yet. Be first on the board.</div>}
        {rows?.map((r, i) => (
          <div key={r.id} className={'league-row' + (r.you ? ' you' : '')} style={{ minHeight: 58 }}>
            <div className="league-rank">{r.rode && i < 3 ? <span className="medal" style={{ background: MEDAL[i] }}>{i + 1}</span> : <span className="num muted">{r.rode ? i + 1 : '–'}</span>}</div>
            <Avatar name={shown(r).replace('@', '')} colour={r.colour || '#B8BAC0'} size={38} />
            <div className="grow">
              <div style={{ fontWeight: 800, color: r.you ? 'var(--lock)' : undefined }}>{shown(r)}{r.you ? ' (you)' : ''}</div>
              <div className="small muted">{r.rode ? `Rode it on try ${r.rode_on} of 3` : r.tries >= 3 ? `Wrecked · best ${r.best_held}/16 held` : `${r.tries} of 3 tries so far`}</div>
            </div>
            <div className="num" style={{ fontWeight: 800, color: r.rode ? 'var(--lock)' : r.tries >= 3 ? 'var(--red)' : 'var(--muted)' }}>{r.rode ? `${r.best_lock!.toFixed(1)}s` : r.tries >= 3 ? 'WRECKED' : '…'}</div>
          </div>
        ))}
        {!loading && rows && !meIn && <YouRow s={s} mine={mine} />}
      </div>

      <div style={{ marginTop: 16, maxWidth: 560 }}>
        {mine.kind === 'open' ? <Key tone="lime" onClick={onPlay}>PLAY TODAY'S WRECK · {mine.left} {mine.left === 1 ? 'TRY' : 'TRIES'} LEFT</Key>
          : !signedIn ? <Key tone="bone" onClick={onSignIn}>LOG IN TO GET ON THE BOARD</Key> : null}
        {!signedIn && mine.kind === 'open' && <button className="text-btn" onClick={onSignIn}>LOG IN TO GET ON THE BOARD</button>}
      </div>
      <div className="small muted" style={{ marginTop: 8 }}>Ranked by time to ride it. Everyone gets the same two records, and a new pair drops at midnight.</div>
    </div>
  )
}

function YouRow({ s, mine }: { s: ReturnType<typeof useSave>; mine: ReturnType<typeof DailyWreck.state> }) {
  return (
    <div className="league-row you" style={{ minHeight: 58 }}>
      <div className="league-rank"><span className="num muted">–</span></div>
      <Avatar name={s.name} colour={s.colour} size={38} />
      <div className="grow">
        <div style={{ fontWeight: 800, color: 'var(--lock)' }}>{s.name || 'You'} (you)</div>
        <div className="small muted">{mine.kind === 'won' ? 'Rode it · log in to show on the board' : mine.kind === 'lost' ? 'Wrecked today' : 'Not played yet'}</div>
      </div>
      <div className="num" style={{ fontWeight: 800, color: mine.kind === 'won' ? 'var(--lock)' : mine.kind === 'lost' ? 'var(--red)' : 'var(--muted)' }}>{mine.kind === 'won' ? `${mine.run.time.toFixed(1)}s` : mine.kind === 'lost' ? 'WRECKED' : '–'}</div>
    </div>
  )
}

/** The Board tab. */
export function BoardPage(p: { onPlay: () => void; onSignIn: () => void; onFriends: () => void }) {
  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--vu)', maxWidth: 640 }}>
      <Eyebrow>DAILY WRECK #{Days.dropNo()} · TODAY</Eyebrow>
      <h1 className="h1" style={{ fontSize: 34, marginTop: 4, marginBottom: 14 }}>THE BOARD</h1>
      <DailyBoard {...p} />
    </div>
  )
}
