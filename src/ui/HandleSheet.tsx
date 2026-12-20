import { useState } from 'react'
import { setHandle, useCloud } from '../game/cloud'
import { useSave } from '../game/store'
import { Eyebrow, Key, Sheet, toast } from './bits'

const suggest = (name: string) => name.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16)

/** Pick an @handle. It's how friends find you and how you show on the board. Shown once after logging in, and from You. */
export function HandleSheet({ onClose, first = false }: { onClose: () => void; first?: boolean }) {
  const s = useSave()
  const c = useCloud()
  const [h, setH] = useState(c.social?.handle ?? suggest(s.name))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    setBusy(true); setErr(null)
    const e = await setHandle(h)
    setBusy(false)
    if (e) setErr(e); else { toast(`You're @${h.toLowerCase()}.`); onClose() }
  }
  return (
    <Sheet onClose={first ? () => {} : onClose}>
      <Eyebrow c="var(--lock)">{first ? 'ONE LAST THING' : 'YOUR HANDLE'}</Eyebrow>
      <h2 className="h2" style={{ marginTop: 6 }}>PICK YOUR @HANDLE</h2>
      <div className="small muted" style={{ marginTop: 6 }}>It's how friends find you and how you show up on the Daily board. 3 to 16 letters, numbers or _.</div>
      <form onSubmit={e => { e.preventDefault(); save() }} style={{ position: 'relative', marginTop: 14 }}>
        <span style={{ position: 'absolute', left: 14, top: 13, fontWeight: 800, color: 'var(--muted)' }}>@</span>
        <input className="field" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={16} aria-label="Handle" value={h} onChange={e => setH(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} style={{ paddingLeft: 30 }} />
      </form>
      {err && <div className="small" style={{ color: 'var(--red)', marginTop: 8 }}>{err}</div>}
      <div style={{ marginTop: 14 }}><Key tone="lime" disabled={busy || h.length < 3} onClick={save}>{busy ? 'ONE SEC…' : 'THAT’S ME'}</Key></div>
      {first && <button className="text-btn" onClick={onClose}>LATER</button>}
    </Sheet>
  )
}
