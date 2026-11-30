import { useEffect, useMemo, useRef, useState } from 'react'
import { useSave } from '../game/store'
import { TIERS, LEAGUE_SIZE, PROMOTE, DEMOTE, standings, zone, timeLeft, type Player } from '../game/league'
import { leaguePlayers, useCloud } from '../game/cloud'
import { Avatar, Eyebrow, Icon, Key } from '../ui/bits'

/** A small record in the tier's label colour. Locked tiers sit dark with a padlock. */
export function TierDisc({ tier, size = 64, locked = false }: { tier: number; size?: number; locked?: boolean }) {
  return (
    <div className={'tier-disc' + (locked ? ' locked' : '')} style={{ width: size, height: size }}>
      <div className="lab" style={{ width: size * 0.42, height: size * 0.42, background: locked ? 'var(--surface3)' : TIERS[tier].colour }}>
        {locked ? Icon.padlock : <span style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: size * 0.2, color: 'var(--bg)' }}>{tier + 1}</span>}
      </div>
    </div>
  )
}

const MEDAL = ['var(--vu)', 'var(--platter)', 'var(--splatter)']

export function League({ onPlay, onSignIn }: { onPlay: () => void; onSignIn: () => void }) {
  const s = useSave()
  const cloud = useCloud()
  const [real, setReal] = useState<Player[]>([])
  useEffect(() => {
    if (cloud.status !== 'in') { setReal([]); return }
    let live = true
    const load = () => leaguePlayers(s.league).then(ps => { if (live) setReal(ps.map(p => ({ id: p.id, name: p.name || 'player', colour: p.colour || '#B8BAC0', xp: p.xp, streak: p.streak }))) })
    load(); const t = setInterval(load, 60000)
    return () => { live = false; clearInterval(t) }
  }, [cloud.status, s.league])
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  const table = useMemo(() => standings(s, now, real), [s, now, real])
  const me = table.findIndex(p => p.you) + 1
  const tier = TIERS[s.league]
  const meRow = useRef<HTMLDivElement>(null)
  const myZone = zone(me, s.league)
  const top = s.league === TIERS.length - 1
  const last = s.leagueLast

  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--vu)' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 6 }}>
        <div>
          <h1 className="h1" style={{ fontSize: 34 }}>{tier.name.toUpperCase()} LEAGUE</h1>
          <div className="mono muted row" style={{ gap: 6, marginTop: 6 }}>{Icon.clock}{timeLeft(now)} LEFT</div>
        </div>
        <span className="chip mono" style={{ fontSize: 10 }}>{cloud.status === 'in' ? `${real.length + 1} REAL` : 'PREVIEW'}</span>
      </div>

      <div className="tier-row" aria-label={`League ${s.league + 1} of ${TIERS.length}`}>
        {TIERS.map((t, i) => (
          <div key={t.name} className={'tier-slot' + (i === s.league ? ' on' : '')}>
            <TierDisc tier={i} size={i === s.league ? 76 : 48} locked={i > s.league} />
            {i === s.league && <div className="mono" style={{ fontSize: 9, marginTop: 6 }}>{t.name}</div>}
          </div>
        ))}
      </div>

      {cloud.status === 'out' && <div className="card tight row" style={{ marginBottom: 12, gap: 12 }}>
        <div className="grow small"><b>Race real players.</b> Sign in and your XP counts against everyone else testing this week.</div>
        <Key size="sm" auto tone="bone" onClick={onSignIn}>SIGN IN</Key>
      </div>}

      {last && <div className="card tight row" style={{ marginBottom: 12, borderColor: last.moved > 0 ? 'var(--lock)' : last.moved < 0 ? 'var(--red)' : 'var(--line)' }}>
        <div className="grow small"><b>Last week you finished #{last.rank}.</b> {last.moved > 0 ? `Up to ${TIERS[last.tier].name}.` : last.moved < 0 ? `Down to ${TIERS[last.tier].name}. Climb back.` : `Staying in ${TIERS[last.tier].name}.`}</div>
      </div>}

      <div className="row" style={{ gap: 32, alignItems: 'flex-start' }}>
        <div className="col grow" style={{ maxWidth: 620, gap: 0 }}>
          <div className="small muted" style={{ marginBottom: 10 }}>
            {top ? `Top of the shelf. Finish in the top ${PROMOTE} to stay safe from the drop.` : `Top ${PROMOTE} move up to ${TIERS[s.league + 1].name}.`}{s.league > 0 ? ` Bottom ${DEMOTE} drop down.` : ''}
          </div>
          {table.map((p, i) => {
            const rank = i + 1
            const z = zone(rank, s.league)
            return (
              <div key={p.id}>
                {rank === PROMOTE + 1 && !top && <div className="zone-line up"><span>{Icon.up}PROMOTION ZONE</span></div>}
                {rank === LEAGUE_SIZE - DEMOTE + 1 && s.league > 0 && <div className="zone-line down"><span>{Icon.down}DEMOTION ZONE</span></div>}
                <div ref={p.you ? meRow : undefined} className={'league-row' + (p.you ? ' you' : '')}>
                  <div className="league-rank">{rank <= 3 ? <span className="medal" style={{ background: MEDAL[rank - 1] }}>{rank}</span> : <span className="num" style={{ color: z === 'up' ? 'var(--lock)' : z === 'down' ? 'var(--red)' : 'var(--muted)' }}>{rank}</span>}</div>
                  <Avatar name={p.name} colour={p.colour} size={44} />
                  <div className="grow">
                    <div style={{ fontWeight: 800, fontSize: 16, color: p.you ? 'var(--lock)' : undefined }}>{p.you ? `${p.name} (you)` : p.name}{p.real && !p.you && <span className="real-dot" title="Real player" />}</div>
                    {p.streak > 0 && <div className="row muted" style={{ gap: 4, fontSize: 12 }}>{Icon.flameSmall}{p.streak}</div>}
                  </div>
                  <div className="num" style={{ fontWeight: 800, fontSize: 16, color: p.you ? 'var(--lock)' : 'var(--muted)' }}>{p.xp} XP</div>
                </div>
              </div>
            )
          })}
          <div className="preview-note" style={{ marginTop: 14 }}>{cloud.status !== 'in' ? 'Sample players for now. Log in and real players show up here.'
            : real.length ? 'Green dots are real players. The rest are stand-ins until more people join.'
            : `You're the only real player in ${tier.name} this week so far. Everyone else here is a stand-in. Friends who sign up and play this week show up with a green dot.`}</div>
        </div>
        <div className="desk-only col" style={{ flex: 1, maxWidth: 380, gap: 14, position: 'sticky', top: 22 }}>
          <YourWeek me={me} zone={myZone} xp={s.week.xp} onPlay={onPlay} />
          <HowXp />
        </div>
      </div>
      <div className="mobile-only col" style={{ marginTop: 16 }}><YourWeek me={me} zone={myZone} xp={s.week.xp} onPlay={onPlay} /><HowXp /></div>
    </div>
  )
}

function YourWeek({ me, zone: z, xp, onPlay }: { me: number; zone: 'up' | 'down' | null; xp: number; onPlay: () => void }) {
  return (
    <div className="card">
      <Eyebrow c={z === 'up' ? 'var(--lock)' : z === 'down' ? 'var(--red)' : undefined}>{z === 'up' ? 'ON TRACK TO MOVE UP' : z === 'down' ? 'IN THE DROP ZONE' : 'YOUR WEEK'}</Eyebrow>
      <div className="h2" style={{ marginTop: 6 }}>#{me} · {xp} XP</div>
      <div className="small muted" style={{ marginTop: 4 }}>{z === 'up' ? 'Hold your spot. Others are still playing.' : 'Every mix and lesson counts. Today\'s Wreck is the quickest XP.'}</div>
      <div style={{ marginTop: 12 }}><Key size="md" tone="lime" onClick={onPlay}>EARN XP</Key></div>
    </div>
  )
}

function HowXp() {
  return (
    <div className="card">
      <Eyebrow>HOW YOU EARN XP</Eyebrow>
      {[['Ride the Daily Wreck', '+40 to 60'], ['A Practice mix', '+10 to 40'], ['An Endless run', '+12 a mix'], ['Pass a new lesson', '+25'], ['Replay or ear drill', '+5 to 10']].map(([a, b]) =>
        <div key={a} className="row small" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--surface2)' }}><span>{a}</span><span className="mono lime">{b}</span></div>)}
    </div>
  )
}
