import { useEffect, useState } from 'react'
import { sendCode, verifyCode, signOut, useCloud, providers, signInWith, type Provider } from '../game/cloud'
import { Eyebrow, Key, toast } from './bits'

/** Sign in with an emailed code. The link in the same email works too, when it opens in this browser. */
export function AccountCard() {
  const c = useCloud()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [out, setOut] = useState(false)
  const [ps, setPs] = useState<Provider[]>([])
  useEffect(() => { providers().then(setPs) }, [])
  if (c.status === 'off') return null

  if (c.status === 'in') return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Eyebrow c="var(--lock)">SAVED TO YOUR ACCOUNT</Eyebrow>
        <span className="mono muted" style={{ fontSize: 10 }}>{c.syncing ? 'SAVING…' : c.error ? 'OFFLINE' : 'UP TO DATE'}</span>
      </div>
      <div className="small" style={{ marginTop: 6, fontWeight: 700, wordBreak: 'break-all' }}>{c.email}</div>
      <div className="small muted" style={{ marginTop: 4 }}>{c.error ?? 'Your streak, XP and lessons follow you to any device you sign in on.'}</div>
      <button className="text-btn" style={{ textAlign: 'left', width: 'auto', marginTop: 4 }} onClick={() => { if (!out) { setOut(true); setTimeout(() => setOut(false), 3000); return } signOut() }}>{out ? 'TAP AGAIN TO SIGN OUT' : 'SIGN OUT'}</button>
    </div>
  )

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr("That email doesn't look right."); return }
    setBusy(true); setErr(null)
    const { error } = await sendCode(email)
    setBusy(false)
    if (error) setErr(error); else setSent(true)
  }
  const verify = async () => {
    setBusy(true); setErr(null)
    const { error } = await verifyCode(email, code)
    setBusy(false)
    if (error) setErr(error); else toast("You're in. Progress saved.")
  }

  return (
    <div className="card">
      <Eyebrow>SIGN UP OR SIGN IN</Eyebrow>
      {!sent ? <>
        <div className="small" style={{ marginTop: 6 }}>Same steps either way. Pop in your email, we send you a code, you're in. Your streak and XP then follow you to any device.</div>
        {ps.length > 0 && <div className="col" style={{ gap: 8, marginTop: 12 }}>
          {ps.includes('apple') && <Key size="md" tone="bone" onClick={async () => { const { error } = await signInWith('apple'); if (error) setErr(error) }}>CONTINUE WITH APPLE</Key>}
          {ps.includes('google') && <Key size="md" onClick={async () => { const { error } = await signInWith('google'); if (error) setErr(error) }}>CONTINUE WITH GOOGLE</Key>}
          <div className="mono muted" style={{ textAlign: 'center', fontSize: 10, marginTop: 2 }}>OR WITH EMAIL</div>
        </div>}
        <input className="field" style={{ marginTop: 12 }} type="email" inputMode="email" autoComplete="email" placeholder="you@email.com" aria-label="Email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
        <div style={{ marginTop: 10 }}><Key size="md" tone={ps.length ? undefined : 'bone'} disabled={busy} onClick={send}>{busy ? 'SENDING…' : 'SEND ME A CODE'}</Key></div>
      </> : <>
        <div className="small" style={{ marginTop: 6 }}>We sent a code to <b>{email}</b>. Type it here, or tap the link in the email.</div>
        <input className="field num" style={{ marginTop: 12, letterSpacing: '0.3em', textAlign: 'center' }} inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder="000000" aria-label="Code from the email" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter') verify() }} />
        <div style={{ marginTop: 10 }}><Key size="md" tone="bone" disabled={busy || code.length < 6} onClick={verify}>{busy ? 'CHECKING…' : 'SIGN IN'}</Key></div>
        <button className="text-btn" onClick={() => { setSent(false); setCode(''); setErr(null) }}>USE A DIFFERENT EMAIL</button>
      </>}
      {err && <div className="small" style={{ color: 'var(--red)', marginTop: 8 }}>{err}</div>}
      <div className="small muted" style={{ marginTop: 8 }}>No password. Anything you've already played moves into your account.</div>
    </div>
  )
}
