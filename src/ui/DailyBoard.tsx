import { useEffect, useState } from 'react'
import { DailyWreck, Days } from '../game/core'
import { useSave } from '../game/store'
import { dailyBoard, flush, useCloud, type BoardRow } from '../game/cloud'
import { Avatar, Eyebrow, Key, Sheet } from './bits'

const MEDAL = ['var(--vu)', 'var(--platter)', 'var(--splatter)']

/** Today's Daily Wreck across everyone: how many played, how many rode it, and who was fastest. */
export function DailyBoard({ onClose, onPlay, onSignIn }: { onClose: () => void; onPlay: () => void; onSignIn: () => void }) {
  const s = useSave()
  const c = useCloud()
  const day = Days.key()
  const mine = DailyWreck.state(s.runs, day)
  const [rows, setRows] = useState<BoardRow[] | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    const load = async () => { await flush(); const r = await dailyBoard(day); if (live) { setRows(r); setLoading(false) } }
    if (c.status === 'in') { load(); const t = setInterval(load, 30000); return () => { live = false; clearInterval(t) } }
    setLoading(false)
    return () => { live = false }
  }, [c.status, day])

  const played = rows?.length ?? 0
  const rode = rows?.filter(r => r.rode).length ?? 0
  const fastest = rows?.find(r => r.rode && r.best_lock !== null)
  const meIn = rows?.some(r => r.you)

  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div><Eyebrow>DAILY WRECK #{Days.dropNo()} · TODAY</Eyebrow><h2 className="h2" style={{ marginTop: 4 }}>THE BOARD</h2></div>
        <button className="icon-circle" onClick={onClose} aria-label="Close">✕</button>
      </div>

      {c.status === 'in' && (
        <div className="row" style={{ gap: 8, marginTop: 14 }}>
          {[['PLAYED', String(played), 'var(--label)'], ['RODE IT', played ? `${rode}` : '0', 'var(--lock)'], ['FASTEST', fastest ? `${fastest.best_lock!.toFixed(1)}s` : '–', 'var(--vu)']].map(([l, v, col]) => (
            <div key={l} className="stat-tile" style={{ ['--c' as any]: col, animation: 'none' }}>
              <div className="stat-tile-head">{l}</div>
              <div className="stat-tile-body" style={{ height: 52, fontSize: 22 }}><span className="num">{loading ? '…' : v}</span></div>
            </div>
          ))}
        </div>
      )}
      {c.status === 'in' && played > 0 && <div className="small muted" style={{ marginTop: 8 }}>{Math.round((rode / played) * 100)}% of players rode it today.</div>}

      <div className="col" style={{ gap: 0, marginTop: 14, maxHeight: '48vh', overflowY: 'auto' }}>
        {c.status !== 'in' && <YouRow s={s} mine={mine} />}
        {c.status === 'in' && loading && <div className="small muted" style={{ padding: 12 }}>Loading today's board…</div>}
        {c.status === 'in' && !loading && rows === null && <div className="small muted" style={{ padding: 12 }}>Couldn't load the board. Check your connection.</div>}
        {rows?.map((r, i) => (
          <div key={r.id} className={'league-row' + (r.you ? ' you' : '')} style={{ minHeight: 58 }}>
            <div className="league-rank">{r.rode && i < 3 ? <span className="medal" style={{ background: MEDAL[i] }}>{i + 1}</span> : <span className="num muted">{r.rode ? i + 1 : '–'}</span>}</div>
            <Avatar name={r.name || '?'} colour={r.colour || '#B8BAC0'} size={38} />
            <div className="grow">
              <div style={{ fontWeight: 800, color: r.you ? 'var(--lock)' : undefined }}>{r.name || 'player'}{r.you ? ' (you)' : ''}</div>
              <div className="small muted">{r.rode ? `Rode it on try ${r.rode_on} of 3` : r.tries >= 3 ? `Wrecked · best ${r.best_held}/16 held` : `${r.tries} of 3 tries so far`}</div>
            </div>
            <div className="num" style={{ fontWeight: 800, color: r.rode ? 'var(--lock)' : r.tries >= 3 ? 'var(--red)' : 'var(--muted)' }}>{r.rode ? `${r.best_lock!.toFixed(1)}s` : r.tries >= 3 ? 'WRECKED' : '…'}</div>
          </div>
        ))}
        {c.status === 'in' && !loading && rows && !meIn && <YouRow s={s} mine={mine} />}
      </div>

      <div style={{ marginTop: 14 }}>
        {c.status !== 'in'
          ? <><div className="small muted" style={{ marginBottom: 10 }}>Log in to see how everyone else did today, and to get on the board.</div><Key tone="bone" onClick={onSignIn}>LOG IN OR SIGN UP</Key></>
          : mine.kind === 'open' ? <Key tone="lime" onClick={onPlay}>PLAY TODAY'S WRECK · {mine.left} {mine.left === 1 ? 'TRY' : 'TRIES'} LEFT</Key>
          : <Key onClick={onClose}>DONE</Key>}
      </div>
      <div className="small muted" style={{ marginTop: 8 }}>Ranked by time to ride it. Everyone gets the same two records, and a new pair drops at midnight.</div>
    </Sheet>
  )
}

function YouRow({ s, mine }: { s: ReturnType<typeof useSave>; mine: ReturnType<typeof DailyWreck.state> }) {
  return (
    <div className="league-row you" style={{ minHeight: 58 }}>
      <div className="league-rank"><span className="num muted">–</span></div>
      <Avatar name={s.name} colour={s.colour} size={38} />
      <div className="grow">
        <div style={{ fontWeight: 800, color: 'var(--lock)' }}>{s.name || 'You'} (you)</div>
        <div className="small muted">{mine.kind === 'won' ? `Rode it on try ${mine.on} of 3` : mine.kind === 'lost' ? 'Wrecked today' : 'Not played yet'}</div>
      </div>
      <div className="num" style={{ fontWeight: 800, color: mine.kind === 'won' ? 'var(--lock)' : mine.kind === 'lost' ? 'var(--red)' : 'var(--muted)' }}>{mine.kind === 'won' ? `${mine.run.time.toFixed(1)}s` : mine.kind === 'lost' ? 'WRECKED' : '–'}</div>
    </div>
  )
}
