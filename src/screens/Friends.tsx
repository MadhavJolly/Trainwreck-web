import { useEffect, useState } from 'react'
import { Days } from '../game/core'
import { addFriend, blockUser, friendsList, inviteLink, removeFriend, respondFriend, shown, useCloud, type Friend } from '../game/cloud'
import { Avatar, Eyebrow, Key, Sheet, toast } from '../ui/bits'
import { share } from './Result'

/** Real friends: your code and invite link, requests to answer, and how everyone did on today's Wreck. */
export function Friends({ onSignIn, onBoard }: { onSignIn: () => void; onBoard: () => void }) {
  const c = useCloud()
  const day = Days.key()
  const [list, setList] = useState<Friend[] | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [open, setOpen] = useState<Friend | null>(null)

  useEffect(() => {
    if (c.status !== 'in') return
    let live = true
    const load = () => friendsList(day).then(l => { if (live) setList(l) })
    load(); const t = setInterval(load, 30000)
    return () => { live = false; clearInterval(t) }
  }, [c.status, c.friendsTick, day])

  if (c.status !== 'in') return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--label)' }}>
      <h1 className="h1" style={{ fontSize: 34, marginTop: 6 }}>FRIENDS</h1>
      <div className="card" style={{ marginTop: 14, maxWidth: 560 }}>
        <div style={{ fontWeight: 800, fontSize: 18 }}>Play the Wreck with your mates.</div>
        <div className="small muted" style={{ marginTop: 6 }}>Log in to get your friend code, add friends and see how they did on today's pair.</div>
        <div style={{ marginTop: 14 }}><Key tone="lime" onClick={onSignIn}>LOG IN OR SIGN UP</Key></div>
      </div>
    </div>
  )

  const myCode = c.social?.code
  const link = myCode ? inviteLink(myCode) : ''
  const incoming = list?.filter(f => f.status === 'incoming') ?? []
  const friends = list?.filter(f => f.status === 'friend') ?? []
  const outgoing = list?.filter(f => f.status === 'outgoing') ?? []

  const add = async () => {
    if (!code.trim()) return
    setBusy(true); setMsg(null)
    const r = await addFriend(code)
    setBusy(false); setMsg({ ok: r.ok, text: r.msg })
    if (r.ok) setCode('')
  }

  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--label)' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 6 }}>
        <h1 className="h1" style={{ fontSize: 34 }}>FRIENDS</h1>
        <span className="mono muted" style={{ fontSize: 11 }}>WRECK #{Days.dropNo()}</span>
      </div>

      <div className="row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 14 }}>
        <div className="col grow" style={{ minWidth: 300, maxWidth: 560, gap: 14 }}>
          {incoming.length > 0 && (
            <div className="card" style={{ borderColor: 'var(--lock)' }}>
              <Eyebrow c="var(--lock)">{incoming.length === 1 ? 'FRIEND REQUEST' : `${incoming.length} FRIEND REQUESTS`}</Eyebrow>
              {incoming.map(f => (
                <div key={f.id} className="row" style={{ padding: '10px 0', gap: 10 }}>
                  <Avatar name={shown(f).replace('@', '')} colour={f.colour || '#B8BAC0'} size={38} />
                  <div className="grow"><div style={{ fontWeight: 800 }}>{shown(f)}</div><div className="small muted">wants to be friends</div></div>
                  <Key size="sm" auto tone="bone" onClick={() => respondFriend(f.id, true).then(() => toast("You're friends now."))}>ACCEPT</Key>
                  <button className="text-btn" style={{ width: 'auto', padding: '0 6px' }} onClick={() => respondFriend(f.id, false)}>NO</button>
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <Eyebrow>TODAY'S WRECK</Eyebrow>
              <button className="mono" style={{ fontSize: 11, color: 'var(--lock)' }} onClick={onBoard}>FULL BOARD →</button>
            </div>
            {list === null && <div className="small muted" style={{ padding: '10px 0' }}>Loading your friends…</div>}
            {list !== null && friends.length === 0 && (
              <div style={{ padding: '10px 0' }}>
                <div style={{ fontWeight: 700 }}>No friends yet.</div>
                <div className="small muted" style={{ marginTop: 4 }}>Send your invite link. When they tap it and sign up, you're friends and you'll see each other's Wreck here every day.</div>
              </div>
            )}
            {friends.map(f => (
              <button key={f.id} className="row" style={{ width: '100%', padding: '10px 0', gap: 10, textAlign: 'left' }} onClick={() => setOpen(f)}>
                <Avatar name={shown(f).replace('@', '')} colour={f.colour || '#B8BAC0'} size={38} />
                <div className="grow">
                  <div style={{ fontWeight: 800 }}>{shown(f)}</div>
                  <div className="small muted">{f.rode ? `Rode it on try ${f.rode_on} of 3` : f.tries >= 3 ? `Wrecked · best ${f.best_held}/16` : f.tries ? `${f.tries} of 3 tries so far` : 'Not played yet'}{f.streak > 1 ? ` · ${f.streak} day streak` : ''}</div>
                </div>
                <div className="num" style={{ fontWeight: 800, color: f.rode ? 'var(--lock)' : f.tries >= 3 ? 'var(--red)' : 'var(--muted)' }}>{f.rode ? `${f.best_time!.toFixed(1)}s` : f.tries >= 3 ? 'WRECKED' : '–'}</div>
              </button>
            ))}
            {outgoing.length > 0 && <div className="small muted" style={{ marginTop: 8 }}>Waiting on {outgoing.map(shown).join(', ')}.</div>}
          </div>
        </div>

        <div className="col" style={{ width: 360, maxWidth: '100%', gap: 14 }}>
          <div className="card">
            <Eyebrow>YOUR INVITE</Eyebrow>
            <div className="row" style={{ marginTop: 8, gap: 10 }}>
              <div className="grow"><div className="small muted">Friend code</div><div className="num" style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: 28, letterSpacing: '0.08em' }}>{myCode ?? '……'}</div></div>
              {c.social?.handle && <div style={{ textAlign: 'right' }}><div className="small muted">or find</div><div style={{ fontWeight: 800 }}>@{c.social.handle}</div></div>}
            </div>
            <div style={{ marginTop: 12 }}><Key tone="lime" disabled={!myCode} onClick={() => share(`Add me on Trainwreck, the daily beatmatching game. Today's pair is waiting: ${link}`)}>SEND MY INVITE LINK</Key></div>
          </div>
          <div className="card">
            <Eyebrow>ADD A FRIEND</Eyebrow>
            <form onSubmit={e => { e.preventDefault(); add() }} className="col" style={{ gap: 8, marginTop: 8 }}>
              <input className="field" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="Their code or @handle" aria-label="Friend code or handle" value={code} onChange={e => setCode(e.target.value)} />
              <Key size="md" disabled={busy || !code.trim()} onClick={add}>{busy ? 'ONE SEC…' : 'ADD'}</Key>
            </form>
            {msg && <div className="small" style={{ marginTop: 8, color: msg.ok ? 'var(--lock)' : 'var(--red)' }}>{msg.text}</div>}
          </div>
        </div>
      </div>

      {open && (
        <Sheet onClose={() => setOpen(null)}>
          <div className="row" style={{ gap: 12 }}>
            <Avatar name={shown(open).replace('@', '')} colour={open.colour || '#B8BAC0'} size={52} />
            <div><h2 className="h2">{shown(open)}</h2><div className="small muted">{open.streak} day streak</div></div>
          </div>
          <FriendActions f={open} done={() => setOpen(null)} />
        </Sheet>
      )}
    </div>
  )
}

function FriendActions({ f, done }: { f: Friend; done: () => void }) {
  const [sure, setSure] = useState<'remove' | 'block' | null>(null)
  return (
    <div className="col" style={{ gap: 8, marginTop: 16 }}>
      <Key size="md" onClick={() => { if (sure !== 'remove') { setSure('remove'); return } removeFriend(f.id).then(() => { toast('Removed.'); done() }) }}>{sure === 'remove' ? 'TAP AGAIN TO REMOVE' : 'REMOVE FRIEND'}</Key>
      <Key size="md" onClick={() => { if (sure !== 'block') { setSure('block'); return } blockUser(f.id).then(() => { toast("Blocked. They can't add you again."); done() }) }}>{sure === 'block' ? 'TAP AGAIN TO BLOCK' : 'BLOCK'}</Key>
      <button className="text-btn" onClick={done}>CLOSE</button>
    </div>
  )
}
