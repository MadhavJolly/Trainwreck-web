import { useEffect, useState, type ReactNode, type CSSProperties } from 'react'
import logoLine from '../logo_line.html?raw'
import logoStack from '../logo_stack.html?raw'
import markSvg from '../mark.html?raw'
import { haptics } from '../game/haptics'
import { engine } from '../game/engine'

type KeyProps = {
  children: ReactNode; onClick?: () => void; tone?: 'lime' | 'dark' | 'bone' | 'red'; size?: 'sm' | 'md' | 'lg'
  disabled?: boolean; auto?: boolean; style?: CSSProperties; title?: string; className?: string
}
/** The one control: a key on a lip. Lime is the single thing to do on a screen. */
export function Key({ children, onClick, tone = 'dark', size, disabled, auto, style, title, className }: KeyProps) {
  const cls = ['key', tone !== 'dark' && tone, size, auto && 'auto', className].filter(Boolean).join(' ')
  return (
    <button className={cls} disabled={disabled} style={style} title={title}
      onClick={() => { if (disabled) return; haptics.tick(); engine.play('click_' + Math.floor(Math.random() * 3), 0.18); onClick?.() }}>
      {children}
    </button>
  )
}

export function Logo({ stacked = false, size }: { stacked?: boolean; size?: number }) {
  const html = stacked ? logoStack : logoLine
  return <div aria-label="Trainwreck" role="img" style={size ? { transform: `scale(${size})`, transformOrigin: 'left center' } : undefined} dangerouslySetInnerHTML={{ __html: html }} />
}
export function Mark({ size = 1 }: { size?: number }) {
  return <div aria-hidden style={{ transform: `scale(${size})`, display: 'inline-block' }} dangerouslySetInnerHTML={{ __html: markSvg }} />
}

export function Vinyl({ size, label, children, rot, spin }: { size: number; label: string; children?: ReactNode; rot?: number; spin?: boolean }) {
  return (
    <div className={'vinyl' + (spin ? ' spin' : '')} style={{ width: size, height: size, transform: rot !== undefined ? `rotate(${rot}deg)` : undefined }}>
      <div className="mark" />
      <div className="lab" style={{ width: size * 0.4, height: size * 0.4, background: label }}>{children}</div>
    </div>
  )
}

export function Avatar({ name, colour, size = 36 }: { name: string; colour: string; size?: number }) {
  return <div className="avatar" style={{ background: colour, width: size, height: size, fontSize: size * 0.4 }}>{(name || '?').slice(0, 1).toUpperCase()}</div>
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={'toggle' + (on ? ' on' : '')} onClick={() => { onChange(!on); haptics.tick() }} />
}

export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return <div className="scrim" onClick={onClose}><div className="sheet fade-in" role="dialog" onClick={e => e.stopPropagation()}>{children}</div></div>
}

let toastSet: ((s: string) => void) | null = null
let pendingToast: string | null = null
/** Shows a short message. Messages sent before the toaster mounts wait for it. Longer ones stay up longer. */
export function toast(s: string) { if (toastSet) toastSet(s); else pendingToast = s }
export function Toaster() {
  const [t, setT] = useState('')
  useEffect(() => {
    let timer = 0
    toastSet = (s) => { setT(s); window.clearTimeout(timer); timer = window.setTimeout(() => setT(''), Math.max(2200, s.length * 60)) }
    if (pendingToast) { toastSet(pendingToast); pendingToast = null }
    return () => { toastSet = null; window.clearTimeout(timer) }
  }, [])
  return t ? <div className="toast fade-in" role="status">{t}</div> : null
}

export const Eyebrow = ({ children, c }: { children: ReactNode; c?: string }) => <div className="mono" style={{ color: c ?? 'var(--muted)' }}>{children}</div>

export const Icon = {
  play: (c: string) => <svg width="22" height="22" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill={c} /></svg>,
  learn: (c: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h10" /></svg>,
  club: (c: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.4" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4z" /></svg>,
  you: (c: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" /></svg>,
  flame: <svg width="13" height="15" viewBox="0 0 13 15"><path d="M6.5 0C7 3 11 5 11 9.2A4.5 4.5 0 0 1 2 9.2C2 7 3.3 5.8 4 4.6 4.4 6 5 6.6 5.8 6.8 5.4 4.2 5.8 2 6.5 0z" fill="#D9FF4A" /></svg>,
  phones: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#A9A6B0" strokeWidth="2.6"><path d="M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H4zM17 15h3v5h-3z" /></svg>,
  tick: <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3L12.5 5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  cross: <svg width="12" height="12" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>,
  league: (c: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 20h8" /></svg>,
  padlock: <svg width="14" height="16" viewBox="0 0 18 20"><rect x="2" y="8" width="14" height="11" rx="3" fill="#5E5B66" /><path d="M5 8V6a4 4 0 0 1 8 0v2" stroke="#5E5B66" strokeWidth="2.4" fill="none" /></svg>,
  clock: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="6.2" /><path d="M8 4.5V8l2.4 1.6" strokeLinecap="round" /></svg>,
  up: <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 2l4.5 6h-9z" fill="currentColor" /></svg>,
  down: <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 10L1.5 4h9z" fill="currentColor" /></svg>,
  flameSmall: <svg width="10" height="12" viewBox="0 0 13 15"><path d="M6.5 0C7 3 11 5 11 9.2A4.5 4.5 0 0 1 2 9.2C2 7 3.3 5.8 4 4.6 4.4 6 5 6.6 5.8 6.8 5.4 4.2 5.8 2 6.5 0z" fill="#FF5B1F" /></svg>,
  fire: <svg width="18" height="21" viewBox="0 0 13 15"><path d="M6.5 0C7 3 11 5 11 9.2A4.5 4.5 0 0 1 2 9.2C2 7 3.3 5.8 4 4.6 4.4 6 5 6.6 5.8 6.8 5.4 4.2 5.8 2 6.5 0z" fill="currentColor" /></svg>,
  bolt: <svg width="16" height="20" viewBox="0 0 16 20"><path d="M9.5 0L1 11.5h6L5.5 20 15 7.5H9z" fill="currentColor" /></svg>,
  close: <svg width="18" height="18" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>,
}

export const BEAT_COLOURS = ['var(--lock)', 'var(--vu)', 'var(--red)']
