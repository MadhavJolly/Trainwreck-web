import { useEffect, useState } from 'react'
import { signUp, logIn, sendReset, setNewPassword, signOut, useCloud, providers, signInWith, type Provider } from '../game/cloud'
import { Eyebrow, Key, Sheet, toast } from './bits'

type Mode = 'signup' | 'login' | 'reset'

/** Sign up, log in or reset a password. Google shows up once it's switched on in Supabase. */
export function AccountCard({ start = 'signup', fixed = false }: { start?: Mode; fixed?: boolean } = {}) {
  const c = useCloud()
  const [mode, setMode] = useState<Mode>(start)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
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
      <div className="small muted" style={{ marginTop: 4 }}>{c.error ?? 'Your streak and results follow you to any device you log in on.'}</div>
      <button className="text-btn" style={{ textAlign: 'left', width: 'auto', marginTop: 4 }} onClick={() => { if (!out) { setOut(true); setTimeout(() => setOut(false), 3000); return } signOut() }}>{out ? 'TAP AGAIN TO LOG OUT' : 'LOG OUT'}</button>
    </div>
  )

  const go = (m: Mode) => { setMode(m); setErr(null); setNote(null) }
  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr("That email doesn't look right."); return }
    if (mode !== 'reset' && pw.length < 8) { setErr('Passwords need at least 8 characters.'); return }
    setBusy(true); setErr(null); setNote(null)
    if (mode === 'signup') {
      const r = await signUp(email, pw)
      if (r.error) setErr(r.error)
      else if (r.confirm) { setNote(`Nearly there. We sent a link to ${email.trim()}. Tap it to confirm, then log in here.`); setMode('login') }
      else toast("You're in. Progress saved.")
    } else if (mode === 'login') {
      const r = await logIn(email, pw)
      if (r.error) setErr(r.error); else toast('Welcome back.')
    } else {
      const r = await sendReset(email)
      if (r.error) setErr(r.error); else setNote(`Check ${email.trim()} for a link to set a new password.`)
    }
    setBusy(false)
  }

  const social = ps.length > 0 && mode !== 'reset'
  return (
    <div className="card">
      {!fixed && <div className="seg" role="tablist" aria-label="Account">
        <button role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => go('signup')}>SIGN UP</button>
        <button role="tab" aria-selected={mode !== 'signup'} className={mode !== 'signup' ? 'on' : ''} onClick={() => go('login')}>LOG IN</button>
      </div>}
      <div className="small" style={{ marginTop: 12 }}>
        {mode === 'signup' ? 'Keep your streak on any device, get on the Daily board and add friends.' : mode === 'login' ? 'Welcome back. Your progress is waiting.' : "Forgot it? We'll email you a link to set a new one."}
      </div>

      {social && <>
        {ps.includes('google') && <div style={{ marginTop: 12 }}><Key size="md" tone="bone" onClick={async () => { const { error } = await signInWith('google'); if (error) setErr(error) }}><GoogleG />&nbsp;&nbsp;CONTINUE WITH GOOGLE</Key></div>}
        {ps.includes('apple') && <div style={{ marginTop: 8 }}><Key size="md" tone="bone" onClick={async () => { const { error } = await signInWith('apple'); if (error) setErr(error) }}>CONTINUE WITH APPLE</Key></div>}
        <div className="or-line"><span>OR WITH EMAIL</span></div>
      </>}

      <form onSubmit={e => { e.preventDefault(); submit() }} className="col" style={{ gap: 8, marginTop: social ? 0 : 12 }}>
        <input className="field" type="email" inputMode="email" autoComplete="email" placeholder="you@email.com" aria-label="Email" value={email} onChange={e => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <div style={{ position: 'relative' }}>
            <input className="field" type={show ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'Make a password (8+ characters)' : 'Password'} aria-label="Password" value={pw} onChange={e => setPw(e.target.value)} style={{ paddingRight: 70 }} />
            <button type="button" className="mono muted" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 6, top: 4, height: 44, padding: '0 10px', fontSize: 11 }}>{show ? 'HIDE' : 'SHOW'}</button>
          </div>
        )}
        <button type="submit" hidden />
        <div style={{ marginTop: 4 }}><Key size="md" tone={social ? undefined : 'bone'} disabled={busy} onClick={submit}>{busy ? 'ONE SEC…' : mode === 'signup' ? 'SIGN UP' : mode === 'login' ? 'LOG IN' : 'SEND RESET LINK'}</Key></div>
      </form>

      {err && <div className="small" style={{ color: 'var(--red)', marginTop: 8 }}>{err}</div>}
      {note && <div className="small" style={{ color: 'var(--lock)', marginTop: 8 }}>{note}</div>}
      {mode === 'login' && <button className="text-btn" onClick={() => go('reset')}>FORGOT PASSWORD?</button>}
      {mode === 'reset' && <button className="text-btn" onClick={() => go('login')}>BACK TO LOG IN</button>}
      {mode === 'signup' && <div className="small muted" style={{ marginTop: 8 }}>Anything you've already played moves into your account.</div>}
    </div>
  )
}

/** Opens by itself when someone arrives from a reset-password email. */
export function RecoverySheet() {
  const c = useCloud()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!c.recovering) return null
  const save = async () => {
    if (pw.length < 8) { setErr('Passwords need at least 8 characters.'); return }
    setBusy(true); const r = await setNewPassword(pw); setBusy(false)
    if (r.error) setErr(r.error); else toast('New password saved.')
  }
  return (
    <Sheet onClose={() => {}}>
      <h2 className="h2">SET A NEW PASSWORD</h2>
      <div className="small muted" style={{ marginTop: 6 }}>{c.email ? `For ${c.email}. Pick one you'll remember, then you're in.` : 'One sec, checking your link…'}</div>
      <form onSubmit={e => { e.preventDefault(); save() }}>
        <input className="field" style={{ marginTop: 14 }} type="password" autoComplete="new-password" autoFocus placeholder="New password (8+ characters)" aria-label="New password" value={pw} onChange={e => setPw(e.target.value)} />
      </form>
      {err && <div className="small" style={{ color: 'var(--red)', marginTop: 8 }}>{err}</div>}
      <div style={{ marginTop: 14 }}><Key tone="bone" disabled={busy || c.status !== 'in'} onClick={save}>{busy ? 'SAVING…' : 'SAVE PASSWORD'}</Key></div>
    </Sheet>
  )
}

function GoogleG() {
  return <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" style={{ verticalAlign: '-2px' }}><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" /><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" /></svg>
}
