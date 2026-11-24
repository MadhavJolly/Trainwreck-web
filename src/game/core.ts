// Rules ported from the iPhone app (Core.swift and Progress.swift). Same seeds, same pairs.

export type Track = {
  id: string; title: string; artist: string; release: string; license: string; source: string
  genre: string; bpm: number; beats: number; firstBeat: number; loop: number; file: string
}

export class Mulberry32 {
  private a: number
  constructor(seed: number) { this.a = seed >>> 0 }
  next(): number {
    this.a = (this.a + 0x6D2B79F5) >>> 0
    let t = this.a
    t = Math.imul(t ^ (t >>> 15), 1 | t)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const randomSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000)
const pick = <T,>(r: Mulberry32, xs: T[]) => xs[Math.min(xs.length - 1, Math.floor(r.next() * xs.length))]

export type DropSpec = { seed: number; genre: string; a: number; b: number; pitchA: number; needB: number }

export const Crate = {
  genres(tracks: Track[]): string[] {
    const c: Record<string, number> = {}
    for (const t of tracks) c[t.genre] = (c[t.genre] || 0) + 1
    return Object.keys(c).filter(g => c[g] >= 2).sort((l, r) => c[l] === c[r] ? (l < r ? -1 : 1) : c[r] - c[l])
  },
  pool(tracks: Track[], picked: Set<string>): string[] {
    const all = Crate.genres(tracks)
    const chosen = all.filter(g => picked.has(g))
    return chosen.length ? chosen : all
  },
  endlessMasterRate(r: Mulberry32, tracks: Track[], genre: string, first: number): number {
    const bpms = tracks.filter(t => t.genre === genre).map(t => t.bpm)
    if (!bpms.length) return 1
    const lo = Math.min(...bpms), hi = Math.max(...bpms)
    const room = (lo + hi) / 2 * (1 + (r.next() - 0.5) * 0.016)
    return Math.max(0.96, Math.min(1.04, room / tracks[first].bpm))
  },
  nextTrack(r: Mulberry32, tracks: Track[], genre: string, exclude: Set<number>, masterBpm: number): number | null {
    const good: number[] = [], okay: number[] = []
    tracks.forEach((t, i) => {
      if (t.genre !== genre || exclude.has(i)) return
      const need = Math.abs(masterBpm / t.bpm - 1)
      if (need <= 0.075) { okay.push(i); if (need >= 0.012) good.push(i) }
    })
    const from = good.length ? good : okay
    return from.length ? pick(r, from) : null
  },
}

export function makeDrop(seed: number, tracks: Track[], genres: Set<string> = new Set()): DropSpec | null {
  const pool = Crate.pool(tracks, genres)
  if (!pool.length) return null
  const r = new Mulberry32(seed)
  const genre = pick(r, [...pool].sort())
  const idx = tracks.map((_, i) => i).filter(i => tracks[i].genre === genre)
  if (idx.length < 2) return null
  const a = pick(r, idx)
  const reachable = idx.filter(i => i !== a && Math.abs(tracks[i].bpm / tracks[a].bpm - 1) <= 0.085)
  const others = reachable.length ? reachable : idx.filter(i => i !== a)
  const b = pick(r, others)
  const q = tracks[b].bpm / tracks[a].bpm
  let pitchA = 0, found = false
  for (let k = 0; k < 24; k++) {
    const mag = 0.02 + r.next() * 0.045
    const sign = r.next() < 0.5 ? -1 : 1
    const pa = q * (1 + mag * sign) - 1
    if (Math.abs(pa) <= 0.035) { pitchA = Math.round(pa * 1000) / 1000; found = true; break }
  }
  if (!found) {
    const natural = 1 / q - 1
    if (Math.abs(natural) > 0.075) pitchA = natural > 0 ? -0.035 : 0.035
    else pitchA = Math.abs(natural) < 0.015 ? 0.03 : 0
  }
  return { seed, genre, a, b, pitchA, needB: (1 + pitchA) / q - 1 }
}

// ------------------------------------------------------------------ days

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
export const Days = {
  key(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` },
  seed(d = new Date()) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() },
  dropNo(d = new Date()) {
    const launch = new Date(2026, 9, 11)
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate())
    return Math.max(1, Math.round((start.getTime() - launch.getTime()) / 86400000) + 1)
  },
  month(d = new Date()) { return MONTHS[d.getMonth()] },
  long(d = new Date()) { return `${DAYS[d.getDay()]} ${d.getDate()} ${['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][d.getMonth()]}` },
  untilReset(d = new Date()) {
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    const s = Math.max(0, Math.floor((end.getTime() - d.getTime()) / 1000))
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`
  },
}

// ------------------------------------------------------------------ scoring

export const Scoring = {
  toleranceMs: 35,
  closeMs: 70,
  holdBeats: 16,
  cleanSingleBeats: 11,
  endlessHoldBeats: 16,
  endlessPassBeats: 12,
  endlessCleanBeats: 15,
  maxMultiplier: 8,
  grade(held: number) { return held >= 15 ? 'Locked' : held >= 11 ? 'Riding It' : held >= 5 ? 'Galloping' : 'Trainwreck' },
  points(time: number) { return Math.max(50, Math.round(1000 - time * 12)) },
  score(lock: number, hold: number[]) {
    const held = hold.filter(v => Math.abs(v) <= Scoring.toleranceMs).length
    const time = Math.round((lock + (hold.length - held)) * 10) / 10
    return { held, time, grade: Scoring.grade(held), pts: Scoring.points(time) }
  },
  beatStates(hold: number[]) { return hold.map(v => Math.abs(v) <= Scoring.toleranceMs ? 0 : Math.abs(v) <= Scoring.closeMs ? 1 : 2) },
  beatText(states: number[]) {
    const e = ['🟩', '🟨', '🟥']
    return states.map((v, i) => (i > 0 && i % 4 === 0 ? ' ' : '') + e[Math.max(0, Math.min(2, v))]).join('')
  },
  runOut(mix: number) { return Math.max(40, 80 - 5 * mix) },
  endlessMixScore(lock: number, mult: number) { return (100 + Math.max(0, Math.round(60 - lock))) * Math.max(1, mult) },
}

export type Run = {
  ts: number; day: string; mode: 'daily' | 'practice' | 'endless' | 'lesson'; seed: number
  a: string; b: string; lock: number; held: number; time: number; grade: string; pts: number
  touches: number; tempoOff: number; beats: number[]; tryNo?: number; mixes?: number; score?: number; lessonId?: number; passed?: boolean
}

export const DailyWreck = {
  tries: 3,
  todays(runs: Run[], day = Days.key()) { return runs.filter(r => r.mode === 'daily' && r.day === day).sort((x, y) => x.ts - y.ts) },
  won(r: Run) { return r.held >= Scoring.cleanSingleBeats },
  state(runs: Run[], day = Days.key()): { kind: 'open'; left: number } | { kind: 'won'; on: number; run: Run } | { kind: 'lost'; run: Run } {
    const t = DailyWreck.todays(runs, day)
    const i = t.findIndex(DailyWreck.won)
    if (i >= 0) return { kind: 'won', on: i + 1, run: t[i] }
    if (t.length >= DailyWreck.tries) return { kind: 'lost', run: t[t.length - 1] }
    return { kind: 'open', left: DailyWreck.tries - t.length }
  },
}

// ------------------------------------------------------------------ endless hazards (Core.swift)

export type Hazard = 'darkRoom' | 'brokenNeedle' | 'stickyFader' | 'wobblyPlatter' | 'heckler' | 'powerCut'
export const HAZARDS: Record<Hazard, { title: string; blurb: string; bonus: number; unlockHeat: number; icon: string }> = {
  darkRoom: { title: 'Dark Room', blurb: 'The lights go out. No beat lights, no titles, no labels. Ears only.', bonus: 0.8, unlockHeat: 0, icon: '☾' },
  brokenNeedle: { title: 'Broken Needle', blurb: 'Every few seconds the needle skips and the incoming record jumps half a beat.', bonus: 0.5, unlockHeat: 0, icon: 'ϟ' },
  stickyFader: { title: 'Sticky Fader', blurb: 'The pitch fader only moves in quarter-percent clicks. Nudge the rest.', bonus: 0.4, unlockHeat: 0, icon: '≡' },
  wobblyPlatter: { title: 'Wobbly Platter', blurb: "The motor's tired. The incoming record's speed wanders on its own.", bonus: 0.6, unlockHeat: 2, icon: '∿' },
  heckler: { title: 'Heckler', blurb: "Someone's shouting requests, and they get louder the longer you take.", bonus: 0.3, unlockHeat: 3, icon: '!' },
  powerCut: { title: 'Power Cut', blurb: 'Every so often the sound drops out for a whole bar. Keep your place.', bonus: 0.5, unlockHeat: 4, icon: '⏻' },
}
export const HAZARD_ORDER: Hazard[] = ['darkRoom', 'brokenNeedle', 'stickyFader', 'wobblyPlatter', 'heckler', 'powerCut']
export type DraftCard = { kind: 'hazard'; hazard: Hazard } | { kind: 'slipmat' }

export const Endless = {
  lives: 3,
  draftEvery: 2,
  multiplier: (hz: Hazard[]) => 1 + hz.reduce((s, h) => s + HAZARDS[h].bonus, 0),
  draft(active: Hazard[], bestHeat: number, r: Mulberry32): DraftCard[] {
    const pool = HAZARD_ORDER.filter(h => !active.includes(h) && HAZARDS[h].unlockHeat <= bestHeat)
    const out: DraftCard[] = []
    while (out.length < 2 && pool.length) { const i = Math.floor(r.next() * pool.length) % pool.length; out.push({ kind: 'hazard', hazard: pool.splice(i, 1)[0] }) }
    out.push({ kind: 'slipmat' })
    return out
  },
  chainGrade: (mixes: number) => mixes >= 8 ? 'Locked' : mixes >= 4 ? 'Riding It' : mixes >= 1 ? 'Galloping' : 'Trainwreck',
}

export const fmtInt = (v: number) => Math.round(v).toLocaleString('en-AU')
export const fmt1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)

/** Plain sentences about a hold (RevealView.swift HoldStory). */
export const HoldStory = {
  headline(s: number[]) { const held = s.filter(x => x === 0).length; return held === s.length ? `All ${s.length} beats held` : `${held} of ${s.length} beats held` },
  detail(hold: number[]) {
    if (!hold.length) return ''
    let worst = 0; hold.forEach((v, i) => { if (Math.abs(v) > Math.abs(hold[worst])) worst = i })
    const ms = Math.round(Math.abs(hold[worst]))
    if (Math.abs(hold[worst]) <= Scoring.toleranceMs) return `Your widest beat was only ${ms} ms out. That's a proper lock.`
    const ahead = hold[worst] > 0
    const firstI = hold.findIndex(v => Math.abs(v) > Scoring.toleranceMs)
    const first = firstI < 0 ? worst : firstI
    return `It started to go on beat ${first + 1}. The worst was beat ${worst + 1}, with B ${ahead ? 'running ahead' : 'dragging behind'} by ${ms} ms. ` + (ahead ? 'B was a touch fast, so pull its pitch down a hair next time.' : 'B was a touch slow, so push its pitch up a hair next time.')
  },
}

/** What the coach says on the reveal (Progress.swift Mascot.reveal). */
export function revealLine(mode: string, grade: string, ranOut: boolean, seed: number) {
  const pick = (xs: string[]) => xs[Math.abs(seed) % xs.length]
  if (mode === 'endless') {
    if (ranOut) return pick(['The record ran out. The room noticed.', 'Dead air. It happens to the best.', 'Too slow on the fader, that one.'])
    if (grade === 'Locked') return pick(["That's a proper set. Someone book this person.", 'You could do this all night. You nearly did.'])
    if (grade === 'Riding It') return pick(['Solid run. The floor stayed full.', 'Good chain. The multiplier wanted more.'])
    if (grade === 'Galloping') return pick(["A start. The crate's deep, keep going.", 'One in the bag. Now string a few together.'])
    return pick(["First mix and it's shoes in a dryer. Go again.", "That was a trainwreck. It's in the name."])
  }
  if (grade === 'Locked') return pick(['Glued. You could not slide a sleeve between those kicks.', "That's locked. Smug face fully earned.", 'One kick, two records. Lovely.'])
  if (grade === 'Riding It') return pick(['Riding it. A couple wandered, nobody on the floor clocked it.', 'Tidy. A touch more patience before you lock.', "That'll do nicely."])
  if (grade === 'Galloping') return pick(['Bit of a gallop. Fader first, then nudge.', 'It held, just. Listen longer before you lock.', 'Horses, somewhere. Go again.'])
  return pick(['Shoes in a dryer. We go again.', "That's a trainwreck. Wear it with pride.", 'The room has left. Bring them back.'])
}

/** Daily Wreck share pieces (Core.swift DailyWreck). */
export const DailyShare = {
  scoreLine(runs: Run[]) { const s = DailyWreck.state(runs); return s.kind === 'won' ? `${s.on}/3` : s.kind === 'lost' ? 'X/3' : `${3 - s.left}/3` },
  rows(runs: Run[]) { const out: { levels: number[]; wrecked: boolean }[] = []; for (const r of DailyWreck.todays(runs)) { out.push({ levels: r.beats?.length ? r.beats : Array(16).fill(DailyWreck.won(r) ? 0 : 2), wrecked: !DailyWreck.won(r) }); if (DailyWreck.won(r)) break } return out },
  text(runs: Run[], streak: number) {
    const s = DailyWreck.state(runs)
    let t = `Trainwreck #${Days.dropNo()} ${DailyShare.scoreLine(runs)}`
    if (s.kind === 'won') t += ` · ${fmt1(s.run.lock)}s`
    for (const row of DailyShare.rows(runs)) t += '\n' + Scoring.beatText(row.levels) + (row.wrecked ? ' 💥' : '')
    if (streak > 1) t += `\n🔥 ${streak}`
    return t
  },
}
