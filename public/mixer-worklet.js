// Trainwreck mixer, ported from Mixer.swift. Two decks, one master, beat events from the master.
// All per-sample smoothing constants are the app's, scaled to this context's sample rate.

class HighPass {
  constructor(sr, cutoff = 500, q = 0.7071) {
    const w = 2 * Math.PI * cutoff / sr
    const alpha = Math.sin(w) / (2 * q)
    const c = Math.cos(w)
    const a0 = 1 + alpha
    this.b0 = ((1 + c) / 2) / a0
    this.b1 = (-(1 + c)) / a0
    this.b2 = ((1 + c) / 2) / a0
    this.a1 = (-2 * c) / a0
    this.a2 = (1 - alpha) / a0
    this.s = new Float32Array(16)
  }
  reset() { this.s.fill(0) }
  process(x, ch) {
    let v = x
    const s = this.s
    for (let stage = 0; stage < 2; stage++) {
      const k = (ch * 2 + stage) * 4
      const y = this.b0 * v + this.b1 * s[k] + this.b2 * s[k + 1] - this.a1 * s[k + 2] - this.a2 * s[k + 3]
      s[k + 1] = s[k]; s[k] = v; s[k + 3] = s[k + 2]; s[k + 2] = y
      v = y
    }
    return v
  }
}

function newDeck(sr) {
  return {
    left: null, right: null, length: 0, spb: sr / 2, firstBeat: 0,
    pos: 0, phase: 0, rate: 1, targetRate: 1, gain: 0, targetGain: 0.7, gainSlew: 0.002,
    pan: 0, playing: false, hats: false, hp: new HighPass(sr), scrubbing: false, scrubTarget: 0,
  }
}

const S16 = 1 / 32767
const K = (v, sr) => 1 - Math.pow(1 - v, 44100 / sr)   // a per-sample slew at 44.1k, at this rate

class Mixer extends AudioWorkletProcessor {
  constructor() {
    super()
    this.sr = sampleRate
    this.decks = [newDeck(this.sr), newDeck(this.sr)]
    this.mi = 0
    this.master = 1
    this.targetMaster = 1
    this.lastBeatA = null
    this.beatCount = 0
    this.kRate = K(0.004, this.sr)
    this.kMaster = K(0.0006, this.sr)
    this.kScrub = 0.004 * 44100 / this.sr
    this.frame = 0
    this.port.onmessage = (e) => this.cmd(e.data)
  }

  get a() { return this.decks[this.mi] }
  get b() { return this.decks[1 - this.mi] }

  cue(d) { d.pos = 0; d.phase = -d.firstBeat / d.spb; d.scrubbing = false }

  cmd(m) {
    const t = m.t
    if (t === 'load') {
      const d = this.decks[m.deck]
      d.left = m.left; d.right = m.right; d.length = m.length; d.spb = m.spb; d.firstBeat = m.firstBeat
      d.playing = false; this.cue(d)
    } else if (t === 'set') {
      // set fields on a role: 'a' (master) or 'b' (incoming)
      const d = m.role === 'a' ? this.a : this.b
      for (const k in m.v) d[k] = m.v[k]
      if (m.v.hats !== undefined) d.hp.reset()
    } else if (t === 'cue') {
      this.cue(m.role === 'a' ? this.a : this.b)
    } else if (t === 'master') {
      if (m.now !== undefined) this.master = m.now
      this.targetMaster = m.target
    } else if (t === 'resetEvents') {
      this.lastBeatA = null; this.beatCount = 0
    } else if (t === 'swap') {
      this.mi = 1 - this.mi; this.lastBeatA = null
    } else if (t === 'scrubStart') {
      const b = this.b; b.scrubTarget = b.phase * b.spb; b.scrubbing = true
    } else if (t === 'scrubBy') {
      this.b.scrubTarget += m.samples * (this.sr / 44100)
    } else if (t === 'scrubEnd') {
      this.b.scrubbing = false
    } else if (t === 'placeB') {
      // put B at a phase against A: the A phase now plus an offset in beats, at a rate
      const a = this.a, b = this.b
      const p = a.phase + m.beats
      const len = Math.max(1, b.length)
      let pos = (b.firstBeat + p * b.spb) % len
      if (pos < 0) pos += len
      b.phase = p; b.pos = pos
      if (m.rate !== undefined) { b.rate = m.rate; b.targetRate = m.rate }
      b.playing = true
    } else if (t === 'shiftB') {
      const b = this.b, len = Math.max(1, b.length)
      b.phase += m.beats
      let pos = (b.pos + m.beats * b.spb) % len
      if (pos < 0) pos += len
      b.pos = pos
    } else if (t === 'snap') {
      // the moment of the lock, for replaying the blend afterwards
      const a = this.a, b = this.b
      this.port.postMessage({ t: 'snap', mi: this.mi, a: { pos: a.pos, phase: a.phase, rate: a.rate }, b: { pos: b.pos, phase: b.phase, rate: b.targetRate } })
    } else if (t === 'restore') {
      this.mi = m.mi; this.lastBeatA = null
      const a = this.a, b = this.b
      for (const [d, v] of [[a, m.a], [b, m.b]]) { d.pos = v.pos; d.phase = v.phase; d.rate = v.rate; d.targetRate = v.rate; d.scrubbing = false; d.gainSlew = 0.002; d.targetGain = 0.7; d.pan = 0; d.hats = false; d.playing = true }
      this.master = 0; this.targetMaster = 1
    } else if (t === 'stop') {
      this.decks[0].playing = false; this.decks[1].playing = false
    }
  }

  process(_in, outputs) {
    const out = outputs[0]
    const L = out[0], R = out[1] || out[0]
    const n = L.length
    const a = this.a, b = this.b
    let m = this.master
    const tm = this.targetMaster
    for (let i = 0; i < n; i++) {
      let oL = 0, oR = 0
      if (a.playing && a.left && a.length > 1) {
        a.rate += (a.targetRate - a.rate) * this.kRate
        a.gain += (a.targetGain - a.gain) * a.gainSlew
        const ip = Math.floor(a.pos), fr = a.pos - ip, ip2 = ip + 1 < a.length ? ip + 1 : 0
        let sl = (a.left[ip] + (a.left[ip2] - a.left[ip]) * fr) * S16
        let sr = (a.right[ip] + (a.right[ip2] - a.right[ip]) * fr) * S16
        if (a.hats) { sl = a.hp.process(sl, 0) * 1.8; sr = a.hp.process(sr, 1) * 1.8 }
        oL += sl * a.gain * (a.pan > 0 ? 1 - a.pan : 1)
        oR += sr * a.gain * (a.pan < 0 ? 1 + a.pan : 1)
        const beat = Math.floor(a.phase)
        if (beat !== this.lastBeatA) {
          if (this.lastBeatA !== null && beat >= 0) {
            let off = null
            if (b.playing && !b.scrubbing && b.length > 1) {
              let d = b.phase - a.phase
              d -= Math.round(d)
              off = d * a.spb / Math.max(0.5, a.rate) / this.sr * 1000
            }
            this.port.postMessage({ t: 'beat', n: this.beatCount, off, when: currentTime + i / this.sr })
            this.beatCount++
          }
          this.lastBeatA = beat
        }
        a.pos += a.rate
        a.phase += a.rate / a.spb
        if (a.pos >= a.length) a.pos -= a.length
      }
      if (b.playing && b.left && b.length > 1) {
        if (b.scrubbing) {
          const err = b.scrubTarget - b.phase * b.spb
          b.rate = Math.max(-6, Math.min(6, err * this.kScrub))
        } else {
          b.rate += (b.targetRate - b.rate) * this.kRate
        }
        b.gain += (b.targetGain - b.gain) * b.gainSlew
        const ip = Math.floor(b.pos), fr = b.pos - ip, ip2 = ip + 1 < b.length ? ip + 1 : 0
        let sl = (b.left[ip] + (b.left[ip2] - b.left[ip]) * fr) * S16
        let sr = (b.right[ip] + (b.right[ip2] - b.right[ip]) * fr) * S16
        if (b.hats) { sl = b.hp.process(sl, 0) * 1.8; sr = b.hp.process(sr, 1) * 1.8 }
        oL += sl * b.gain * (b.pan > 0 ? 1 - b.pan : 1)
        oR += sr * b.gain * (b.pan < 0 ? 1 + b.pan : 1)
        b.pos += b.rate
        b.phase += b.rate / b.spb
        if (b.pos >= b.length) b.pos -= b.length
        if (b.pos < 0) b.pos += b.length
      }
      m += (tm - m) * this.kMaster
      L[i] = Math.max(-1, Math.min(1, oL * m))
      R[i] = Math.max(-1, Math.min(1, oR * m))
    }
    this.master = m
    // a state snapshot for the screen, about 90 times a second
    this.frame += n
    if (this.frame >= 512) {
      this.frame = 0
      this.port.postMessage({ t: 'state', time: currentTime, mi: this.mi,
        a: { phase: a.phase, rate: a.rate, playing: a.playing, spb: a.spb, fb: a.firstBeat },
        b: { phase: b.phase, rate: b.rate, playing: b.playing, scrubbing: b.scrubbing, spb: b.spb, fb: b.firstBeat } })
    }
    return true
  }
}

registerProcessor('tw-mixer', Mixer)
