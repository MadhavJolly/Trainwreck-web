import { AccountCard } from '../ui/Account'
import { useState } from 'react'
import { Days } from '../game/core'
import { level, store, useSave, AVATAR_COLOURS, FREE_LESSONS_A_DAY } from '../game/store'
import { LESSONS, findLesson } from '../game/lessons'
import { allTracks } from '../game/store'
import { Avatar, Eyebrow, Key, Sheet, Toggle, toast } from '../ui/bits'
import { SAMPLE_FRIENDS } from './Home'
import { share, appUrl } from './Result'
import { haptics } from '../game/haptics'

const ROOMS = [
  { id: 'wreck', name: `Wreck #${Days.dropNo()}`, sub: 'Played it? Talk about it here.', n: 214 },
  { id: 'house', name: 'House & techno', sub: 'Records, mixes, gear', n: 88 },
  { id: 'dnb', name: 'Drum & bass', sub: 'Fast ones', n: 31 },
  { id: 'help', name: 'Help desk', sub: 'Stuck on a lesson? Ask.', n: 47 },
]
const SAMPLE_CHAT = [
  { name: 'Priya', colour: '#B8BAC0', res: true, card: { title: `RODE #${Days.dropNo()}`, line: '5.2s · try 1', grid: '🟩🟩🟩🟩 🟩🟩🟨🟩 🟩🟩🟩🟩 🟩🟩🟩🟩' } },
  { name: 'Sam', colour: '#FFC93D', res: false, text: "Third try. B's hats gave it away for me, not the kick." },
  { name: 'Jules', colour: '#FF5B1F', res: false, text: 'Wrecked all three. Back to Tempo ear I go 😅' },
  { name: 'Theo', colour: '#6E6A78', res: false, text: 'Tip: get the speed right before you nudge. Lesson 9 is the one.' },
]

export function Club() {
  const s = useSave()
  const [room, setRoom] = useState('wreck')
  const [rules, setRules] = useState(() => localStorage.getItem('tw.club') !== 'ok')
  const [age, setAge] = useState(false)
  const played = s.runs.some(r => r.mode === 'daily' && r.day === Days.key())
  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--label)' }}>
      <div className="row" style={{ height: 52, justifyContent: 'space-between' }}>
        <h1 className="h1" style={{ fontSize: 34 }}>THE CLUB</h1>
        <span className="chip mono" style={{ fontSize: 10 }}>PREVIEW</span>
      </div>
      <div className="preview-note" style={{ marginBottom: 14 }}>This is how the Club will look. The people and messages here are samples: chat opens when accounts do.</div>
      <div className="row" style={{ gap: 24, alignItems: 'flex-start' }}>
        <div className="col" style={{ width: 280, flexShrink: 0, gap: 8 }}>
          {ROOMS.map(r => (
            <button key={r.id} className="card tight" onClick={() => { setRoom(r.id); haptics.tick() }} style={{ textAlign: 'left', background: room === r.id ? 'var(--surface2)' : undefined, borderColor: room === r.id ? 'var(--surface2)' : undefined }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><b>{r.name}</b><span className="mono muted" style={{ fontSize: 10 }}>{r.n} IN</span></div>
              <div className="small muted">{r.sub}</div>
            </button>
          ))}
        </div>
        <div className="col grow desk-only" style={{ gap: 10 }}><Room room={room} played={played} /></div>
      </div>
      <div className="mobile-only col" style={{ marginTop: 14 }}><Room room={room} played={played} /></div>

      {rules && (
        <Sheet onClose={() => { }}>
          <Eyebrow c="var(--lock)">BEFORE YOU WALK IN</Eyebrow>
          <h2 className="h2" style={{ marginTop: 6 }}>HOUSE RULES</h2>
          <div className="col" style={{ gap: 10, marginTop: 14 }}>
            {["No spoilers. Talk about today's pair once you've played it.", 'Help the new ones. Everyone wrecks.', 'No hate, no spam, no selling.', 'Report anything off. A human reads every report.'].map((t, i) =>
              <div key={i} className="row" style={{ alignItems: 'flex-start' }}><span className="mono lime">{i + 1}</span><span>{t}</span></div>)}
          </div>
          <div className="row" style={{ marginTop: 18, justifyContent: 'space-between' }}><span style={{ fontWeight: 700 }}>I'm 16 or over</span><Toggle on={age} onChange={setAge} label="I'm 16 or over" /></div>
          <div style={{ marginTop: 16 }}>
            {age ? <Key tone="lime" onClick={() => { localStorage.setItem('tw.club', 'ok'); setRules(false) }}>WALK IN</Key> : <Key disabled>WALK IN</Key>}
          </div>
        </Sheet>
      )}
    </div>
  )
}

function Room({ room, played }: { room: string; played: boolean }) {
  const r = ROOMS.find(x => x.id === room)!
  const spoilerGate = room === 'wreck' && !played
  return (
    <div className="card col" style={{ gap: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>{r.name}</b><span className="mono muted" style={{ fontSize: 10 }}>SLOW MODE · 10s</span></div>
      {spoilerGate ? <div className="preview-note">Play today's Wreck first. This room talks about the pair, so it stays shut until you've had a go.</div> :
        SAMPLE_CHAT.map((m, i) => (
          <div key={i} className="row" style={{ alignItems: 'flex-start' }}>
            <Avatar name={m.name} colour={m.colour} size={30} />
            <div className="grow">
              <div className="row" style={{ gap: 6 }}><b className="small">{m.name}</b>{m.res && <span className="tag-res">RES</span>}</div>
              {m.card ? <div style={{ marginTop: 4, borderRadius: 14, background: 'var(--bone)', color: 'var(--bg)', padding: '10px 12px', maxWidth: 300 }}>
                <div className="h3">{m.card.title}</div><div className="small" style={{ fontWeight: 700 }}>{m.card.line}</div><div style={{ fontSize: 12, marginTop: 4 }}>{m.card.grid}</div></div>
                : <div className="small" style={{ marginTop: 2 }}>{m.text}</div>}
            </div>
          </div>
        ))}
      <div className="row"><div className="field grow" style={{ display: 'flex', alignItems: 'center', color: 'var(--off-ink)', fontSize: 14, fontWeight: 500, height: 46 }}>Chat opens with accounts</div></div>
    </div>
  )
}

export function You({ onResident, onSoundCheck }: { onResident: () => void; onSoundCheck: () => void }) {
  const s = useSave()
  const lv = level(s.xp)
  const daily = s.runs.filter(r => r.mode === 'daily')
  const rode = daily.filter(r => r.held >= 11)
  const best = rode.length ? Math.min(...rode.map(r => r.time)) : null
  const [edit, setEdit] = useState(false)
  const [credits, setCredits] = useState(false)
  const [wipe, setWipe] = useState(false)
  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--platter)' }}>
      <div className="row" style={{ height: 64, gap: 14 }}>
        <Avatar name={s.name} colour={s.colour} size={52} />
        <div className="grow"><div className="h2">{s.name ? '@' + s.name : 'YOU'}</div><div className="small muted">Level {lv.level} · {lv.into}/{lv.need} XP</div></div>
        <Key size="sm" auto onClick={() => setEdit(true)}>EDIT</Key>
      </div>
      <div className="row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 14 }}>
        <div className="col grow" style={{ minWidth: 300, maxWidth: 560 }}>
          <AccountCard />
          <div className="row" style={{ gap: 8 }}>
            {[[String(s.streak.count), 'Day streak'], [String(s.passed.length) + '/' + LESSONS.length, 'Lessons'], [best ? best.toFixed(1) + 's' : '—', 'Best Wreck'], [String(s.bestEndless), 'Endless best']].map(([v, l]) =>
              <div key={l} className="card tight grow"><div className="h3 num">{v}</div><div style={{ fontSize: 11 }} className="muted">{l}</div></div>)}
          </div>
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}><Eyebrow>FRIENDS</Eyebrow><span className="chip mono" style={{ fontSize: 9, height: 22 }}>PREVIEW</span></div>
            {SAMPLE_FRIENDS.map(f => <div key={f.name} className="row" style={{ padding: '8px 0' }}><Avatar name={f.name} colour={f.colour} size={30} /><div className="grow"><div className="row" style={{ gap: 6 }}><b className="small">{f.name}</b>{f.res && <span className="tag-res">RES</span>}</div><div style={{ fontSize: 11 }} className="muted">{f.sub}</div></div></div>)}
            <div className="preview-note" style={{ margin: '6px 0 12px' }}>Samples. Adding friends, messages and challenges arrive with accounts.</div>
            <Key size="sm" onClick={() => share(`Learn to beatmatch by ear with me on Trainwreck: ${appUrl()}`)}>COPY MY INVITE</Key>
          </div>
          <div className="card">
            <Eyebrow>RECENT</Eyebrow>
            {s.runs.slice(-6).reverse().map(r => <div key={r.ts} className="row small" style={{ padding: '6px 0', justifyContent: 'space-between' }}><span>{r.mode === 'lesson' ? (findLesson(r.lessonId ?? -1)?.title ?? "Today's ears") : r.mode === 'daily' ? `Daily Wreck · try ${r.tryNo}` : r.mode === 'endless' ? `Endless · ${r.mixes} mixed` : 'Practice'}</span><span className="muted">{r.mode === 'lesson' ? (r.passed ? 'Passed' : 'Not yet') : r.grade}</span></div>)}
            {!s.runs.length && <div className="small muted" style={{ marginTop: 6 }}>Nothing yet. Today's Wreck is waiting.</div>}
          </div>
        </div>
        <div className="col" style={{ width: 360, maxWidth: '100%' }}>
          <button className="card" style={{ textAlign: 'left', borderColor: 'var(--lock)' }} onClick={onResident}>
            <div className="row" style={{ justifyContent: 'space-between' }}><Eyebrow c="var(--lock)">RESIDENT</Eyebrow><span className="tag-res">RES</span></div>
            <div style={{ fontWeight: 700, marginTop: 6 }}>No lesson cap, the Wreck archive, the tag by your name.</div>
            <div className="small muted">A$2.99 a month, early price.</div>
          </button>
          <div className="card col" style={{ gap: 14 }}>
            <Eyebrow>SETTINGS</Eyebrow>
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Haptics</div><div className="small muted">Taps, notches and locks{s.feltTap === false ? ' · not felt on this device' : ''}</div></div><Toggle on={s.haptics} onChange={v => store.set({ haptics: v })} label="Haptics" /></div>
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Sound check</div><div className="small muted">Lag {s.lagMs === null ? 'not measured' : Math.round(s.lagMs) + 'ms'}</div></div><Key size="sm" auto onClick={onSoundCheck}>REDO</Key></div>
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Account</div><div className="small muted">Progress saves in this browser for now</div></div><Key size="sm" auto disabled>SOON</Key></div>
            <button className="mono" style={{ color: 'var(--red)', textAlign: 'left', padding: '4px 0' }} onClick={() => { if (wipe) { store.reset(); location.reload() } else { setWipe(true); toast('Tap again to wipe everything saved here') } }}>{wipe ? 'TAP AGAIN TO WIPE' : 'RESET THIS BROWSER'}</button>
          </div>
          <div className="small muted">Every record in the crate is a Creative Commons release. <button className="lime" style={{ fontWeight: 700 }} onClick={() => setCredits(true)}>See the credits</button>.</div>
        </div>
      </div>
      {edit && <EditName onClose={() => setEdit(false)} />}
      {credits && (
        <Sheet onClose={() => setCredits(false)}>
          <h2 className="h2">THE CRATE</h2>
          <div className="small muted" style={{ margin: '6px 0 12px' }}>{allTracks().length} records, all Creative Commons. Thank you to every artist and label here.</div>
          <div className="col" style={{ gap: 10 }}>
            {allTracks().map(t => <div key={t.id} className="small"><b>{t.title}</b> · {t.artist}<div className="muted" style={{ fontSize: 12 }}>{t.release} · {t.license} · <a href={t.source} target="_blank" rel="noreferrer">source</a></div></div>)}
          </div>
          <div style={{ marginTop: 16 }}><Key onClick={() => setCredits(false)}>CLOSE</Key></div>
        </Sheet>
      )}
    </div>
  )
}

export function EditName({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const s = useSave()
  const [name, setName] = useState(s.name)
  const [colour, setColour] = useState(s.colour)
  const ok = /^[a-z0-9_]{3,16}$/.test(name)
  return (
    <Sheet onClose={onClose}>
      <NameForm name={name} setName={setName} colour={colour} setColour={setColour} />
      <div style={{ marginTop: 16 }}>{ok ? <Key tone="lime" onClick={() => { store.set({ name, colour }); onDone?.(); onClose() }}>THAT'S ME</Key> : <Key disabled>THAT'S ME</Key>}</div>
    </Sheet>
  )
}

export function NameForm({ name, setName, colour, setColour }: { name: string; setName: (s: string) => void; colour: string; setColour: (s: string) => void }) {
  return (
    <div className="col">
      <Eyebrow>YOUR NAME IN THE BOOTH</Eyebrow>
      <div className="row" style={{ gap: 14 }}>
        <Avatar name={name} colour={colour} size={64} />
        <input className="field grow" autoFocus value={name} maxLength={16} placeholder="username" aria-label="Username"
          onChange={e => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
      </div>
      <div className="small muted">{location.host}/@{name || 'you'} · 3 to 16 letters, numbers or _</div>
      <div className="row" style={{ gap: 10 }}>{AVATAR_COLOURS.map(c => <button key={c} onClick={() => { setColour(c); haptics.tick() }} aria-label={'Colour ' + c} style={{ width: 40, height: 40, borderRadius: '50%', background: c, outline: c === colour ? '3px solid var(--bone)' : 'none', outlineOffset: 3 }} />)}</div>
    </div>
  )
}

export function ResidentSheet({ onClose }: { onClose: () => void }) {
  const [yearly, setYearly] = useState(true)
  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ justifyContent: 'space-between' }}><Eyebrow c="var(--lock)">EARLY PRICE</Eyebrow><span className="tag-res">RES</span></div>
      <h2 className="h2" style={{ marginTop: 6, fontSize: 34 }}>BECOME A RESIDENT</h2>
      <div className="col" style={{ gap: 10, marginTop: 14 }}>
        {[['Lessons with no daily cap', `Free stays at ${FREE_LESSONS_A_DAY} new lessons a day`], ['The RES tag by your name', 'In the Club, friends and leaderboards'], ['Every past Daily Wreck', 'Replay the archive, beat old scores'], ['Early member price, locked in', 'Keep it as long as you stay']].map(([t, d]) =>
          <div key={t} className="row" style={{ alignItems: 'flex-start' }}><span className="lime" style={{ marginTop: 2 }}>✓</span><div><div style={{ fontWeight: 700 }}>{t}</div><div className="small muted">{d}</div></div></div>)}
      </div>
      <div className="row" style={{ gap: 10, marginTop: 16 }}>
        <button className={'choice' + (!yearly ? ' sel' : '')} onClick={() => setYearly(false)}><div className="mono" style={{ fontSize: 10 }}>MONTHLY</div><div className="h2">A$2.99</div><div className="small">a month</div></button>
        <button className={'choice' + (yearly ? ' sel' : '')} onClick={() => setYearly(true)}><div className="mono" style={{ fontSize: 10 }}>YEARLY · SAVE 44%</div><div className="h2">A$19.99</div><div className="small">A$1.67 a month</div></button>
      </div>
      <div className="small muted" style={{ margin: '6px 0 12px' }}>Friends, messages and the Club stay free for everyone.</div>
      <Key disabled>PAYMENTS OPEN SOON</Key>
      <button className="mono muted" style={{ padding: '12px 0 0', width: '100%' }} onClick={() => { toast("We'll tell you when it opens"); onClose() }}>TELL ME WHEN</button>
    </Sheet>
  )
}
