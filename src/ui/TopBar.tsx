import { DailyWreck, Days } from '../game/core'
import { useSave } from '../game/store'
import { useCloud } from '../game/cloud'
import { Avatar, Icon, Vinyl } from './bits'

/** One row on every tab: you, your streak and today's tries. Each one takes you there. */
export function TopBar({ go }: { go: (w: 'you' | 'daily' | 'play') => void }) {
  const s = useSave()
  const daily = DailyWreck.state(s.runs)
  const played = s.streak.last === Days.key()
  const c = useCloud()
  return (
    <div className="topbar">
      {c.status === 'out'
        ? <button className="login-pill" onClick={() => go('you')}>LOG IN</button>
        : <button onClick={() => go('you')} aria-label="You"><Avatar name={s.name} colour={s.colour} size={38} /></button>}
      <button className="stat" onClick={() => go('you')} aria-label={`${s.streak.count} day streak${played ? '' : ', not played today'}`} style={{ color: played ? 'var(--splatter)' : 'var(--off-ink)' }}>
        {Icon.fire}<span style={{ color: played ? 'var(--splatter)' : 'var(--muted)' }}>{s.streak.count}</span>
      </button>
      <button className="stat" onClick={() => go(daily.kind === 'open' ? 'daily' : 'play')}
        aria-label={daily.kind === 'open' ? `Daily Wreck, ${daily.left} of 3 tries left` : daily.kind === 'won' ? 'Daily Wreck ridden' : 'Daily Wreck wrecked'}>
        <Vinyl size={26} label={daily.kind === 'won' ? 'var(--lock)' : daily.kind === 'lost' ? 'var(--red)' : 'var(--bone)'} />
        <span style={{ color: daily.kind === 'open' ? 'var(--bone)' : daily.kind === 'won' ? 'var(--lock)' : 'var(--red)' }}>{daily.kind === 'open' ? `${daily.left}/3` : daily.kind === 'won' ? 'RODE' : 'WRECKED'}</span>
      </button>
    </div>
  )
}
