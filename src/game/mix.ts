// One mix on the deck: the Daily Wreck, Practice, Endless, a mix lesson or the first mix.
// Ported from Game.swift; the timing rules are the app's.
import { useSyncExternalStore } from 'react'
import { engine, type BeatEvent } from './engine'
import { Crate, DailyWreck, Days, Endless, HAZARDS, Mulberry32, Scoring, makeDrop, randomSeed, type DraftCard, type DropSpec, type Hazard, type Run, type Track } from './core'
import { lessonDrop, type Lesson } from './lessons'
import { haptics } from './haptics'
import { nextPulse } from './pulse'
import { learnTracks, playTracks, store } from './store'

export type Mode = 'daily' | 'practice' | 'endless' | 'lesson'
export type Phase = 'loading' | 'ready' | 'mix' | 'hold' | 'swap' | 'done' | 'error'

export type Result = {
  mode: Mode; run: Run; hold: number[]; held: number; of: number; grade: string; time: number; lock: number
  rode: boolean; tryNo?: number; lesson?: Lesson; passed?: boolean; mixes?: number; score?: number; a: Track; b: Track; first?: boolean
  xp: number; flash?: boolean; trace: { beat: number; off: number }[]; lockBeat: number; halfBeatMs: number; canReplay: boolean
  chain?: ChainEntry[]; hazards?: Hazard[]; heat?: number; lostTo?: string; ranOut?: boolean; wrecked?: boolean
}
export type ChainEntry = { id: number; title: string; lock: number; held: number; points: number; mult: number; states?: number[] }

export type View = {
  phase: Phase; mode: Mode; lesson: Lesson | null; a: Track | null; b: Track | null
  pitch: number; bOn: boolean; grabbing: boolean; touchLabel: string; beatLight: number
  coach: string; drift: number | null; holdLeft: number; holdTarget: number; elapsed: number
  lives: number; mixes: number; score: number; runOutLeft: number; runOutTotal: number; clockLeft: number
  hazards: Hazard[]; heat: number; multiplier: number; draft: DraftCard[] | null; alert: string
  cueMix: number; splitCue: boolean; bLoading: boolean; dropMiss: string; status: string; tryNo: number; result: Result | null; first: boolean; error: string
}

const blank = (): View => ({
  phase: 'loading', mode: 'practice', lesson: null, a: null, b: null, pitch: 0, bOn: false, grabbing: false, touchLabel: '', beatLight: -1,
  coach: '', drift: null, holdLeft: 16, holdTarget: 16, elapsed: 0, lives: 3, mixes: 0, score: 0, runOutLeft: 0, runOutTotal: 0, clockLeft: 0,
  hazards: [], heat: 0, multiplier: 1, draft: null, alert: '',
  cueMix: 0.5, splitCue: false, bLoading: true, dropMiss: '', status: 'Pulling the records...', tryNo: 1, result: null, first: false, error: '',
})

class MixGame {
  v: View = blank()
  private subs = new Set<() => void>()
  private token = 0
  private raf = 0
  private tracks: Track[] = []
  private spec: DropSpec | null = null
  private rng = new Mulberry32(1)
  private masterRate = 1
  private nudge = 0
  private nudgeTarget = 0
  private lastMove = 0
  private keyNudge = 0
  private zone: 'grab' | 'edge' | null = null
  private sentRate = NaN
  private tStart: number | null = null
  private lockTime = 0
  private lockBeat = 0
  private hold: number[] = []
  private lastBeatN = -1
  private lastScrubBeat = 0
  private touches = 0
  private introUntil = 0
  private coachAt = 0
  private lastTempoSign = 0
  private overshootUntil = 0
  private lastDetent = 0
  private clockAt: number | null = null
  private deadline: number | null = null
  private knocked = false
  private holdStart = 0
  private used = new Set<number>()
  private aIdx = 0
  private bIdx = 0
  private autoStarted = false
  private lastOffset: number | null = null
  private dropMissUntil = 0
  private runScore = 0
  private mult = 1
  private trace: { beat: number; off: number }[] = []
  private chain: ChainEntry[] = []
  private totalLock = 0
  private lostTo = ''
  private ranOut = false
  private nextSkipAt = 0
  private nextCutAt = 0
  private cutUntil = 0
  private mixStartedAt = 0
  private swapReady = false
  private firstTrackId = ''
  private snap: any = null
  private lastCountdown = 99

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  get = () => this.v
  private patch(p: Partial<View>) { this.v = { ...this.v, ...p }; this.subs.forEach(f => f()) }

  get holdBeats() { return this.hold }
  get sticky() { return this.v.mode === 'endless' && this.v.hazards.includes('stickyFader') }
  get faderLocked() { return this.v.lesson?.faderLocked ?? false }
  get handsInHold() { return this.v.phase === 'hold' && !!this.v.lesson?.ride }
  get nudgeInHold() { return this.v.phase === 'hold' && (this.v.lesson?.knockAt ?? 0) > 0 }
  /** Training wheels: the drift meter. Strong early in lessons, never in the Daily Wreck or Endless. */
  get cueStrength() {
    const l = this.v.lesson
    if (l) return l.coach ? (l.unit === 0 ? 1 : 0.6) : 0
    if (this.v.mode !== 'practice') return 0
    const n = store.get().passed.length
    return n < 5 ? 0.6 : n < 9 ? 0.35 : 0
  }

  // ---------------------------------------------------------------- starting

  async start(mode: Mode, opts: { lesson?: Lesson; seed?: number; first?: boolean } = {}) {
    this.stopLoop()
    const lesson = opts.lesson ?? null
    if (mode === 'daily' && DailyWreck.state(store.get().runs).kind !== 'open') return
    const tracks = lesson ? learnTracks() : playTracks()
    const seed = mode === 'daily' ? Days.seed() : (opts.seed ?? randomSeed())
    const spec = lesson ? lessonDrop(lesson, seed, tracks) : makeDrop(seed, tracks)
    const tryNo = mode === 'daily' ? DailyWreck.todays(store.get().runs).length + 1 : 1
    this.v = { ...blank(), mode, lesson, first: !!opts.first, tryNo, status: 'Pulling the records...', cueMix: this.v.cueMix, splitCue: this.v.splitCue }
    this.patch({})
    if (!spec) { this.patch({ phase: 'error', error: 'Not enough records in the crate.' }); return }
    const my = ++this.token
    this.tracks = tracks
    this.spec = spec
    this.rng = new Mulberry32((seed + 7919) >>> 0)
    this.aIdx = spec.a; this.bIdx = spec.b
    this.used = new Set([spec.a, spec.b])
    const ta = tracks[spec.a], tb = tracks[spec.b]
    this.masterRate = mode === 'endless' ? Crate.endlessMasterRate(this.rng, tracks, spec.genre, spec.a) : 1 + spec.pitchA
    const holdTarget = mode === 'endless' ? Scoring.endlessHoldBeats : (lesson?.hold ?? Scoring.holdBeats)
    Object.assign(this, { trace: [], chain: [], totalLock: 0, lostTo: '', ranOut: false, snap: null, swapReady: false, cutUntil: 0, firstTrackId: ta.id, replaying: false, nudge: 0, nudgeTarget: 0, keyNudge: 0, zone: null, tStart: null, hold: [], lastBeatN: -1, touches: 0, lastTempoSign: 0, overshootUntil: 0,
      lastDetent: 0, clockAt: null, deadline: null, knocked: false, autoStarted: false, lastOffset: null, dropMissUntil: 0, runScore: 0, mult: 1, sentRate: NaN })
    this.patch({ a: ta, b: tb, holdTarget, holdLeft: holdTarget, clockLeft: lesson?.clock ?? 0 })
    try {
      if (engine.mi !== 0) engine.swap()
      engine.master(1, 1)
      engine.stop()
      let last = -1
      engine.onProgress = () => {
        if (my !== this.token) return
        const pa = Math.round((engine.progress.get(ta.id) ?? 0) * 100), pb = Math.round((engine.progress.get(tb.id) ?? 0) * 100)
        if (this.v.phase === 'loading' && pa !== last) { last = pa; this.patch({ status: `Pulling record A... ${pa}%` }) }
        else if (this.v.phase !== 'loading' && this.v.bLoading && pb !== last) { last = pb; this.patch({ status: `Cueing record B... ${pb}%` }) }
      }
      const { incoming } = await engine.loadPair(ta, tb)
      // lessons that start with B already playing need it straight away
      if (lesson && lesson.start !== 'cued') await incoming
      else {
        this.patch({ bLoading: true })
        incoming.then(() => { if (my === this.token) { engine.onProgress = null; this.patch({ bLoading: false, status: 'A is playing. Hold record B and let go on the one, or hit Drop.' }) } })
          .catch(() => { if (my === this.token) this.patch({ phase: 'error', error: 'Record B didn\'t load. Check your connection and try again.' }) })
        if (my !== this.token) return
        this.ready(true)
        return
      }
    } catch (e: any) {
      if (my === this.token) this.patch({ phase: 'error', error: 'The records didn\'t load. Check your connection and try again.' })
      return
    }
    engine.onProgress = null
    if (my !== this.token) return
    this.patch({ bLoading: false })
    this.ready(false)
  }

  private ready(bPending: boolean) {
    const l = this.v.lesson
    engine.send({ t: 'resetEvents' })
    engine.onBeat = (e) => this.onBeat(e)
    const lessonGain = 0.7
    engine.setA({ rate: this.masterRate, targetRate: this.masterRate, gain: 0, targetGain: lessonGain, gainSlew: 0.002, pan: 0, hats: !!l?.hats, scrubbing: false })
    engine.setB({ rate: 1, targetRate: 1, gain: 0, targetGain: lessonGain, gainSlew: 0.002, pan: 0, hats: !!l?.hats, playing: false, scrubbing: false })
    this.applyMix()
    engine.send({ t: 'cue', role: 'a' })
    engine.send({ t: 'cue', role: 'b' })
    const now = performance.now() / 1000
    this.introUntil = now + (l ? 6.5 : 0)
    if (l?.clock) this.clockAt = this.introUntil + l.clock
    engine.setA({ playing: true })
    this.patch({ phase: 'ready', coach: l?.intro ?? '', status: bPending ? 'Cueing record B...' : 'A is playing. Hold record B and let go on the one, or hit Drop.' })
    if (l && l.start !== 'cued') {
      const out = l.start === 'offBeat' ? (this.rng.next() < 0.5 ? -0.2 : 0.2) : 0
      engine.send({ t: 'placeB', beats: 1 + out, rate: 1 + this.v.pitch })
      engine.setB({ gain: 0 })
      this.autoStarted = true
      this.beginMix()
    }
    if (this.v.mode === 'endless') this.armRunOut()
    this.loop()
  }

  private armRunOut() {
    const total = Scoring.runOut(this.v.mixes)
    this.deadline = performance.now() / 1000 + total
    this.lastCountdown = 99
    this.patch({ runOutTotal: total, runOutLeft: total })
  }

  // ---------------------------------------------------------------- the controls

  dropOrRecue() {
    if (this.v.phase === 'mix' && this.v.bOn) {
      this.zone = null
      engine.setB({ scrubbing: false, playing: false })
      engine.send({ t: 'cue', role: 'b' })
      this.nudge = 0; this.nudgeTarget = 0
      this.patch({ phase: 'ready', bOn: false, grabbing: false, touchLabel: '', status: 'Needle lifted. Hold the record and let go on the one, or hit Drop.' })
      haptics.tick()
      return
    }
    if (this.v.phase !== 'ready' || this.v.bLoading) return
    engine.send({ t: 'cue', role: 'b' })
    engine.setB({ rate: 1 + this.v.pitch, targetRate: 1 + this.v.pitch, gain: 0, playing: true })
    this.sentRate = 1 + this.v.pitch
    this.beginMix()
  }

  private beginMix() {
    const l = this.v.lesson
    if (l?.oneOnly && !this.autoStarted && this.v.phase === 'ready') {
      // B's one has to land on A's one. Check where it landed from the live phases.
      setTimeout(() => {
        const s = engine.live()
        if (!s || this.v.phase !== 'mix' || !this.v.bOn) return
        let k = Math.round(s.a.phase - s.b.phase) % 4
        if (k < 0) k += 4
        if (k !== 0) {
          this.dropMissUntil = performance.now() / 1000 + 4
          this.patch({ dropMiss: `B's one landed on A's beat ${k + 1}. Lift it, wait for light 1, the one, and let go there.` })
          setTimeout(() => { if (this.v.phase === 'mix' && this.v.bOn) this.dropOrRecue() }, 700)
        }
      }, 60)
    }
    if (this.tStart === null) this.tStart = performance.now() / 1000
    if (this.v.mode === 'endless') this.armHazards()
    this.patch({ phase: 'mix', bOn: true, status: 'Galloping kicks? Ride the pitch. Hold the record to move it, brush the edge to nudge.' })
    engine.play('drop', 0.25)
    haptics.drop()
  }

  lockIn() {
    if (this.v.phase !== 'mix' || !this.v.bOn || this.tStart === null) return
    this.zone = null
    engine.setB({ scrubbing: false })
    this.nudge = 0; this.nudgeTarget = 0; this.keyNudge = 0
    this.sendRate(1 + this.v.pitch)
    this.lockTime = Math.max(0, performance.now() / 1000 - this.tStart)
    this.deadline = null
    this.lockBeat = this.lastBeatN
    engine.onSnap = (sn) => { this.snap = sn }
    engine.send({ t: 'snap' })
    this.hold = []
    this.holdStart = performance.now() / 1000
    this.patch({ phase: 'hold', grabbing: false, touchLabel: '', holdLeft: this.v.holdTarget, elapsed: this.lockTime, status: this.v.lesson?.ride ? 'Keep riding it.' : 'Hands off.' })
    engine.play('lock', 0.35)
    haptics.lock()
  }

  /** Headphone mix, as on the iPhone: 0 is all cue (B), 1 is all master (A). Split puts A in the right ear, B in the left. */
  applyMix() {
    const m = this.v.cueMix
    engine.setA({ targetGain: Math.min(1, 2 * m) * 0.7, pan: this.v.splitCue ? 1 : 0 })
    engine.setB({ targetGain: Math.min(1, 2 * (1 - m)) * 0.7, pan: this.v.splitCue ? -1 : 0 })
  }
  setCueMix(m: number) { this.patch({ cueMix: Math.max(0, Math.min(1, m)) }); if (this.v.phase !== 'loading' && this.v.phase !== 'swap') this.applyMix() }
  toggleSplit() { this.patch({ splitCue: !this.v.splitCue }); haptics.tick(); if (this.v.phase !== 'loading') this.applyMix() }

  canPitch() { return (this.v.phase === 'ready' || this.v.phase === 'mix' || this.handsInHold) && !this.faderLocked }

  setPitch(p: number, gesture = true) {
    if (!this.canPitch()) return
    let v = Math.max(-0.08, Math.min(0.08, p))
    if (this.sticky) v = Math.round(v / 0.0025) * 0.0025
    const detent = Math.round(v / 0.005)
    if (detent !== this.lastDetent) { this.lastDetent = detent; detent === 0 ? haptics.firm(gesture) : haptics.tick(gesture) }
    this.patch({ pitch: v })
  }
  fineStep(d: number) {
    if (!this.canPitch()) return
    if (this.sticky) d = Math.sign(d) * 0.0025
    const v = Math.max(-0.08, Math.min(0.08, this.v.pitch + d))
    this.lastDetent = Math.round(v / 0.005)
    haptics.tick()
    this.patch({ pitch: v })
  }

  /** Arrow keys: hold to push or drag, like a finger on the edge. */
  keyNudgeSet(dir: number) {
    if (!(this.v.phase === 'mix' && this.v.bOn) && !this.nudgeInHold) { this.keyNudge = 0; return }
    if (dir !== 0 && this.keyNudge === 0) { this.touches++; haptics.tick() }
    this.keyNudge = dir * 0.03
    this.patch({ touchLabel: dir > 0 ? 'PUSH' : dir < 0 ? 'DRAG' : '' })
  }

  platterBegan(z: 'grab' | 'edge') {
    const ph = this.v.phase
    if (ph === 'ready') {
      if (z !== 'grab' || this.v.bLoading) return
      this.zone = 'grab'
      engine.send({ t: 'cue', role: 'b' })
      engine.setB({ rate: 0, targetRate: 1 + this.v.pitch, gain: 0, playing: true })
      engine.send({ t: 'scrubStart' })
      this.lastScrubBeat = Math.floor(engine.live()?.b.phase ?? 0)
      this.patch({ grabbing: true, touchLabel: 'HOLDING' })
      haptics.tick()
    } else if (this.nudgeInHold && z === 'edge') {
      this.zone = z; this.touches++; haptics.tick()
    } else if (ph === 'mix' && this.v.bOn) {
      this.zone = z; this.touches++
      if (z === 'grab') {
        engine.send({ t: 'scrubStart' })
        this.lastScrubBeat = Math.floor(engine.live()?.b.phase ?? 0)
        this.patch({ grabbing: true, touchLabel: 'HOLDING' })
      }
      haptics.tick()
    }
  }

  /** `angle` in radians since the last call, clockwise positive. */
  platterMoved(angle: number, dt: number) {
    const z = this.zone
    if (!z) return
    if (z === 'grab') {
      engine.send({ t: 'scrubBy', samples: angle / (2 * Math.PI) * 1.8 * 44100 })
    } else if ((this.v.phase === 'mix' || this.nudgeInHold) && dt > 0) {
      this.nudgeTarget = Math.max(-0.1, Math.min(0.1, angle / dt * 0.028))
      this.lastMove = performance.now() / 1000
      const label = this.nudgeTarget > 0.004 ? 'PUSH' : this.nudgeTarget < -0.004 ? 'DRAG' : ''
      if (label !== this.v.touchLabel) this.patch({ touchLabel: label })
    }
  }

  platterEnded() {
    const z = this.zone
    if (!z) return
    this.zone = null
    if (z === 'grab') {
      engine.setB({ targetRate: 1 + this.v.pitch })
      engine.send({ t: 'scrubEnd' })
      this.sentRate = 1 + this.v.pitch
      this.patch({ grabbing: false, touchLabel: '' })
      if (this.v.phase === 'ready') this.beginMix()
      else haptics.tick()
    } else {
      this.nudgeTarget = 0
      if (this.v.touchLabel) this.patch({ touchLabel: '' })
    }
  }

  quit() {
    if (this.v.mode === 'endless' && this.v.mixes > 0 && this.v.phase !== 'done') { this.finishEndless(false); return }
    this.leave()
  }

  leave() {
    this.token++
    this.replayToken++
    engine.stopCrowd()
    this.stopLoop()
    engine.onBeat = null
    engine.master(0)
    setTimeout(() => engine.stop(), 500)
  }

  // ---------------------------------------------------------------- the loop

  private sendRate(r: number) {
    if (Math.abs(r - this.sentRate) > 1e-7) { this.sentRate = r; engine.setB({ targetRate: r }) }
  }

  private stopLoop() { cancelAnimationFrame(this.raf); this.raf = 0; haptics.cancelPulse() }
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    this.tick()
  }

  private tick() {
    const ph = this.v.phase
    if (!(ph === 'ready' || ph === 'mix' || ph === 'hold')) return
    const now = performance.now() / 1000
    const l = this.v.lesson
    const p: Partial<View> = {}

    if (ph === 'hold' && l?.wander) {
      const t = now - this.holdStart
      engine.setA({ targetRate: this.masterRate * (1 + l.wander * Math.sin(2 * Math.PI * t / 14) + l.wander * 0.4 * Math.sin(2 * Math.PI * t / 5.3)) })
    }
    if (ph === 'mix' || this.handsInHold || this.nudgeInHold) {
      if (now - this.lastMove > 0.09) this.nudgeTarget = 0
      const target = this.nudgeTarget + this.keyNudge
      this.nudge += (target - this.nudge) * 0.35
      if (Math.abs(this.nudge) < 0.0004) this.nudge = 0
      let wobble = 0
      if (this.v.mode === 'endless' && this.v.hazards.includes('wobblyPlatter')) wobble = 0.0045 * Math.sin(now * 0.9) + 0.002 * Math.sin(now * 2.3)
      if (!this.zone || this.zone === 'edge') this.sendRate(1 + this.v.pitch + this.nudge + wobble)
      if (this.v.mode === 'endless' && this.v.bOn && ph === 'mix') this.hazardTick(now)
    }
    if ((ph === 'mix' || ph === 'ready') && this.tStart !== null) {
      const e = now - this.tStart
      if (Math.abs(e - this.v.elapsed) >= 0.1) p.elapsed = e
    }
    if (this.clockAt !== null && (ph === 'ready' || ph === 'mix')) {
      const left = Math.max(0, this.clockAt - now)
      if (Math.abs(left - this.v.clockLeft) >= 0.1) p.clockLeft = left
      if (left <= 0) { this.clockAt = null; this.hold = []; this.finishLesson(true); return }
    }
    if (this.v.mode === 'endless' && this.deadline !== null && (ph === 'ready' || ph === 'mix')) {
      const left = this.deadline - now
      if (Math.abs(left - this.v.runOutLeft) >= 0.1) p.runOutLeft = Math.max(0, left)
      const whole = Math.ceil(left)
      if (whole <= 5 && whole > 0 && whole !== this.lastCountdown) { this.lastCountdown = whole; haptics.tick(false); engine.play('click_0', 0.2) }
      if (left <= 0) { this.zone = null; engine.setB({ scrubbing: false }); this.loseLife('The record ran out'); return }
    }
    const live = engine.live()
    if (this.v.grabbing && live) {
      const bb = Math.floor(live.b.phase)
      if (bb !== this.lastScrubBeat) { this.lastScrubBeat = bb; engine.play('click_0', 0.12); haptics.tick(false) }
    }
    // the beat lights follow what you hear, so step back by the output lag
    if (live && live.a.playing) {
      const beatMs = 60000 / ((60 * engine.sr / live.a.spb) * live.a.rate)
      const heard = live.a.phase - engine.lagMs / beatMs
      const light = heard < 0 ? -1 : Math.floor(heard) % 4
      if (light !== this.v.beatLight) p.beatLight = light
    }
    if (this.dropMissUntil && now > this.dropMissUntil) { this.dropMissUntil = 0; p.dropMiss = '' }
    const drift = (ph === 'mix' && this.v.bOn && !this.v.grabbing) ? this.lastOffset : null
    if (drift !== this.v.drift) p.drift = drift
    if (now - this.coachAt > 0.5) {
      this.coachAt = now
      const c = this.coachCall(now)
      if (c !== this.v.coach) p.coach = c
    }
    if (Object.keys(p).length) this.patch(p)
  }

  private onBeat(e: BeatEvent) {
    this.lastBeatN = e.n
    this.pulse(e)
    if (e.off === null) { this.lastOffset = null; return }
    this.lastOffset = e.off
    const ph = this.v.phase
    if (ph === 'mix' || ph === 'hold') this.trace.push({ beat: e.n, off: e.off })
    if (ph === 'hold' && e.n > this.lockBeat) {
      this.hold.push(e.off)
      const l = this.v.lesson
      const left = Math.max(0, this.v.holdTarget - this.hold.length)
      this.patch({ holdLeft: left })
      if (l?.knockAt && !this.knocked && this.hold.length === l.knockAt) {
        this.knocked = true
        engine.send({ t: 'shiftB', beats: (this.rng.next() < 0.5 ? -1 : 1) * 0.22 })
        haptics.wreck()
        engine.play('thunk_0', 0.5)
      }
      if (this.hold.length >= this.v.holdTarget) {
        if (this.v.mode === 'endless') this.endlessHoldDone()
        else if (this.v.mode === 'lesson') this.finishLesson(false)
        else this.finish()
      }
    }
  }

  /** Book the next beat's taps now, so they land with the kicks instead of after them. */
  private pulse(e: BeatEvent) {
    const ph = this.v.phase, s = engine.live()
    if (!s || !(ph === 'ready' || ph === 'mix' || ph === 'hold')) return
    const p = nextPulse(e, s.a, s.b, engine.sr)
    if (p) haptics.pulse(engine.heardAt(e.when) + p.inMs, p.taps)
  }

  /** What the coach says. In scored modes it only says what you can already hear. */
  private coachCall(now: number): string {
    const v = this.v, l = v.lesson
    if (v.phase === 'hold') return v.status
    if (l && now < this.introUntil) return l.intro
    if (v.dropMiss) return v.dropMiss
    if (v.phase === 'ready' && v.bLoading && !(l && now < this.introUntil)) return v.status
    if (!l?.coach) {
      if (v.phase === 'ready') return l ? 'Hold record B and let go on the one, or hit Drop.' : (v.mode === 'endless' && v.mixes > 0 ? 'Next record is cued. Drop it on the one.' : 'A is playing. Hold B and let go on the one, or hit Drop.')
      return l ? 'Your ears now. Lock it in when it sits.' : 'Ride the pitch. Brush the edge to nudge. Lock it in when it sits.'
    }
    if (v.phase === 'ready') return 'Hold record B, wait for light 1, and let go. Or hit Drop on the one.'
    const a = v.a!, b = v.b!
    const tempoOff = (b.bpm * (1 + v.pitch)) / (a.bpm * this.masterRate) - 1
    const sign = Math.abs(tempoOff) < 0.0012 ? 0 : tempoOff > 0 ? 1 : -1
    if (sign !== 0 && this.lastTempoSign !== 0 && sign !== this.lastTempoSign && !this.faderLocked) this.overshootUntil = now + 2.5
    if (sign !== 0) this.lastTempoSign = sign
    if (now < this.overshootUntil) return "You went past it. Good, that's the bounce. Now come back half as far."
    if (!this.faderLocked) {
      if (Math.abs(tempoOff) > 0.004) return tempoOff < 0 ? 'B is running slow. Slide the pitch fader down, towards +8.' : 'B is running fast. Slide the pitch fader up, towards −8.'
      if (Math.abs(tempoOff) > 0.0012) return tempoOff < 0 ? 'Nearly. B is a hair slow. Nudge the fader towards +8.' : 'Nearly. B is a hair fast. Nudge the fader towards −8.'
    }
    const off = this.lastOffset
    if (off === null) return 'Listening...'
    if (Math.abs(off) > 25) return off > 0 ? "B's kick lands early. Drag it back: ← or brush the edge anticlockwise." : "B's kick lands late. Push it on: → or brush the edge clockwise."
    return "That's sitting. Hit LOCK IT IN and take your hands off."
  }

  // ---------------------------------------------------------------- finishing

  private baseRun(): Run {
    const s = Scoring.score(this.lockTime, this.hold)
    const a = this.v.a!, b = this.v.b!
    return {
      ts: Date.now(), day: Days.key(), mode: this.v.mode, seed: this.spec!.seed, a: a.id, b: b.id,
      lock: Math.round(this.lockTime * 10) / 10, held: s.held, time: s.time, grade: s.grade, pts: s.pts, touches: this.touches,
      tempoOff: Math.round(((b.bpm * (1 + this.v.pitch)) / (a.bpm * this.masterRate) - 1) * 10000) / 100, beats: Scoring.beatStates(this.hold),
    }
  }

  private extras() {
    const a = this.v.a!
    return { trace: [...this.trace], lockBeat: this.lockBeat, halfBeatMs: 30000 / (a.bpm * this.masterRate), canReplay: !!this.snap }
  }

  private end(result: Result) {
    this.stopLoop()
    engine.stopCrowd()
    engine.master(0)
    setTimeout(() => { if (this.v.phase === 'done' && !this.replaying) engine.stop() }, 600)
    this.patch({ phase: 'done', result, draft: null, alert: '' })
  }

  private finish() {
    const run = this.baseRun()
    const daily = this.v.mode === 'daily'
    if (daily) run.tryNo = this.v.tryNo
    store.addRun(run)
    const rode = run.held >= Scoring.cleanSingleBeats
    const xp = 10 + (({ Locked: 30, 'Riding It': 20, Galloping: 10 } as Record<string, number>)[run.grade] ?? 0) + (daily && rode ? 20 : 0)
    store.addXp(xp)
    rode ? (haptics.success(), engine.play('right', 0.4)) : (haptics.wreck(), engine.play('wrong', 0.4))
    this.end({ mode: this.v.mode, run, hold: this.hold, held: run.held, of: this.v.holdTarget, grade: run.grade, time: run.time, lock: this.lockTime, rode, tryNo: daily ? this.v.tryNo : undefined, a: this.v.a!, b: this.v.b!, xp, flash: rode, ...this.extras() })
  }

  private finishLesson(ranOut: boolean) {
    const l = this.v.lesson!
    const run = this.baseRun()
    run.lessonId = l.id
    const passed = !ranOut && run.held >= l.pass
    run.passed = passed
    store.addRun(run)
    const firstClear = !store.get().passed.includes(l.id)
    const xp = passed ? (firstClear ? 25 : 10) : 5
    if (passed) store.pass(l.id)
    store.addXp(xp)
    passed ? (haptics.success(), engine.play('right', 0.4)) : (haptics.wreck(), engine.play('wrong', 0.4))
    this.end({ mode: 'lesson', run, hold: this.hold, held: run.held, of: this.v.holdTarget, grade: passed ? 'Passed' : (ranOut ? 'Out of time' : 'Not yet'), time: run.time, lock: this.lockTime, rode: passed, lesson: l, passed, a: this.v.a!, b: this.v.b!, first: this.v.first, xp, ...this.extras() })
  }

  /** Replay ten seconds of the blend from the moment you locked it in. */
  private replaying = false
  playBlend() {
    if (!this.snap || this.v.phase !== 'done') return
    const my = ++this.replayToken
    this.replaying = true
    engine.send({ t: 'restore', ...this.snap })
    setTimeout(() => { if (my === this.replayToken) { engine.master(0); setTimeout(() => { if (my === this.replayToken) { this.replaying = false; engine.stop() } }, 600) } }, 10000)
  }
  private replayToken = 0

  // ---------------------------------------------------------------- endless (Game.swift)

  private armHazards() {
    const now = performance.now() / 1000
    this.mixStartedAt = now
    this.nextSkipAt = now + 4 + this.rng.next() * 4
    this.nextCutAt = now + 6 + this.rng.next() * 5
    this.cutUntil = 0
    if (this.v.mode === 'endless' && this.v.hazards.includes('heckler')) engine.startCrowd()
  }

  private hazardTick(now: number) {
    const hz = this.v.hazards
    if (hz.includes('brokenNeedle') && now >= this.nextSkipAt && !this.v.grabbing) {
      engine.send({ t: 'shiftB', beats: this.rng.next() < 0.5 ? 0.5 : -0.5 })
      this.nextSkipAt = now + 5 + this.rng.next() * 4
      this.flashAlert('NEEDLE SKIPPED!'); haptics.firm(false)
    }
    if (hz.includes('powerCut')) {
      if (this.cutUntil === 0 && now >= this.nextCutAt) {
        const bar = 4 * 60 / Math.max(60, this.v.a!.bpm * this.masterRate)
        this.cutUntil = now + bar; engine.master(0); this.flashAlert('POWER CUT')
      } else if (this.cutUntil > 0 && now >= this.cutUntil) {
        this.cutUntil = 0; engine.master(1); this.nextCutAt = now + 7 + this.rng.next() * 5
      }
    }
    if (hz.includes('heckler')) engine.crowdLevel(Math.min(0.45, 0.08 + (now - this.mixStartedAt) * 0.012))
  }

  private flashAlert(text: string) {
    this.patch({ alert: text })
    setTimeout(() => { if (this.v.alert === text) this.patch({ alert: '' }) }, 1300)
  }

  private endlessHoldDone() {
    const tb = this.v.b!
    const held = this.hold.filter(v => Math.abs(v) <= Scoring.toleranceMs).length
    const passed = held >= Scoring.endlessPassBeats
    const points = passed ? Math.round(Scoring.endlessMixScore(this.lockTime, this.mult) * Endless.multiplier(this.v.hazards)) : 0
    this.chain.push({ id: this.chain.length, title: tb.title, lock: Math.round(this.lockTime * 10) / 10, held, points, mult: this.mult, states: Scoring.beatStates(this.hold) })
    this.totalLock += this.lockTime
    if (this.cutUntil) { this.cutUntil = 0; engine.master(1) }
    engine.stopCrowd()
    if (!passed) { this.loseLife(this.v.hazards.length ? HAZARDS[this.v.hazards[this.v.hazards.length - 1]].title : 'A loose hold'); return }
    const mixes = this.v.mixes + 1
    this.runScore += points
    this.mult = held >= Scoring.endlessCleanBeats ? Math.min(Scoring.maxMultiplier, this.mult + 1) : 1
    haptics.success(); engine.play('right', 0.35)
    let draft: DraftCard[] | null = null
    if (mixes % Endless.draftEvery === 0) draft = Endless.draft(this.v.hazards, Math.max(store.get().bestHeat ?? 0, this.v.heat), this.rng)
    this.patch({ mixes, score: this.runScore, multiplier: this.mult, draft, status: 'Locked. That record is the room now. Next one coming up...' })
    this.swapToNext()
  }

  /** A wreck or a run-out costs a life. Same incoming record, go again. */
  private loseLife(cause: string) {
    this.lostTo = cause
    const lives = this.v.lives - 1
    this.mult = 1
    haptics.wreck(); engine.play('wrong', 0.4)
    if (cause === 'The record ran out' && lives <= 0) this.ranOut = true
    if (lives <= 0) { this.patch({ lives: 0, multiplier: 1 }); this.finishEndless(true); return }
    this.zone = null
    engine.setB({ scrubbing: false, playing: false })
    engine.send({ t: 'cue', role: 'b' })
    engine.master(1); this.cutUntil = 0; engine.stopCrowd()
    this.tStart = null; this.hold = []; this.trace = []; this.nudge = 0; this.nudgeTarget = 0; this.lastDetent = 0; this.sentRate = NaN
    const msg = `Wrecked it. ${lives} ${lives === 1 ? 'life' : 'lives'} left. Same record, go again.`
    this.patch({ lives, multiplier: 1, phase: 'ready', bOn: false, grabbing: false, touchLabel: '', pitch: 0, elapsed: 0, holdLeft: this.v.holdTarget, status: msg, coach: msg })
    this.flashAlert(lives === 1 ? 'LAST LIFE' : 'LOST A LIFE')
    this.armRunOut()
  }

  pickDraft(card: DraftCard) {
    if (!this.v.draft) return
    let hazards = [...this.v.hazards], lives = this.v.lives, heat = this.v.heat
    if (card.kind === 'hazard') { hazards.push(card.hazard); heat = Math.max(heat, hazards.length); if (heat > (store.get().bestHeat ?? 0)) store.set({ bestHeat: heat }); haptics.lock() }
    else { lives = Math.min(Endless.lives, lives + 1); hazards = hazards.slice(0, -1); haptics.tick() }
    this.patch({ draft: null, hazards, lives, heat })
    this.resumeAfterSwap()
  }

  /** The record you just mixed in becomes the room. The old one fades out and a new one is cued. */
  private swapToNext() {
    const my = this.token
    this.patch({ phase: 'swap', bOn: false })
    engine.swap()
    this.masterRate = 1 + this.v.pitch
    // the old master (now on the free deck) fades out slowly
    engine.setB({ targetGain: 0, gainSlew: 0.00004 })
    this.aIdx = this.bIdx
    this.used.add(this.aIdx)
    const newMaster = this.v.b!
    this.tStart = null; this.lastDetent = 0; this.sentRate = NaN; this.snap = null
    this.patch({ a: newMaster, pitch: 0, elapsed: 0, holdLeft: this.v.holdTarget })
    const effBpm = newMaster.bpm * this.masterRate
    let next = Crate.nextTrack(this.rng, this.tracks, this.spec!.genre, this.used, effBpm)
    if (next === null) { this.used = new Set([this.aIdx]); next = Crate.nextTrack(this.rng, this.tracks, this.spec!.genre, this.used, effBpm) }
    if (next === null) { this.finishEndless(false); return }
    const nb = this.tracks[next]
    engine.prefetch(nb)
    setTimeout(async () => {
      if (my !== this.token || this.v.phase !== 'swap') return
      engine.setB({ playing: false })
      try { await engine.loadIncoming(nb) } catch { if (my === this.token) this.finishEndless(false); return }
      if (my !== this.token || this.v.phase !== 'swap') return
      engine.setB({ rate: 1, targetRate: 1, gain: 0, gainSlew: 0.002, playing: false, scrubbing: false })
      engine.send({ t: 'cue', role: 'b' })
      this.bIdx = next!; this.used.add(next!)
      this.trace = []; this.hold = []
      this.patch({ b: nb })
      this.swapReady = true
      this.resumeAfterSwap()
    }, 2400)
  }

  /** The next record is loaded; once any pick-a-card break is settled, it's cued and the clock starts. */
  private resumeAfterSwap() {
    if (!this.swapReady || this.v.draft || this.v.phase !== 'swap') return
    this.swapReady = false
    engine.send({ t: 'resetEvents' })
    this.patch({ phase: 'ready', status: `Mix ${this.v.mixes + 1}. Next record is cued. Hold it or hit Drop.` })
    this.armRunOut()
    this.applyMix()
    haptics.tick(false)
  }

  private finishEndless(wrecked: boolean) {
    const mixes = this.v.mixes
    const total = Math.round(this.totalLock * 10) / 10
    const run = this.baseRun()
    run.a = this.firstTrackId; run.lock = total; run.time = total; run.held = this.chain.length ? this.chain[this.chain.length - 1].held : 0
    run.grade = Endless.chainGrade(mixes); run.mixes = mixes; run.score = this.runScore
    store.addRun(run)
    if (mixes > store.get().bestEndless) store.set({ bestEndless: mixes })
    const xp = Math.min(150, 10 + 12 * mixes)
    store.addXp(xp)
    wrecked ? haptics.wreck() : haptics.success()
    this.end({ mode: 'endless', run, hold: this.hold, held: run.held, of: this.v.holdTarget, grade: run.grade, time: total, lock: total, rode: mixes > 0, mixes, score: this.runScore, a: this.v.a!, b: this.v.b!, xp,
      chain: [...this.chain], hazards: [...this.v.hazards], heat: this.v.heat, lostTo: wrecked ? this.lostTo : undefined, ranOut: this.ranOut, wrecked, ...this.extras(), trace: this.ranOut ? [] : [...this.trace] })
  }
}

export const game = new MixGame()
export const useMix = () => useSyncExternalStore(game.subscribe, game.get)
if (typeof window !== 'undefined') (window as any).__tw = { game, engine }
