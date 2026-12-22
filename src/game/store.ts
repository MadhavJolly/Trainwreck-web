// Everything saved, in this browser only for now. Accounts come with the backend.
import { useSyncExternalStore } from 'react'
import { Days, DailyWreck, type Run, type Track } from './core'

export const LEARNING_CRATE = new Set(['t09', 'h03', 'h01', 't05', 't02', 'h02', 't06', 'h05', 'm03', 'm31', 'x13', 'x24', 'x17', 'x07', 'x08', 'x31', 'm13', 'm29', 'x01', 'n16'])
export const FREE_LESSONS_A_DAY = 3
export const AVATAR_COLOURS = ['#FF8AD0', '#FFC93D', '#D9FF4A', '#FF5B1F', '#B8BAC0', '#7FD4FF']

export type Save = {
  onboarded: boolean
  name: string
  colour: string
  level: 0 | 1 | 2
  lagMs: number | null
  feltTap: boolean | null
  haptics: boolean
  /** The beat pulse in the iPhone app. */
  pulse: boolean
  runs: Run[]
  passed: number[]
  newToday: { day: string; ids: number[] }
  skills: Record<string, number>
  streak: { count: number; last: string }
  xp: number
  bestEndless: number
  earsDay: string
  bestLesson: Record<number, number>
  bestHeat: number
  week: { key: string; xp: number }
  league: number
  leagueLast: { key: string; rank: number; moved: -1 | 0 | 1; tier: number } | null
  /** The account this device's save belongs to, once someone has logged in. */
  owner?: string
}

const KEY = 'trainwreck.v1'
const fresh = (): Save => ({
  onboarded: false, name: '', colour: AVATAR_COLOURS[0], level: 0, lagMs: null, feltTap: null, haptics: true, pulse: true,
  runs: [], passed: [], newToday: { day: '', ids: [] }, skills: {}, streak: { count: 0, last: '' }, xp: 0, bestEndless: 0, earsDay: '', bestLesson: {}, bestHeat: 0,
  week: { key: '', xp: 0 }, league: 0, leagueLast: null,
})

function load(): Save {
  try { const s = localStorage.getItem(KEY); if (s) return { ...fresh(), ...JSON.parse(s) } } catch { /* private mode */ }
  return fresh()
}

let save = load()
const subs = new Set<() => void>()
function emit() { try { localStorage.setItem(KEY, JSON.stringify(save)) } catch { /* full or private */ } subs.forEach(f => f()) }

export const store = {
  get: () => save,
  set(p: Partial<Save>) { save = { ...save, ...p }; emit() },
  reset() { save = fresh(); emit() },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },

  /** Played today: the streak runs on any mix or lesson, once a day. */
  touchStreak() {
    const today = Days.key()
    if (save.streak.last === today) return
    const y = new Date(); y.setDate(y.getDate() - 1)
    const count = save.streak.last === Days.key(y) ? save.streak.count + 1 : 1
    store.set({ streak: { count, last: today } })
  },
  addRun(r: Run) { store.set({ runs: [...save.runs, r].slice(-400) }); store.touchStreak() },
  recordSkill(k: string, v: number) { const o = save.skills[k]; if (v > 0 && (!o || v < o)) store.set({ skills: { ...save.skills, [k]: v } }) },
  addXp(n: number) {
    const key = weekKey()
    const wk = save.week.key === key ? save.week.xp : 0
    store.set({ xp: save.xp + n, week: { key, xp: wk + n } })
  },

  /** New lessons started today: replays, reviews, Today's ears and the Daily Wreck never count. */
  newLessonsToday() { return save.newToday.day === Days.key() ? save.newToday.ids : [] },
  lessonsLeft() { return Math.max(0, FREE_LESSONS_A_DAY - store.newLessonsToday().length) },
  canStart(id: number) {
    if (save.passed.includes(id) || id >= 900) return true
    const ids = store.newLessonsToday()
    return ids.includes(id) || ids.length < FREE_LESSONS_A_DAY
  },
  countStart(id: number) {
    if (save.passed.includes(id) || id >= 900) return
    const ids = store.newLessonsToday()
    if (!ids.includes(id)) store.set({ newToday: { day: Days.key(), ids: [...ids, id] } })
  },
  pass(id: number) { if (!save.passed.includes(id)) store.set({ passed: [...save.passed, id] }) },
}

/** Leagues run Monday to Sunday, local time. The key is that Monday's date. */
export function weekKey(d = new Date()) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return Days.key(m)
}

export function useSave(): Save { return useSyncExternalStore(store.subscribe, store.get) }

// ------------------------------------------------------------------ the crate

let crate: Track[] = []
export async function loadCrate(): Promise<Track[]> {
  if (crate.length) return crate
  const r = await fetch(import.meta.env.BASE_URL + 'tracks/crate.json')
  crate = await r.json()
  return crate
}
export const playTracks = () => crate.filter(t => !LEARNING_CRATE.has(t.id))
export const learnTracks = () => { const l = crate.filter(t => LEARNING_CRATE.has(t.id)); return l.length >= 4 ? l : crate }
export const allTracks = () => crate

export const dailyState = (s: Save) => DailyWreck.state(s.runs)

// ------------------------------------------------------------------ levels

export function level(xp: number) {
  let lv = 1, left = Math.max(0, xp)
  const need = (l: number) => 50 + 25 * (l - 1)
  while (left >= need(lv) && lv < 999) { left -= need(lv); lv++ }
  return { level: lv, into: left, need: need(lv) }
}
