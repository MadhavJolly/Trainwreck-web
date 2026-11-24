// Ear drills: questions about two records, and tap-along rounds. Ported from Game.swift.
import { useSyncExternalStore } from 'react'
import { engine } from './engine'
import { Days, randomSeed, type Run, type Track } from './core'
import { Drill, TapRound, lessonDrop, type DrillRound, type Lesson } from './lessons'
import { haptics } from './haptics'
import { learnTracks, store } from './store'

export type DrillView = {
  phase: 'loading' | 'listen' | 'ask' | 'answered' | 'gap' | 'done' | 'error'
  lesson: Lesson | null; a: Track | null; b: Track | null
  rounds: DrillRound[]; index: number; correct: number; picked: number | null; right: boolean | null
  coach: string; taps: number[]; beatLight: number; combo: number; passed: boolean; error: string
}

const blank = (): DrillView => ({ phase: 'loading', lesson: null, a: null, b: null, rounds: [], index: 0, correct: 0, picked: null, right: null, coach: '', taps: [], beatLight: -1, combo: 0, passed: false, error: '' })

class DrillGame {
  v: DrillView = blank()
  private subs = new Set<() => void>()
  private token = 0
  private raf = 0
  private baseRate = 1
  private scale = 1
  private timers: number[] = []

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  get = () => this.v
  private patch(p: Partial<DrillView>) { this.v = { ...this.v, ...p }; this.subs.forEach(f => f()) }
  private later(ms: number, f: () => void) { const t = this.token; this.timers.push(window.setTimeout(() => { if (t === this.token) f() }, ms)) }

  async start(l: Lesson) {
    this.clear()
    const tracks = learnTracks()
    const seed = randomSeed()
    const d = lessonDrop(l, seed, tracks)
    const my = ++this.token
    this.v = { ...blank(), lesson: l, coach: l.intro }
    this.patch({})
    if (!d) { this.patch({ phase: 'error', error: 'Not enough records in the crate.' }); return }
    const ta = tracks[d.a], tb = tracks[d.b]
    this.baseRate = ta.bpm / tb.bpm
    this.scale = 1
    this.patch({ a: ta, b: tb, rounds: Drill.rounds(l, seed) })
    try {
      if (engine.mi !== 0) engine.swap()
      engine.master(1, 1)
      engine.stop()
      engine.onProgress = () => { if (my === this.token && this.v.phase === 'loading') this.patch({ coach: `Pulling the records... ${Math.round(((engine.progress.get(ta.id) ?? 0) + (engine.progress.get(tb.id) ?? 0)) / 2 * 100)}%` }) }
      await (await engine.loadPair(ta, tb)).incoming
    } catch { if (my === this.token) this.patch({ phase: 'error', error: 'The records didn\'t load. Check your connection and try again.' }); return }
    finally { engine.onProgress = null }
    this.patch({ coach: l.intro })
    if (my !== this.token) return
    engine.onBeat = null
    engine.send({ t: 'resetEvents' })
    engine.setA({ rate: 1, targetRate: 1, gain: 0, targetGain: 0.62, gainSlew: 0.002, pan: 0, hats: false, scrubbing: false })
    engine.setB({ rate: 1, targetRate: 1, gain: 0, targetGain: 0.62, gainSlew: 0.002, pan: 0, hats: false, playing: false, scrubbing: false })
    engine.send({ t: 'cue', role: 'a' }); engine.send({ t: 'cue', role: 'b' })
    engine.setA({ playing: true })
    this.patch({ phase: 'listen' })
    this.loop()
    this.later(2400, () => this.patch({ coach: this.comingLine() }))
    this.later(3600, () => this.place())
  }

  private comingLine() {
    const r = this.v.rounds[this.v.index]
    if (r?.kind === 'tap') return r.bar ? 'Get ready: count the bar, tap the one...' : "Get ready: tap along to A's kick..."
    return 'Here comes B...'
  }

  private place() {
    const r = this.v.rounds[this.v.index]
    if (!r) return
    engine.setB({ playing: false })
    engine.setA({ targetGain: 0.62 })
    if (r.kind === 'tap') {
      const n = TapRound.count(!!r.bar)
      const coach = r.bar
        ? (r.fade ? 'Tap on the one, the first kick of each bar. After three it goes quiet. Keep counting.' : `Tap only on the one: the first kick of each bar. ${n} taps.`)
        : (r.fade ? "Tap along to A's kick. After four taps it goes quiet. Keep the pulse going." : `Tap along to A's kick. ${n} taps, right on the beat.`)
      this.patch({ phase: 'ask', taps: [], picked: null, right: null, coach })
      return
    }
    const sc = Drill.adaptive(r.kind) ? this.scale : 1
    const rate = this.baseRate * (1 + r.rateOffset * sc)
    const bps = this.v.b!.bpm * rate / 60
    engine.send({ t: 'placeB', beats: r.phaseMs * sc / 1000 * bps, rate })
    engine.setB({ gain: 0, targetGain: 0.62 })
    this.patch({ phase: 'ask', picked: null, right: null, coach: Drill.question(r) })
    haptics.tick(false)
  }

  replay() {
    const r = this.v.rounds[this.v.index]
    if (this.v.phase !== 'ask' || !r || r.kind === 'tap') return
    this.patch({ phase: 'gap', coach: 'Again. Here comes B...' })
    engine.setB({ targetGain: 0 })
    this.later(900, () => this.place())
  }

  answer(i: number) {
    const r = this.v.rounds[this.v.index]
    if (this.v.phase !== 'ask' || !r || r.kind === 'tap') return
    const right = i === r.answer
    if (Drill.adaptive(r.kind)) {
      if (right && r.kind === 'faster') store.recordSkill('tempo', Math.abs(r.rateOffset) * this.scale * 100)
      if (right && r.kind === 'timing') store.recordSkill('timing', Math.abs(r.phaseMs) * this.scale)
      this.scale = Math.max(0.4, Math.min(1.5, this.scale * (right ? 0.8 : 1.25)))
    }
    this.resolve(right, Drill.explain(r), i)
  }

  tap() {
    const r = this.v.rounds[this.v.index]
    if (this.v.phase !== 'ask' || !r || r.kind !== 'tap') return
    const live = engine.live()
    if (!live) return
    const beatMs = 60000 / (this.v.a!.bpm * Math.max(0.5, live.a.rate))
    const lag = engine.lagMs + (store.get().lagMs ?? 0)
    const heard = live.a.phase - lag / beatMs
    const bar = !!r.bar
    const taps = [...this.v.taps, bar ? TapRound.offset(heard / 4, beatMs * 4) : TapRound.offset(heard, beatMs)]
    haptics.tick()
    const total = TapRound.count(bar)
    let coach = this.v.coach
    if (r.fade && taps.length === total / 2) {
      engine.setA({ targetGain: 0 })
      coach = bar ? "A's gone quiet. Keep counting and tap each one." : "A's gone quiet. Keep tapping where the kick would be."
    }
    this.patch({ taps, coach })
    if (taps.length >= total) {
      engine.setA({ targetGain: 0.62 })
      const right = TapRound.hits(taps) >= TapRound.need(bar)
      if (right && !r.fade && !bar) store.recordSkill('tap', taps.reduce((s, v) => s + Math.abs(v), 0) / taps.length)
      this.resolve(right, TapRound.verdict(taps, bar), right ? 0 : 1)
    }
  }

  private resolve(right: boolean, explain: string, picked: number) {
    const combo = right ? this.v.combo + 1 : 0
    right ? (haptics.success(), engine.play('right', 0.4)) : (haptics.firm(), engine.play('wrong', 0.4))
    this.patch({ phase: 'answered', picked, right, combo, correct: this.v.correct + (right ? 1 : 0),
      coach: (right ? (combo >= 3 ? `x${combo}! ` : 'Yes. ') : 'Not quite. ') + explain })
  }

  next() {
    if (this.v.phase !== 'answered') return
    if (this.v.index + 1 >= this.v.rounds.length) { this.finish(); return }
    this.patch({ index: this.v.index + 1, picked: null, right: null, phase: 'gap', coach: '' })
    this.patch({ coach: this.comingLine() })
    engine.setB({ targetGain: 0 })
    this.later(1000, () => this.place())
  }

  private finish() {
    const l = this.v.lesson!
    const passed = this.v.correct >= l.pass
    const firstClear = !store.get().passed.includes(l.id)
    if (l.id === 970) store.set({ earsDay: Days.key() })
    const run: Run = { ts: Date.now(), day: Days.key(), mode: 'lesson', seed: 0, a: this.v.a!.id, b: this.v.b!.id, lock: 0, held: this.v.correct, time: 0,
      grade: passed ? 'Passed' : 'Not yet', pts: 0, touches: 0, tempoOff: 0, beats: [], lessonId: l.id, passed }
    store.addRun(run)
    if (passed && l.id < 900) store.pass(l.id)
    store.addXp(passed ? (firstClear ? 25 : 10) : 5)
    passed ? haptics.success() : haptics.wreck()
    this.stopAudio()
    this.patch({ phase: 'done', passed })
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    const live = engine.live()
    if (!live || !this.v.a) return
    const beatMs = 60000 / (this.v.a.bpm * Math.max(0.5, live.a.rate))
    const heard = live.a.phase - engine.lagMs / beatMs
    const light = heard < 0 ? -1 : Math.floor(heard) % 4
    if (light !== this.v.beatLight) this.patch({ beatLight: light })
  }

  private stopAudio() { cancelAnimationFrame(this.raf); engine.master(0); setTimeout(() => engine.stop(), 500) }
  private clear() { this.timers.forEach(clearTimeout); this.timers = []; cancelAnimationFrame(this.raf) }
  leave() { this.token++; this.clear(); this.stopAudio() }
}

export const drill = new DrillGame()
export const useDrill = () => useSyncExternalStore(drill.subscribe, drill.get)
