// The path, ported from Progress.swift. Ids are the app's, so progress can move between them later.
import { Crate, Mulberry32, type DropSpec, type Track } from './core'

export type DrillKind = 'faster' | 'timing' | 'locked' | 'mixed' | 'tap' | 'pulse' | 'howFar' | 'whichFix' | 'tapOne' | 'countBar'
export type Lesson = {
  id: number; unit: number; title: string; blurb: string; intro: string
  start: 'cued' | 'inTime' | 'offBeat'; gapLo: number; gapHi: number; faderLocked: boolean; coach: boolean; lights: boolean
  hold: number; pass: number; kind: 'mix' | 'same' | DrillKind; drill: boolean
  msLo?: number; msHi?: number; oneOnly?: boolean; ride?: boolean; wander?: number; knockAt?: number; hats?: boolean; clock?: number
}

const drill = (id: number, unit: number, title: string, blurb: string, intro: string, kind: DrillKind,
  gap: [number, number], ms: [number, number], questions = 6, pass = 4): Lesson =>
  ({ id, unit, title, blurb, intro, start: 'inTime', gapLo: gap[0], gapHi: gap[1], faderLocked: true, coach: false, lights: true,
     hold: questions, pass, kind, drill: true, msLo: ms[0], msHi: ms[1] })
const mix = (l: Omit<Lesson, 'kind' | 'drill'> & { kind?: 'mix' | 'same' }): Lesson => ({ kind: 'mix', ...l, drill: false })

export const LESSONS: Lesson[] = [
  drill(20, 0, 'Tap the kick', 'Tap along to the kick drum.', 'Everything starts here. Find the kick drum, the low thump, and tap along with it.', 'tap', [0, 0], [0, 0], 3, 2),
  drill(21, 0, 'Keep the pulse', 'Keep tapping when the record goes quiet.', 'DJs carry the beat in their head. Tap along, then keep going when A drops out.', 'pulse', [0, 0], [0, 0], 4, 3),
  drill(27, 0, 'Tap the one', 'Tap only the first kick of each bar.', 'Dance music counts in bars of four. Tap only the one, the first kick of each bar. The lights show you where it is.', 'tapOne', [0, 0], [0, 0], 3, 2),
  drill(28, 0, 'Count the bar', 'Keep counting bars when it goes quiet.', 'Same again, but A drops out halfway. Keep counting 1, 2, 3, 4 in your head and tap each one.', 'countBar', [0, 0], [0, 0], 3, 2),
  drill(22, 0, 'One kick or two', 'Ear drill: are two records landing as one?', 'Two records in time sound like one kick. Out of time you hear two, a flam or a gallop. Which is it?', 'locked', [0.02, 0.03], [60, 90]),
  drill(9, 0, 'Faster or slower', 'Ear drill: which record is running faster?', "Before you touch anything: can you hear which record is faster? Listen for B's kick sliding ahead of A's, or falling behind.", 'faster', [0.035, 0.05], [0, 0]),
  drill(23, 0, 'How far off', 'Ear drill: a little, a lot, or miles?', 'Not just which way, but how far. The faster B slides away from A, the bigger the gap, and the bigger your fader move.', 'howFar', [0, 0], [0, 0]),
  drill(10, 0, 'Early or late', "Ear drill: is B's kick before A's or after?", "Same speed this time, but B's kick isn't quite on A's. Is it landing early, or late?", 'timing', [0, 0], [45, 90]),
  drill(24, 0, 'Pitch or nudge', 'Ear drill: which fix does it need?', "If B keeps sliding further away, the speed is wrong: that's the pitch fader. If the gap stays the same, it only needs a nudge.", 'whichFix', [0.022, 0.034], [50, 80]),
  mix({ id: 0, unit: 0, title: 'The drop', blurb: 'Let go of the record on the one.', intro: "That's record A. It's what the room hears, and the four lights count its bar: 1, 2, 3, 4. Let B go on the one, the first light.", start: 'cued', gapLo: 0, gapHi: 0, faderLocked: true, coach: true, lights: true, hold: 8, pass: 6, oneOnly: true }),
  mix({ id: 1, unit: 0, title: 'The nudge', blurb: "Push or drag a record that's playing.", intro: "Record B is already playing at the right speed, but its kick lands off A's. Hear the gallop?", start: 'offBeat', gapLo: 0, gapHi: 0, faderLocked: true, coach: true, lights: true, hold: 8, pass: 6 }),
  mix({ id: 2, unit: 0, title: 'The pitch', blurb: "Fix a record that's the wrong speed.", intro: 'They started dead together, but B is at the wrong speed. Hear it slipping away from A?', start: 'inTime', gapLo: 0.028, gapHi: 0.034, faderLocked: false, coach: true, lights: true, hold: 8, pass: 6 }),
  mix({ id: 11, unit: 1, title: 'Same record', blurb: 'One record on both decks. Bounce in on the speed.', intro: 'Same record on both decks, so the only difference is speed. Overshoot on the fader, then come back half as far each time, like a ball settling.', start: 'inTime', gapLo: 0.025, gapHi: 0.035, faderLocked: false, coach: true, lights: true, hold: 16, pass: 12, kind: 'same' }),
  mix({ id: 3, unit: 1, title: 'Small gap', blurb: 'A full mix, tempos nearly matched.', intro: "Your turn from the top. B is a touch off A's tempo. I'll call out what I hear.", start: 'cued', gapLo: 0.014, gapHi: 0.024, faderLocked: false, coach: true, lights: true, hold: 16, pass: 12, oneOnly: true }),
  drill(32, 1, 'Pitch or nudge, again', 'Back from Tempo ear, smaller gaps.', 'Remember this one? Same call, smaller gaps. Sliding away means pitch. Steady gap means nudge.', 'whichFix', [0.012, 0.02], [25, 45], 5, 4),
  drill(12, 1, 'Locked or not', 'Ear drill: is it sitting, or still drifting?', 'The hardest call of all: are they locked, or is it still drifting? Tight is tight. Anything else is not yet.', 'locked', [0.006, 0.01], [22, 40]),
  mix({ id: 4, unit: 1, title: 'Big gap', blurb: 'Tempos miles apart. Big fader move first.', intro: 'Same again, but B is miles off this time. Make a big move on the fader first, then tidy up.', start: 'cued', gapLo: 0.04, gapHi: 0.058, faderLocked: false, coach: true, lights: true, hold: 16, pass: 12, oneOnly: true }),
  drill(25, 1, 'Fine tuning', 'Ear drill: tiny tempo gaps.', 'Small gaps now, the kind that take eight beats to show. Get it right and the next one is smaller.', 'faster', [0.01, 0.016], [0, 0]),
  mix({ id: 5, unit: 1, title: 'Ears only', blurb: 'No calls from the coach.', intro: 'No calls from me on this one. The lights are still on. The rest is your ears.', start: 'cued', gapLo: 0.02, gapHi: 0.04, faderLocked: false, coach: false, lights: true, hold: 16, pass: 12, oneOnly: true }),
  mix({ id: 26, unit: 1, title: 'Long hold', blurb: 'Hold it for 32 beats.', intro: "Thirty-two beats, hands off. A mix that's nearly right falls apart by the end, so get the speed dead on first.", start: 'cued', gapLo: 0.02, gapHi: 0.04, faderLocked: false, coach: false, lights: true, hold: 32, pass: 26, oneOnly: true }),
  mix({ id: 30, unit: 1, title: 'Ride it', blurb: 'A wanders. Keep up on the fader.', intro: "Real records wander. Once you lock in, A's speed will drift about, so keep a hand on the fader and ride it. No nudging.", start: 'cued', gapLo: 0.015, gapHi: 0.03, faderLocked: false, coach: false, lights: true, hold: 32, pass: 24, oneOnly: true, ride: true, wander: 0.006 }),
  mix({ id: 31, unit: 1, title: 'Save it', blurb: "Get knocked, fix it, don't stop.", intro: 'Somebody bumps the decks. Partway through the hold, B gets knocked off the beat. Nudge it back fast and keep going.', start: 'cued', gapLo: 0.015, gapHi: 0.03, faderLocked: false, coach: false, lights: true, hold: 24, pass: 16, oneOnly: true, ride: true, knockAt: 8 }),
  drill(13, 2, 'Ear test', 'Ear drill: everything, smaller gaps.', 'A bit of everything, and the gaps are smaller now. Trust your ears.', 'mixed', [0.012, 0.02], [25, 45], 7, 5),
  mix({ id: 29, unit: 2, title: 'Hats only', blurb: 'No kicks. Match on the hats and claps.', intro: 'The kicks are gone. Hats and claps show drift sooner than kicks anyway, so match on those.', start: 'cued', gapLo: 0.015, gapHi: 0.035, faderLocked: false, coach: false, lights: true, hold: 16, pass: 12, oneOnly: true, hats: true }),
  drill(34, 2, 'Early or late, again', 'Back from Tempo ear, tighter.', 'From the start of the path, but tighter now. Is B landing just before A, or just after?', 'timing', [0, 0], [16, 30], 5, 4),
  mix({ id: 6, unit: 2, title: 'Lights out', blurb: 'No beat lights either.', intro: 'Lights out. Nothing to look at, just two kicks to line up.', start: 'cued', gapLo: 0.02, gapHi: 0.045, faderLocked: false, coach: false, lights: false, hold: 16, pass: 12, oneOnly: true }),
  mix({ id: 7, unit: 2, title: 'Long blend', blurb: 'Hold it for 16 beats, no help.', intro: 'The full blend. Sixteen beats, hands off, same as the Daily Wreck.', start: 'cued', gapLo: 0.02, gapHi: 0.05, faderLocked: false, coach: false, lights: true, hold: 16, pass: 12, oneOnly: true }),
  drill(33, 2, 'Count the bar, again', 'Back from The beat, before the final.', 'Before the final: find the one and keep counting when A goes quiet. Every drop in the booth starts here.', 'countBar', [0, 0], [0, 0], 3, 2),
  mix({ id: 8, unit: 2, title: 'Booth ready', blurb: 'Any genre, one minute, nobody helping.', intro: "Final check. Any genre, nobody helping, and one minute on the clock to get it locked, like a real booth. Pass this and you're booth ready.", start: 'cued', gapLo: 0.025, gapHi: 0.06, faderLocked: false, coach: false, lights: true, hold: 16, pass: 13, oneOnly: true, clock: 60 }),
]

export const FIRST_DROP: Lesson = mix({ id: 940, unit: 0, title: 'Your first mix', blurb: 'Let go of the record on the beat.',
  intro: "That's record A. It's what the room hears, and the four lights follow its kick. Count it: 1, 2, 3, 4.", start: 'cued', gapLo: 0, gapHi: 0, faderLocked: true, coach: true, lights: true, hold: 8, pass: 6 })

export const CHAPTERS = ['The beat', 'Tempo ear', 'Hands', 'Riding it', 'The booth']
export const CHAPTER_BLURBS = [
  'Find the kick, count the bar and hold the pulse.',
  'Hear which record is faster, how far off, and what it needs.',
  'Drop it, nudge it, pitch it.',
  'Put it together, keep it there, ride it and save it.',
  'No calls, no lights, any record. The way it is in a booth.',
]
export const CHAPTER_COLOURS = ['var(--vu)', 'var(--label)', 'var(--bone)', 'var(--splatter)', 'var(--platter)']
const CHAPTER_OF: Record<number, number> = { 20: 0, 21: 0, 27: 0, 28: 0, 22: 0, 9: 1, 23: 1, 10: 1, 24: 1, 0: 2, 1: 2, 2: 2, 11: 2, 3: 3, 32: 3, 12: 3, 4: 3, 25: 3, 5: 3, 26: 3, 30: 3, 31: 3, 13: 4, 29: 4, 34: 4, 6: 4, 7: 4, 33: 4, 8: 4 }
export const chapterOf = (id: number) => CHAPTER_OF[id] ?? 0
export const inChapter = (c: number) => LESSONS.filter(l => CHAPTER_OF[l.id] === c)
export const lessonNo = (l: Lesson) => LESSONS.findIndex(x => x.id === l.id) + 1
export const findLesson = (id: number) => id === FIRST_DROP.id ? FIRST_DROP : LESSONS.find(l => l.id === id)

export const ON_DECKS: Record<number, string> = {
  20: 'This is the first thing you do in any booth: find the kick in the headphones before you touch a record.',
  21: 'When you take a hand off to move the fader, the beat has to keep going in your head. This is that.',
  22: 'In headphones, one ear on each record, this flam is exactly what you listen for.',
  9: 'On a Technics 1200 or a CDJ, this decides which way the pitch fader goes: B fast, fader up towards minus.',
  23: 'A little is a few millimetres of fader. Miles is a proper shove. Size the move before you make it.',
  10: 'Early or late tells you which way to nudge: drag the platter edge to slow it, push the label to hurry it.',
  24: 'The classic beginner trap is nudging forever when the speed is wrong. Fader first, then nudge.',
  0: "On vinyl you hold the record still on the slipmat and let go on the one. On a CDJ it's the cue and play buttons.",
  27: "Every phrase in house and techno starts on a one. Drop on it and the two records' sections line up.",
  28: 'In the booth you count bars in your head while you cue the next record. This is that count.',
  30: 'Pressings, belts and old records wander. Riding the pitch is how you keep a long blend locked without touching the platter.',
  31: 'A bumped table or a dusty groove happens. The fix is a quick nudge, not stopping the record.',
  29: 'In a loud room the kick is often all boom. Hats and claps are sharper, so they show drift first.',
  1: "On a 1200, brush the side of the platter to slow it or push the label to speed it. On a CDJ, the jog wheel's edge.",
  2: 'The pitch fader on a 1200 runs plus and minus 8 percent, the same as this one.',
  11: 'Two copies of one record is how DJs have practised this for decades.',
  3: "Most house and techno sits within a few percent, so this is the mix you'll do most nights.",
  12: 'Wait a few bars before you trust it. A mix that holds for 16 beats in the headphones will hold on the floor.',
  4: 'Jumping between genres or eras needs this: one big fader move first, then small ones.',
  25: 'Gaps this small are what make a long blend drift after a minute. Catch them and your blends last.',
  5: "No club has a coach. From here on it's your ears.",
  26: "A real blend runs 32 beats or more. If it holds this long, you can start working the mixer.",
  13: "This is the checklist in your head for every mix: which is faster, where's the kick, is it sitting.",
  6: 'A dark booth with a bad monitor is normal. If you can do it blind, you can do it anywhere.',
  7: 'This is a Daily Wreck with nobody watching.',
  32: "On the night you make this call every few seconds, without thinking. That's what the repeat is for.",
  34: 'Tight early or late is what you hear in the last few beats before a blend sits.',
  33: 'The count never stops in the booth. Coming back to it now keeps it automatic.',
  8: "One minute from cue to locked is the bar for a graded DJ exam. You can beatmatch by ear.",
}

/** The pair for a lesson: an easy genre early on, and a gap in the lesson's range. */
export function lessonDrop(l: Lesson, seed: number, tracks: Track[]): DropSpec | null {
  const r = new Mulberry32(seed)
  const everything = Crate.genres(tracks)
  if (!everything.length) return null
  const hard = new Set(['Drum & bass', 'Breaks'])
  let pool = l.unit === 0 ? (everything.includes('House & techno') ? ['House & techno'] : [everything[0]])
    : l.unit === 1 ? everything.filter(g => !hard.has(g)) : everything
  if (!pool.length) pool = everything
  let best: DropSpec | null = null, bestMiss = Infinity
  for (let k = 0; k < 60; k++) {
    const genre = pool[Math.min(pool.length - 1, Math.floor(r.next() * pool.length))]
    const idx = tracks.map((_, i) => i).filter(i => tracks[i].genre === genre)
    if (idx.length < 2) continue
    const a = idx[Math.min(idx.length - 1, Math.floor(r.next() * idx.length))]
    const others = idx.filter(i => i !== a)
    const b = l.kind === 'same' ? a : others[Math.min(others.length - 1, Math.floor(r.next() * others.length))]
    const q = tracks[b].bpm / tracks[a].bpm
    const mag = l.gapLo + r.next() * (l.gapHi - l.gapLo)
    const first = r.next() < 0.5 ? -1 : 1
    for (const sign of [first, -first]) {
      const need = mag * sign
      const rate = (1 + need) * q
      const spec = { seed, genre, a, b, pitchA: rate - 1, needB: need }
      if (Math.abs(rate - 1) <= 0.045) return spec
      if (Math.abs(rate - 1) < bestMiss) { bestMiss = Math.abs(rate - 1); best = spec }
    }
  }
  return best
}

// ------------------------------------------------------------------ drills

export type DrillRound = { kind: DrillKind; rateOffset: number; phaseMs: number; answer: number; fade?: boolean; bar?: boolean }

export const Drill = {
  adaptive: (k: DrillKind) => k === 'faster' || k === 'timing' || k === 'whichFix',
  choices(r: DrillRound): string[] {
    switch (r.kind) {
      case 'faster': return ['SLOWER', 'FASTER']
      case 'timing': return ['EARLY', 'LATE']
      case 'howFar': return ['A LITTLE', 'A LOT', 'MILES']
      case 'whichFix': return ['PITCH', 'NUDGE']
      case 'tap': return []
      default: return ['LOCKED', 'NOT YET']
    }
  },
  lead(r: DrillRound) {
    switch (r.kind) { case 'faster': case 'timing': return 'B IS'; case 'howFar': return 'B IS OFF'; case 'whichFix': return 'IT NEEDS'; case 'tap': return ''; default: return "THEY'RE" }
  },
  question(r: DrillRound) {
    switch (r.kind) {
      case 'faster': return 'Is B faster or slower than A?'
      case 'timing': return "Is B's kick early or late?"
      case 'howFar': return "How far off is B's speed?"
      case 'whichFix': return 'What does B need: the pitch fader, or a nudge?'
      case 'tap': return r.bar ? 'Tap on the one' : 'Tap along to the kick'
      default: return 'Locked, or not yet?'
    }
  },
  explain(r: DrillRound) {
    switch (r.kind) {
      case 'faster': return r.rateOffset > 0 ? "B was faster: its kick kept creeping ahead of A's. The fix is pitch down, towards −8." : "B was slower: its kick kept falling behind A's. The fix is pitch up, towards +8."
      case 'timing': return r.phaseMs > 0 ? "Early: B's kick was landing just before A's. A light drag on the edge fixes it." : "Late: B's kick was landing just after A's. A light push on the edge fixes it."
      case 'howFar': {
        const pct = Math.round(Math.abs(r.rateOffset) * 100)
        if (r.answer === 0) return `A little: about ${Math.max(1, pct)}% out. It took a few beats to show. That's a tiny fader move.`
        if (r.answer === 1) return `A lot: about ${pct}% out. It was galloping within a bar. A solid fader move.`
        return `Miles: about ${pct}% out. It fell apart straight away. One big shove on the fader first.`
      }
      case 'whichFix': return r.answer === 0 ? 'Pitch: B kept sliding further from A, so the speed is wrong. A nudge would only fix it for a second.' : 'Nudge: the gap between the kicks stayed the same, so the speed is right. B just needs moving onto the beat.'
      case 'tap': return r.bar ? "The one is where every phrase starts. It's where you drop B." : "Feel the grid: that's the pulse you're matching B to."
      default:
        if (r.answer === 0) return 'Locked: one kick, no flam, nothing moving.'
        return r.rateOffset !== 0 ? 'Not yet: they sounded close, but B was drifting. Give it a few beats before you lock.' : "Not yet: hear the double kick, a flam? That's B sitting just off A."
    }
  },
  rounds(l: Lesson, seed: number): DrillRound[] {
    const kind = l.kind as DrillKind
    const r = new Mulberry32((Math.imul(seed, 747796405) + 2891336453) >>> 0)
    const between = (lo: number, hi: number) => lo + r.next() * (hi - lo)
    const n = Math.max(1, l.hold)
    const range = (k: number) => Array.from({ length: k }, (_, i) => i)
    if (kind === 'tap' || kind === 'pulse') return range(n).map(i => ({ kind: 'tap', rateOffset: 0, phaseMs: 0, answer: 0, fade: kind === 'pulse' && i > 0 }))
    if (kind === 'tapOne' || kind === 'countBar') return range(n).map(i => ({ kind: 'tap', rateOffset: 0, phaseMs: 0, answer: 0, fade: kind === 'countBar' && i > 0, bar: true }))
    const shuffle = (xs: number[]) => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(r.next() * (i + 1))); [xs[i], xs[j]] = [xs[j], xs[i]] } return xs }
    const out: DrillRound[] = []
    if (kind === 'howFar') {
      for (const sz of shuffle(range(n).map(i => i % 3))) {
        const mag = sz === 0 ? between(0.009, 0.014) : sz === 1 ? between(0.03, 0.04) : between(0.065, 0.078)
        out.push({ kind: 'howFar', rateOffset: r.next() < 0.5 ? mag : -mag, phaseMs: 0, answer: sz })
      }
      return out
    }
    const answers = shuffle(range(n).map(i => i % 2))
    const kinds: DrillKind[] = ['faster', 'timing', 'locked']
    for (let i = 0; i < n; i++) {
      const k = kind === 'mixed' ? kinds[Math.floor(r.next() * 3) % 3] : kind
      const a = answers[i]
      const gap = l.gapHi > 0 ? between(l.gapLo, l.gapHi) : between(0.03, 0.045)
      const ms = (l.msHi ?? 0) > 0 ? between(l.msLo!, l.msHi!) : between(40, 80)
      if (k === 'faster') out.push({ kind: 'faster', rateOffset: a === 1 ? gap : -gap, phaseMs: 0, answer: a })
      else if (k === 'timing') out.push({ kind: 'timing', rateOffset: 0, phaseMs: a === 0 ? ms : -ms, answer: a })
      else if (k === 'whichFix') out.push(a === 0 ? { kind: 'whichFix', rateOffset: r.next() < 0.5 ? gap : -gap, phaseMs: 0, answer: 0 } : { kind: 'whichFix', rateOffset: 0, phaseMs: r.next() < 0.5 ? ms : -ms, answer: 1 })
      else {
        if (a === 0) out.push({ kind: 'locked', rateOffset: 0, phaseMs: between(-3, 3), answer: 0 })
        else if (r.next() < 0.5) { const small = kind === 'mixed' ? gap * 0.6 : gap; out.push({ kind: 'locked', rateOffset: r.next() < 0.5 ? small : -small, phaseMs: 0, answer: 1 }) }
        else { const off = kind === 'locked' ? ms : Math.max(22, ms * 0.8); out.push({ kind: 'locked', rateOffset: 0, phaseMs: r.next() < 0.5 ? off : -off, answer: 1 }) }
      }
    }
    if (out.length >= 4) out[2] = { kind: 'tap', rateOffset: 0, phaseMs: 0, answer: 0 }
    return out
  },
}

export const TapRound = {
  windowMs: 55,
  count: (bar: boolean) => bar ? 6 : 8,
  need: (bar: boolean) => bar ? 4 : 6,
  offset(phase: number, beatMs: number) { let f = phase - Math.floor(phase); if (f > 0.5) f -= 1; return f * beatMs },
  hits: (o: number[]) => o.filter(v => Math.abs(v) <= 55).length,
  verdict(o: number[], bar = false) {
    const n = TapRound.hits(o)
    if (bar) {
      if (n >= 5) return "Right on the one, every bar. That's the count every DJ keeps."
      if (n >= 4) return 'Good. Most landed on the one. Keep counting 1, 2, 3, 4.'
      return "Those weren't on the one. Count 1, 2, 3, 4 with the lights and tap only on 1."
    }
    const mean = o.length ? o.reduce((s, v) => s + v, 0) / o.length : 0
    if (n >= 7) return "Right on the kick. That's the pulse you match B to."
    if (mean < -25) return 'You were rushing, tapping just before the kick. Wait for it.'
    if (mean > 25) return 'You were dragging a little behind the kick. Lean in.'
    return n >= 6 ? 'Good. A couple wandered, most sat on the kick.' : 'All over the shop. Listen for the kick drum, not the hats.'
  },
}

/** Today's ears: aimed at whichever ear stat is furthest from a sharp ear. */
export function todaysEars(skills: Record<string, number>): Lesson {
  const targets: [string, number][] = [['tempo', 0.5], ['timing', 12], ['tap', 18]]
  let w = 0, worst = -1
  targets.forEach(([k, mark], i) => { const v = skills[k]; const ratio = v ? v / mark : 1000; if (ratio > worst) { worst = ratio; w = i } })
  const base = { id: 970, title: "Today's ears", faderLocked: true, coach: false, lights: true, start: 'inTime' as const, drill: true }
  if (w === 0) {
    const lo = skills.tempo ? Math.max(0.005, skills.tempo / 100 * 1.1) : 0.02
    return { ...base, unit: 1, blurb: 'Tempo gap: which record is faster?', intro: "Today's ears: tempo. Small gaps, just past your best. Which record is faster?", gapLo: lo, gapHi: lo * 1.5, hold: 6, pass: 4, kind: 'faster' }
  }
  if (w === 1) {
    const lo = skills.timing ? Math.max(10, skills.timing * 1.1) : 35
    return { ...base, unit: 1, blurb: "Early or late: where does B's kick land?", intro: "Today's ears: timing. Tight offsets, just past your best. Early or late?", gapLo: 0, gapHi: 0, hold: 6, pass: 4, kind: 'timing', msLo: lo, msHi: lo * 1.5 }
  }
  return { ...base, unit: 0, blurb: 'Tap accuracy: sit right on the kick.', intro: "Today's ears: your timing hand. Tap right on the kick, then keep it going when A drops out.", gapLo: 0, gapHi: 0, hold: 3, pass: 2, kind: 'pulse' }
}
export const EARS_NAMES = ['Tempo gap', 'Early or late', 'Tap accuracy']
