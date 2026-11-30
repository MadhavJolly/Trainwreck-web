import { Mulberry32 } from './core'
import { store, weekKey, AVATAR_COLOURS, type Save } from './store'

/** Weekly leagues, Monday to Sunday. Players are seeded stand-ins until accounts arrive. */
export const TIERS = [
  { name: 'Shellac', colour: '#B8BAC0' },
  { name: 'Acetate', colour: '#FF5B1F' },
  { name: 'White Label', colour: '#F4F1EA' },
  { name: 'Test Press', colour: '#FF8AD0' },
  { name: 'Gold Disc', colour: '#FFC93D' },
  { name: 'Platinum', colour: '#D9FF4A' },
]
export const LEAGUE_SIZE = 30
export const PROMOTE = 7
export const DEMOTE = 5

const NAMES = ['Priya', 'Sam', 'Jules', 'Theo', 'Mia', 'Kofi', 'Ren', 'Ava', 'Leo', 'Nadia', 'Oscar', 'Yuki', 'Dev', 'Isla', 'Marco', 'Zara', 'Finn', 'Lola', 'Arjun', 'Cleo', 'Tariq', 'Bea', 'Hugo', 'Ines', 'Kai', 'Rosa', 'Eli', 'Noor', 'Jack', 'Saffi', 'Omar', 'Tess', 'Luca', 'Maya', 'Remy', 'Aiko', 'Ben', 'Lina', 'Ezra', 'Pia']
const BASE = [60, 110, 180, 270, 380, 520]
const WEEK_MS = 7 * 86400000

export type Player = { id: string; name: string; colour: string; xp: number; streak: number; you?: boolean; real?: boolean }

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function weekStart(key: string) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime() }

function bots(key: string, tier: number, frac: number): Player[] {
  const r = new Mulberry32(hash(key + ':' + tier))
  const names = [...NAMES].sort(() => r.next() - 0.5)
  return names.slice(0, LEAGUE_SIZE - 1).map((name, i) => {
    const idle = r.next() < 0.14
    const total = idle ? Math.floor(r.next() * 25) : BASE[tier] * (0.2 + r.next() * 1.8)
    const curve = 0.6 + r.next() * 1.1
    return { id: 'b' + i, name, colour: AVATAR_COLOURS[Math.floor(r.next() * AVATAR_COLOURS.length)], xp: Math.round(total * Math.pow(frac, curve)), streak: idle ? 0 : 1 + Math.floor(r.next() * 40) }
  })
}

/** The table for this week, you included, highest XP first. */
export function standings(s: Save, now = Date.now(), real: Player[] = []): Player[] {
  const key = weekKey(new Date(now))
  const frac = Math.min(1, Math.max(0.02, (now - weekStart(key)) / WEEK_MS))
  const mine = s.week.key === key ? s.week.xp : 0
  // real players first, then stand-ins to fill the table to 30
  const fill = bots(key, s.league, frac).slice(0, Math.max(0, LEAGUE_SIZE - 1 - real.length))
  const all = [...real.map(p => ({ ...p, real: true })), ...fill, { id: 'you', name: s.name || 'You', colour: s.colour, xp: mine, streak: s.streak.count, you: true }]
  return all.sort((a, b) => b.xp - a.xp || (a.you ? -1 : b.you ? 1 : 0))
}

export function zone(rank: number, tier: number): 'up' | 'down' | null {
  if (rank <= PROMOTE && tier < TIERS.length - 1) return 'up'
  if (rank > LEAGUE_SIZE - DEMOTE && tier > 0) return 'down'
  return null
}

export function timeLeft(now = Date.now()) {
  const end = weekStart(weekKey(new Date(now))) + WEEK_MS
  const ms = Math.max(0, end - now)
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24
  return d > 0 ? `${d} ${d === 1 ? 'DAY' : 'DAYS'}` : `${h} ${h === 1 ? 'HOUR' : 'HOURS'}`
}

/** When a new week starts, settle the last one: top 7 go up, bottom 5 drop. */
export function settleWeek() {
  const s = store.get()
  const now = weekKey()
  if (!s.week.key || s.week.key === now) return
  const table = [...bots(s.week.key, s.league, 1), { id: 'you', name: '', colour: '', xp: s.week.xp, streak: 0, you: true }].sort((a, b) => b.xp - a.xp)
  const rank = table.findIndex(p => p.you) + 1
  const z = s.week.xp > 0 ? zone(rank, s.league) : (s.league > 0 ? 'down' : null)
  const moved = z === 'up' ? 1 : z === 'down' ? -1 : 0
  store.set({ league: s.league + moved, leagueLast: { key: s.week.key, rank, moved, tier: s.league + moved }, week: { key: now, xp: 0 } })
}
