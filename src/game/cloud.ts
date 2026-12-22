import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { store, weekKey, type Save } from './store'
import type { Run } from './core'
import { NATIVE, publicUrl } from './platform'

/**
 * Accounts and cloud saves (Supabase). With no keys set the game runs exactly as before, saved on the device only.
 * Sign up and log in with email and password, or Google once it's switched on in Supabase.
 */
const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
// Read what an email link brought back before anything else touches the address bar.
// Implicit flow: the link carries the session itself, so it works in whatever browser the email app opens.
const arrival = (() => {
  const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search)
  const desc = h.get('error_description') ?? q.get('error_description')
  const code = h.get('error_code') ?? q.get('error_code')
  return { error: desc ? linkError(code, desc) : null, type: h.get('type'), auth: h.has('access_token') || !!desc }
})()
/** True while the address bar holds a sign-in link's tokens. The router leaves the hash alone until it's read. */
export const arrivedFromEmail = arrival.auth

export const sb: SupabaseClient | null = URL && KEY ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' } }) : null

export type Social = { handle: string | null; code: string | null; hide: boolean }
type CloudState = { status: 'off' | 'out' | 'in'; email: string | null; syncing: boolean; lastSync: number | null; error: string | null; recovering: boolean; notice: string | null; social: Social | null; friendsTick: number }
let state: CloudState = { status: sb ? 'out' : 'off', email: null, syncing: false, lastSync: null, error: null, recovering: arrival.type === 'recovery', notice: arrival.error, social: null, friendsTick: 0 }
const subs = new Set<() => void>()
function set(p: Partial<CloudState>) { state = { ...state, ...p }; subs.forEach(f => f()) }
export function useCloud() { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state) }

let userId: string | null = null
let pulling = false
let pulled = false            // never push before the cloud copy has been read: an offline push would overwrite it
let pushTimer: ReturnType<typeof setTimeout> | null = null
let pushing: Promise<void> | null = null
const RUNS_KEY = 'trainwreck.pushedRuns'
const pushedRunTs = () => { try { return Number(JSON.parse(localStorage.getItem(RUNS_KEY) || '{}')[userId ?? ''] || 0) } catch { return 0 } }
const setPushedRunTs = (ts: number) => { try { const m = JSON.parse(localStorage.getItem(RUNS_KEY) || '{}'); m[userId ?? ''] = ts; localStorage.setItem(RUNS_KEY, JSON.stringify(m)) } catch { /* private mode */ } }
export function clearNotice() { set({ notice: null }) }

/** Call once at start. Restores a session, finishes a link sign-in, and keeps the cloud copy in step with the device. */
export function startCloud() {
  if (!sb) return
  sb.auth.getSession().then(({ data, error }) => {
    if (error && !state.notice) set({ notice: linkError(null, error.message) })
    // a reset link that didn't produce a session (expired or used) can't set a password: say so instead
    if (state.recovering && !data.session) set({ recovering: false, notice: state.notice ?? 'That reset link has expired. Ask for a new one from Log in.' })
    onSession(data.session)
    if (arrival.type === 'signup' && data.session) set({ notice: "Email confirmed. You're in." })
    // leave no tokens or error text sitting in the address bar
    if (/access_token|error_description/.test(location.hash) || /error_description/.test(location.search)) history.replaceState(null, '', location.pathname + '#you')
  })
  sb.auth.onAuthStateChange((e, session) => { if (e === 'PASSWORD_RECOVERY') set({ recovering: true }); setTimeout(() => onSession(session), 0) })
  store.subscribe(() => { if (userId && pulled && !pulling) schedulePush() })
  window.addEventListener('online', () => { if (userId) { if (pulled) schedulePush(0); else pull() } })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && userId) push() })
}

async function onSession(session: Session | null) {
  const id = session?.user.id ?? null
  if (id === userId) return
  userId = id
  pulled = false
  if (!id) { set({ status: 'out', email: null, error: null, recovering: false, social: null }); return }
  set({ status: 'in', email: session!.user.email ?? null })
  await pull()
  await loadSocial()
  await usePendingInvite()
}

const back = publicUrl

export async function signUp(email: string, password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.', confirm: false }
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: back() } })
  if (error) return { error: friendly(error), confirm: false }
  // Supabase hides existing accounts: it answers "ok" but the user comes back with no identities
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { error: 'There is already an account with that email. Log in, or tap Forgot password to set one.', confirm: false }
  // no session back means Supabase wants the email confirmed first
  return { error: null, confirm: !data.session }
}

export async function logIn(email: string, password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  return { error: error ? friendly(error) : null }
}

export async function sendReset(email: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: back() })
  return { error: error ? friendly(error) : null }
}

export async function setNewPassword(password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.updateUser({ password })
  if (!error) set({ recovering: false })
  return { error: error ? friendly(error) : null }
}

export type Provider = 'apple' | 'google'
let providerCache: Provider[] | null = null
/** Which one-tap sign-ins are switched on in Supabase. Buttons only show for these. */
export async function providers(): Promise<Provider[]> {
  // Google won't sign in inside an app's web view, and Apple wants its own button beside it: email only in the app for now
  if (!URL || !KEY || NATIVE) return []
  if (providerCache) return providerCache
  try {
    const r = await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: KEY } })
    const j = await r.json()
    providerCache = (['apple', 'google'] as Provider[]).filter(p => j?.external?.[p])
  } catch { providerCache = [] }
  return providerCache
}

export async function signInWith(provider: Provider) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: publicUrl() } })
  return { error: error ? friendly(error) : null }
}

export async function signOut() {
  if (!sb) return
  await push()
  pulled = false
  await sb.auth.signOut()
  // the next person on this device starts clean, so their account never picks up yours
  const s = store.get()
  store.reset()
  store.set({ onboarded: true, lagMs: s.lagMs, feltTap: s.feltTap, haptics: s.haptics, pulse: s.pulse })
}

function linkError(code: string | null, desc: string) {
  if (code === 'otp_expired' || /expired|invalid/i.test(desc)) return 'That email link has expired or was already used. Log in, or ask for a new one.'
  return desc.replace(/\+/g, ' ')
}

type AuthErr = { message: string; code?: string; status?: number }
function friendly(e: AuthErr | string) {
  const m = typeof e === 'string' ? e : e.message
  const code = typeof e === 'string' ? undefined : e.code
  if (code === 'email_address_invalid' || /email address .* is invalid/i.test(m)) return "That email address doesn't look real. Check it and try again."
  if (code === 'email_address_not_authorized') return "We can't send email to that address yet. Try again later, or use Google."
  if (code === 'over_email_send_rate_limit' || /email rate limit/i.test(m)) return 'Too many emails sent in the last hour. Try again a bit later.'
  if (code === 'weak_password') return 'Pick a stronger password: 8+ characters, not something common.'
  if (code === 'same_password') return "That's your current password. Pick a new one."
  if (code === 'user_already_exists' || code === 'email_exists') return 'There is already an account with that email. Log in instead.'
  if (code === 'email_not_confirmed') return 'Confirm your email first. The link is in your inbox.'
  if (/error sending/i.test(m)) return "We couldn't send the email just now. Try again in a minute."
  if (/failed to fetch|network/i.test(m)) return "Can't reach the server. Check your connection."
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Try again, or reset your password."
  if (/email not confirmed/i.test(m)) return 'Confirm your email first. The link is in your inbox.'
  if (/already registered|already exists/i.test(m)) return 'There is already an account with that email. Log in instead.'
  if (/password should be|at least/i.test(m)) return 'Passwords need at least 8 characters.'
  if (/rate|seconds/i.test(m)) return 'Too many tries. Give it a minute and try again.'
  if (/otp_expired|link is invalid|has expired/i.test(m)) return 'That link has expired. Ask for a new one.'
  return m
}

/** Device and cloud copies combined so nothing is lost: every run, every passed lesson, the best of each record. */
export function merge(a: Save, b: Save): Save {
  const runs = new Map<number, Run>()
  ;[...a.runs, ...b.runs].forEach(r => runs.set(r.ts, r))
  const skills: Record<string, number> = { ...b.skills }
  Object.entries(a.skills).forEach(([k, v]) => { skills[k] = skills[k] ? Math.min(skills[k], v) : v })
  const later = (x: string, y: string) => (x >= y ? x : y)
  const streak = a.streak.last === b.streak.last ? { last: a.streak.last, count: Math.max(a.streak.count, b.streak.count) } : later(a.streak.last, b.streak.last) === a.streak.last ? a.streak : b.streak
  const week = a.week.key === b.week.key ? { key: a.week.key, xp: Math.max(a.week.xp, b.week.xp) } : later(a.week.key, b.week.key) === a.week.key ? a.week : b.week
  const newToday = a.newToday.day === b.newToday.day ? { day: a.newToday.day, ids: [...new Set([...a.newToday.ids, ...b.newToday.ids])] } : later(a.newToday.day, b.newToday.day) === a.newToday.day ? a.newToday : b.newToday
  const id = a.onboarded ? a : b
  return {
    ...b, ...a,
    onboarded: a.onboarded || b.onboarded,
    name: id.name || a.name || b.name, colour: id.colour,
    runs: [...runs.values()].sort((x, y) => x.ts - y.ts).slice(-400),
    passed: [...new Set([...a.passed, ...b.passed])],
    skills, streak, week, newToday,
    xp: Math.max(a.xp, b.xp), level: id.level,
    bestEndless: Math.max(a.bestEndless, b.bestEndless), bestHeat: Math.max(a.bestHeat ?? 0, b.bestHeat ?? 0),
    bestLesson: { ...b.bestLesson, ...a.bestLesson },
    // the league follows whichever copy has seen the latest week settle, so a drop isn't undone
    league: (later(a.week.key, b.week.key) === a.week.key ? a.league : b.league) ?? 0,
    leagueLast: (a.leagueLast?.key ?? '') >= (b.leagueLast?.key ?? '') ? a.leagueLast : b.leagueLast,
  }
}

async function pull() {
  if (!sb || !userId) return
  const me = userId
  set({ syncing: true, error: null })
  pulling = true
  try {
    const { data, error } = await sb.from('profiles').select('save').eq('id', me).maybeSingle()
    if (error) throw error
    if (me !== userId) return
    const local = store.get()
    const remote = data?.save && Object.keys(data.save).length ? { ...local, ...(data.save as Save) } : null
    if (remote) {
      // this device's save belongs to someone else: take the account's, don't blend two people
      const foreign = local.owner && local.owner !== me
      store.set({ ...(foreign || !local.onboarded ? remote : merge(local, remote)), owner: me })
    } else if (local.owner && local.owner !== me) {
      // a brand-new account on a device someone else used: start them clean
      const s = store.get(); store.reset(); store.set({ onboarded: true, lagMs: s.lagMs, feltTap: s.feltTap, haptics: s.haptics, pulse: s.pulse, owner: me })
    } else {
      store.set({ owner: me })
    }
    pulled = true
  } catch (e: any) { set({ error: 'Could not reach your save. Playing offline for now.' }); console.warn(e) }
  finally { pulling = false; set({ syncing: false }) }
  if (pulled) await push()
  else setTimeout(() => { if (userId === me && !pulled) pull() }, 20000)
}

function schedulePush(ms = 1500) {
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(push, ms)
}

async function push(): Promise<void> {
  if (!sb || !userId || !pulled) return
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null }
  if (pushing) { await pushing; schedulePush(0); return }
  pushing = pushNow().finally(() => { pushing = null })
  return pushing
}

async function pushNow() {
  const me = userId!
  const s = store.get()
  if (s.owner && s.owner !== me) return
  const wk = weekKey()
  set({ syncing: true })
  try {
    const { error } = await sb!.from('profiles').upsert({
      id: me, name: s.name || null, colour: s.colour, xp: s.xp, level: s.level, streak: s.streak.count,
      best_endless: s.bestEndless, league: s.league ?? 0, week_key: wk, week_xp: s.week.key === wk ? s.week.xp : 0,
      save: s, updated_at: new Date().toISOString(),
    })
    if (error) throw error
    const since = pushedRunTs()
    const fresh = s.runs.filter(r => r.ts > since)
    for (let i = 0; i < fresh.length; i += 100) {
      const rows = fresh.slice(i, i + 100).map(r => ({ user_id: me, ts: r.ts, day: r.day, mode: r.mode, seed: r.seed, lock_s: r.lock, held: r.held, time_s: r.time, grade: r.grade, score: r.score ?? r.pts, mixes: r.mixes ?? null, try_no: r.tryNo ?? null, lesson_id: r.lessonId ?? null, passed: r.passed ?? null, run: r }))
      const { error: e2 } = await sb!.from('runs').upsert(rows, { onConflict: 'user_id,ts', ignoreDuplicates: true })
      if (e2) throw e2
    }
    if (fresh.length) setPushedRunTs(Math.max(...fresh.map(r => r.ts)))
    set({ syncing: false, lastSync: Date.now(), error: null })
  } catch (e: any) {
    console.warn(e)
    set({ syncing: false, error: navigator.onLine ? 'Could not save to your account. Retrying.' : 'Offline. Saving when you are back.' })
    if (navigator.onLine) schedulePush(15000)
  }
}

export type RealPlayer = { id: string; name: string | null; colour: string; xp: number; streak: number }

/** Signed-in players in your league this week. Empty when signed out or offline. */
export async function leaguePlayers(league: number): Promise<RealPlayer[]> {
  if (!sb || !userId) return []
  const { data, error } = await sb.rpc('league_table', { p_league: league, p_week: weekKey() })
  if (error || !data) return []
  return (data as any[]).map(p => ({ id: p.id, name: p.name, colour: p.colour, xp: p.week_xp, streak: p.streak }))
}

export type BoardRow = { id: string; handle: string | null; name: string | null; colour: string | null; tries: number; rode: boolean; rode_on: number | null; best_lock: number | null; best_held: number; you: boolean }
export const shown = (r: { handle: string | null; name: string | null }) => r.handle ? '@' + r.handle : (r.name || 'player')

/** The Daily Wreck board for a day: everyone (anyone can look, logged in or not) or just you and your friends. */
export async function dailyBoard(day: string, scope: 'all' | 'friends' = 'all'): Promise<BoardRow[] | null> {
  if (!sb || (scope === 'friends' && !userId)) return null
  const { data, error } = await sb.rpc('daily_board', { p_day: day, p_scope: scope })
  if (error || !data) return null
  return data as BoardRow[]
}

export type Summary = { played: number; rode: number; fastest: number | null }
export async function dailySummary(day: string): Promise<Summary | null> {
  if (!sb) return null
  const { data, error } = await sb.rpc('daily_summary', { p_day: day })
  if (error || !data?.[0]) return null
  return data[0] as Summary
}

/** Upload anything waiting right now, so a board opened straight after a run includes it. */
export async function flush() { if (userId && pulled) await push() }

// ------------------------------------------------------------------ friends

export async function loadSocial() {
  if (!sb || !userId) return
  const { data } = await sb.rpc('my_social')
  const r = data?.[0]
  set({ social: { handle: r?.handle ?? null, code: r?.friend_code ?? null, hide: !!r?.hide_global } })
}

export async function setHandle(h: string): Promise<string | null> {
  if (!sb || !userId) return 'Log in first.'
  await flush()
  const { data, error } = await sb.rpc('set_handle', { p_handle: h })
  if (error) return friendly(error)
  if (data !== 'ok') return data as string
  await loadSocial()
  return null
}

export async function setHideGlobal(hide: boolean) {
  if (!sb || !userId) return
  await flush()
  await sb.from('profiles').update({ hide_global: hide }).eq('id', userId)
  await loadSocial()
}

const ADD_MSG: Record<string, string> = { sent: 'Request sent. They show up once they accept.', accepted: "You're friends now.", already: "You're already friends.", pending: 'Request already sent. Waiting on them.' }
export async function addFriend(code: string): Promise<{ ok: boolean; msg: string }> {
  if (!sb || !userId) return { ok: false, msg: 'Log in first.' }
  await flush()
  const { data, error } = await sb.rpc('add_friend', { p_code: code.trim() })
  if (error) return { ok: false, msg: friendly(error) }
  const ok = data in ADD_MSG
  if (ok) set({ friendsTick: state.friendsTick + 1 })
  return { ok, msg: ADD_MSG[data] ?? (data as string) }
}

async function call(fn: string, args: Record<string, unknown>) {
  if (!sb || !userId) return
  await sb.rpc(fn, args)
  set({ friendsTick: state.friendsTick + 1 })
}
export const respondFriend = (id: string, accept: boolean) => call('respond_friend', { p_other: id, p_accept: accept })
export const removeFriend = (id: string) => call('remove_friend', { p_other: id })
export const blockUser = (id: string) => call('block_user', { p_other: id })

export type Friend = { id: string; handle: string | null; name: string | null; colour: string | null; status: 'friend' | 'incoming' | 'outgoing'; streak: number; tries: number; rode: boolean; rode_on: number | null; best_time: number | null; best_held: number | null }
export async function friendsList(day: string): Promise<Friend[] | null> {
  if (!sb || !userId) return null
  const { data, error } = await sb.rpc('friends_list', { p_day: day })
  if (error || !data) return null
  return data as Friend[]
}

/** An invite link (?add=CODE) is kept until someone is logged in, then used once. */
const INVITE_KEY = 'tw.invite'
export function captureInvite() {
  const code = new URLSearchParams(location.search).get('add')
  if (!code) return null
  try { localStorage.setItem(INVITE_KEY, code) } catch { /* private mode */ }
  const q = new URLSearchParams(location.search); q.delete('add')
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash)
  return code
}
export function pendingInvite() { try { return localStorage.getItem(INVITE_KEY) } catch { return null } }
async function usePendingInvite() {
  const code = pendingInvite()
  if (!code) return
  try { localStorage.removeItem(INVITE_KEY) } catch { /* ignore */ }
  const r = await addFriend(code)
  set({ notice: r.msg === "That's your own code." ? null : r.msg })
}
export const inviteLink = (code: string) => `${publicUrl()}?add=${code}`
