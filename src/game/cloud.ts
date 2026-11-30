import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { store, weekKey, type Save } from './store'
import type { Run } from './core'

/**
 * Accounts and cloud saves (Supabase). With no keys set the game runs exactly as before, saved on the device only.
 * Sign up and log in with email and password, or Google once it's switched on in Supabase.
 */
const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const sb: SupabaseClient | null = URL && KEY ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null

type CloudState = { status: 'off' | 'out' | 'in'; email: string | null; syncing: boolean; lastSync: number | null; error: string | null; recovering: boolean }
let state: CloudState = { status: sb ? 'out' : 'off', email: null, syncing: false, lastSync: null, error: null, recovering: false }
const subs = new Set<() => void>()
function set(p: Partial<CloudState>) { state = { ...state, ...p }; subs.forEach(f => f()) }
export function useCloud() { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state) }

let userId: string | null = null
let pulling = false
let pushTimer: ReturnType<typeof setTimeout> | null = null
let pushedRunTs = 0

/** Call once at start. Restores a session, finishes a link sign-in, and keeps the cloud copy in step with the device. */
export function startCloud() {
  if (!sb) return
  sb.auth.getSession().then(({ data }) => onSession(data.session))
  sb.auth.onAuthStateChange((e, session) => { if (e === 'PASSWORD_RECOVERY') set({ recovering: true }); onSession(session) })
  store.subscribe(() => { if (userId && !pulling) schedulePush() })
  window.addEventListener('online', () => { if (userId) schedulePush(0) })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && userId) push() })
}

async function onSession(session: Session | null) {
  const id = session?.user.id ?? null
  if (id === userId) return
  userId = id
  if (!id) { set({ status: 'out', email: null }); return }
  set({ status: 'in', email: session!.user.email ?? null })
  // tidy the ?code= a sign-in link leaves behind
  if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash)
  await pull()
}

const back = () => location.origin + location.pathname

export async function signUp(email: string, password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.', confirm: false }
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: back() } })
  if (error) return { error: friendly(error.message), confirm: false }
  // Supabase hides existing accounts: it answers "ok" but the user comes back with no identities
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { error: 'There is already an account with that email. Log in, or tap Forgot password to set one.', confirm: false }
  // no session back means Supabase wants the email confirmed first
  return { error: null, confirm: !data.session }
}

export async function logIn(email: string, password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  return { error: error ? friendly(error.message) : null }
}

export async function sendReset(email: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: back() })
  return { error: error ? friendly(error.message) : null }
}

export async function setNewPassword(password: string) {
  if (!sb) return { error: 'Accounts are not switched on yet.' }
  const { error } = await sb.auth.updateUser({ password })
  if (!error) set({ recovering: false })
  return { error: error ? friendly(error.message) : null }
}

export type Provider = 'apple' | 'google'
let providerCache: Provider[] | null = null
/** Which one-tap sign-ins are switched on in Supabase. Buttons only show for these. */
export async function providers(): Promise<Provider[]> {
  if (!URL || !KEY) return []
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
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } })
  return { error: error ? friendly(error.message) : null }
}

export async function signOut() {
  if (!sb) return
  await push()
  await sb.auth.signOut()
}

function friendly(m: string) {
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Try again, or reset your password."
  if (/email not confirmed/i.test(m)) return 'Confirm your email first. The link is in your inbox.'
  if (/already registered|already exists/i.test(m)) return 'There is already an account with that email. Log in instead.'
  if (/password should be|at least/i.test(m)) return 'Passwords need at least 8 characters.'
  if (/rate|seconds/i.test(m)) return 'Too many tries. Give it a minute and try again.'
  if (/expired|invalid/i.test(m)) return 'That link has expired. Ask for a new one.'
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
    league: Math.max(a.league ?? 0, b.league ?? 0),
    leagueLast: a.leagueLast ?? b.leagueLast,
  }
}

async function pull() {
  if (!sb || !userId) return
  set({ syncing: true, error: null })
  pulling = true
  try {
    const { data, error } = await sb.from('profiles').select('save').eq('id', userId).maybeSingle()
    if (error) throw error
    const local = store.get()
    if (data?.save) {
      const remote = { ...local, ...(data.save as Save) }
      store.set(local.onboarded ? merge(local, remote) : remote)
    }
  } catch (e: any) { set({ error: 'Could not reach your save. Playing offline for now.' }); console.warn(e) }
  finally { pulling = false; set({ syncing: false }) }
  await push()
}

function schedulePush(ms = 1500) {
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(push, ms)
}

async function push() {
  if (!sb || !userId) return
  if (pushTimer) { clearTimeout(pushTimer); pushTimer = null }
  const s = store.get()
  const wk = weekKey()
  set({ syncing: true })
  try {
    const { error } = await sb.from('profiles').upsert({
      id: userId, name: s.name || null, colour: s.colour, xp: s.xp, level: s.level, streak: s.streak.count,
      best_endless: s.bestEndless, league: s.league ?? 0, week_key: wk, week_xp: s.week.key === wk ? s.week.xp : 0,
      save: s, updated_at: new Date().toISOString(),
    })
    if (error) throw error
    const fresh = s.runs.filter(r => r.ts > pushedRunTs)
    if (fresh.length) {
      const rows = fresh.map(r => ({ user_id: userId, ts: r.ts, day: r.day, mode: r.mode, seed: r.seed, lock_s: r.lock, held: r.held, time_s: r.time, grade: r.grade, score: r.score ?? r.pts, mixes: r.mixes ?? null, try_no: r.tryNo ?? null, lesson_id: r.lessonId ?? null, passed: r.passed ?? null, run: r }))
      const { error: e2 } = await sb.from('runs').upsert(rows, { onConflict: 'user_id,ts', ignoreDuplicates: true })
      if (e2) throw e2
      pushedRunTs = Math.max(...fresh.map(r => r.ts))
    }
    set({ syncing: false, lastSync: Date.now(), error: null })
  } catch (e: any) { set({ syncing: false, error: navigator.onLine ? 'Could not save to your account. Retrying.' : null }); console.warn(e); if (navigator.onLine) schedulePush(15000) }
}

export type RealPlayer = { id: string; name: string | null; colour: string; xp: number; streak: number }

/** Signed-in players in your league this week. Empty when signed out or offline. */
export async function leaguePlayers(league: number): Promise<RealPlayer[]> {
  if (!sb || !userId) return []
  const { data, error } = await sb.rpc('league_table', { p_league: league, p_week: weekKey() })
  if (error || !data) return []
  return (data as any[]).map(p => ({ id: p.id, name: p.name, colour: p.colour, xp: p.week_xp, streak: p.streak }))
}
