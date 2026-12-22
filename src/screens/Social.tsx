import { AccountCard } from '../ui/Account'
import { useState } from 'react'
import { Days } from '../game/core'
import { level, store, useSave, AVATAR_COLOURS, FREE_LESSONS_A_DAY } from '../game/store'
import { LESSONS, findLesson } from '../game/lessons'
import { allTracks } from '../game/store'
import { Avatar, Eyebrow, Key, Sheet, Toggle, toast } from '../ui/bits'
import { HandleSheet } from '../ui/HandleSheet'
import { setHideGlobal, useCloud } from '../game/cloud'
import { share, appUrl } from './Result'
import { haptics } from '../game/haptics'
import { NATIVE, publicHost } from '../game/platform'

export function You({ onResident, onSoundCheck }: { onResident: () => void; onSoundCheck: () => void }) {
  const s = useSave()
  const lv = level(s.xp)
  const daily = s.runs.filter(r => r.mode === 'daily')
  const rode = daily.filter(r => r.held >= 11)
  const best = rode.length ? Math.min(...rode.map(r => r.time)) : null
  const [edit, setEdit] = useState(false)
  const [credits, setCredits] = useState(false)
  const [wipe, setWipe] = useState(false)
  const c = useCloud()
  const [handle, setHandleOpen] = useState(false)
  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--platter)' }}>
      <div className="row" style={{ height: 64, gap: 14 }}>
        <Avatar name={s.name} colour={s.colour} size={52} />
        <div className="grow"><div className="h2">{c.social?.handle ? '@' + c.social.handle : s.name || 'YOU'}</div><div className="small muted">Level {lv.level} · {lv.into}/{lv.need} XP</div></div>
        <Key size="sm" auto onClick={() => setEdit(true)}>EDIT</Key>
      </div>
      <div className="row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 14 }}>
        <div className="col grow" style={{ minWidth: 300, maxWidth: 560 }}>
          <AccountCard />
          <div className="row" style={{ gap: 8 }}>
            {[[String(s.streak.count), 'Day streak'], [String(rode.length), 'Wrecks rode'], [best ? best.toFixed(1) + 's' : '—', 'Best Wreck'], [String(s.bestEndless), 'Endless best']].map(([v, l]) =>
              <div key={l} className="card tight grow"><div className="h3 num">{v}</div><div style={{ fontSize: 11 }} className="muted">{l}</div></div>)}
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
            <div style={{ fontWeight: 700, marginTop: 6 }}>Replay every past Wreck, and the tag by your name.</div>
            <div className="small muted">A$2.99 a month, early price.</div>
          </button>
          <div className="card col" style={{ gap: 14 }}>
            <Eyebrow>SETTINGS</Eyebrow>
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Haptics</div><div className="small muted">Taps, notches and locks{s.feltTap === false ? ' · not felt on this device' : ''}</div></div><Toggle on={s.haptics} onChange={v => store.set({ haptics: v })} label="Haptics" /></div>
            {NATIVE && <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Beat pulse</div><div className="small muted">Feel both kicks in your hand. One thump means they're together</div></div><Toggle on={s.haptics && s.pulse} onChange={v => store.set(v ? { pulse: true, haptics: true } : { pulse: false })} label="Beat pulse" /></div>}
            {c.status === 'in' && <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Handle</div><div className="small muted">{c.social?.handle ? '@' + c.social.handle : 'Not set yet'}</div></div><Key size="sm" auto onClick={() => setHandleOpen(true)}>{c.social?.handle ? 'CHANGE' : 'PICK ONE'}</Key></div>}
            {c.status === 'in' && <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Show me on the Everyone board</div><div className="small muted">Off: only your friends see your Daily Wreck</div></div><Toggle on={!c.social?.hide} onChange={v => setHideGlobal(!v)} label="Show me on the Everyone board" /></div>}
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Sound check</div><div className="small muted">Lag {s.lagMs === null ? 'not measured' : Math.round(s.lagMs) + 'ms'}</div></div><Key size="sm" auto onClick={onSoundCheck}>REDO</Key></div>
            <div className="row"><div className="grow"><div style={{ fontWeight: 700 }}>Account</div><div className="small muted">{NATIVE ? 'Progress saves on this iPhone' : 'Progress saves in this browser for now'}</div></div><Key size="sm" auto disabled>SOON</Key></div>
            <button className="mono" style={{ color: 'var(--red)', textAlign: 'left', padding: '4px 0' }} onClick={() => { if (wipe) { store.reset(); location.reload() } else { setWipe(true); toast('Tap again to wipe everything saved here') } }}>{wipe ? 'TAP AGAIN TO WIPE' : NATIVE ? 'RESET THIS IPHONE' : 'RESET THIS BROWSER'}</button>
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
      {handle && <HandleSheet onClose={() => setHandleOpen(false)} />}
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
      <div className="small muted">{publicHost()}/@{name || 'you'} · 3 to 16 letters, numbers or _</div>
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
        {[['The RES tag by your name', 'On the board and with friends'], ['Every past Daily Wreck', 'Replay the archive, beat old scores'], ['Early member price, locked in', 'Keep it as long as you stay']].map(([t, d]) =>
          <div key={t} className="row" style={{ alignItems: 'flex-start' }}><span className="lime" style={{ marginTop: 2 }}>✓</span><div><div style={{ fontWeight: 700 }}>{t}</div><div className="small muted">{d}</div></div></div>)}
      </div>
      <div className="row" style={{ gap: 10, marginTop: 16 }}>
        <button className={'choice' + (!yearly ? ' sel' : '')} onClick={() => setYearly(false)}><div className="mono" style={{ fontSize: 10 }}>MONTHLY</div><div className="h2">A$2.99</div><div className="small">a month</div></button>
        <button className={'choice' + (yearly ? ' sel' : '')} onClick={() => setYearly(true)}><div className="mono" style={{ fontSize: 10 }}>YEARLY · SAVE 44%</div><div className="h2">A$19.99</div><div className="small">A$1.67 a month</div></button>
      </div>
      <div className="small muted" style={{ margin: '6px 0 12px' }}>The Daily Wreck and friends stay free for everyone.</div>
      <Key disabled>PAYMENTS OPEN SOON</Key>
      <button className="mono muted" style={{ padding: '12px 0 0', width: '100%' }} onClick={() => { toast("We'll tell you when it opens"); onClose() }}>TELL ME WHEN</button>
    </Sheet>
  )
}
