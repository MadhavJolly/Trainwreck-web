// The audio side: one AudioContext, the mixer worklet, and decoded records.
import type { Track } from './core'
import { NATIVE } from './platform'

export type DeckState = { phase: number; rate: number; playing: boolean; spb: number; fb: number; scrubbing?: boolean }
export type MixState = { time: number; mi: number; a: DeckState; b: DeckState }
export type BeatEvent = { n: number; off: number | null; when: number }

const BASE = import.meta.env.BASE_URL

class Engine {
  ctx: AudioContext | null = null
  node: AudioWorkletNode | null = null
  mi = 0
  state: MixState | null = null
  stateAt = 0
  onBeat: ((e: BeatEvent) => void) | null = null
  onSnap: ((s: any) => void) | null = null
  private cache = new Map<string, Promise<ArrayBuffer>>()
  private sfx = new Map<string, AudioBuffer>()
  private ready: Promise<void> | null = null
  sfxReady: Promise<void> = Promise.resolve()

  /** Must be called from a tap or key press the first time, so the browser lets audio start. */
  start(): Promise<void> {
    if (this.ready) { this.ctx?.resume(); return this.ready }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    const ctx: AudioContext = new AC({ latencyHint: 'interactive' })
    this.ctx = ctx
    // in the iPhone app, play like a music app: the silent switch shouldn't mute the records
    if (NATIVE) try { (navigator as any).audioSession.type = 'playback' } catch { /* older iOS */ }
    ctx.resume()
    // a call or a trip to the home screen interrupts the audio: pick it back up on return
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ctx.resume().catch(() => {}) })
    this.ready = ctx.audioWorklet.addModule(BASE + 'mixer-worklet.js').then(() => {
      const node = new AudioWorkletNode(ctx, 'tw-mixer', { numberOfInputs: 0, outputChannelCount: [2] })
      node.connect(ctx.destination)
      node.port.onmessage = (e) => {
        const m = e.data
        if (m.t === 'state') {
          this.state = m; this.stateAt = performance.now()
          // how far wall time runs ahead of audio time, smoothed: the audio clock moves in steps
          const o = Date.now() - ctx.currentTime * 1000
          this.wallOffset = Math.abs(o - this.wallOffset) > 60 ? o : this.wallOffset + (o - this.wallOffset) * 0.05
        }
        else if (m.t === 'beat') this.onBeat?.(m)
        else if (m.t === 'snap') this.onSnap?.(m)
      }
      this.node = node
      // sounds load in the background: nothing waits on them except the sound check
      this.sfxReady = Promise.all(['click_0', 'click_1', 'click_2', 'drop', 'lock', 'right', 'wrong', 'thunk_0', 'pop_0', 'crowd'].map(n => this.loadSfx(n))).then(() => {})
    })
    return this.ready
  }

  private wallOffset = 0
  /** The Date.now() time at which something rendered at this audio time is heard. */
  heardAt(ctxTime: number) { return ctxTime * 1000 + this.wallOffset + this.lagMs }

  get sr() { return this.ctx?.sampleRate ?? 44100 }

  /** Output lag in ms: what the mixer renders now is heard this much later. */
  get lagMs() {
    const c = this.ctx as any
    if (!c) return 0
    return ((c.outputLatency || 0) + (c.baseLatency || 0)) * 1000
  }

  send(m: any) { this.node?.port.postMessage(m) }

  /** Compressed bytes only (about 1.4MB a record). Decoded audio is never cached: it is 30x bigger. */
  private bytes(t: Track): Promise<ArrayBuffer> {
    let p = this.cache.get(t.id)
    if (!p) {
      p = this.fetchWithProgress(BASE + 'tracks/' + t.file, t.id)
      p.catch(() => this.cache.delete(t.id))
      this.cache.set(t.id, p)
      // keep the cache small: the last six records
      if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value as string)
    }
    return p
  }

  /** Bytes received so far for the records being loaded, 0 to 1. */
  progress = new Map<string, number>()
  onProgress: (() => void) | null = null
  private async fetchWithProgress(url: string, id: string): Promise<ArrayBuffer> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 25000)
    try {
      const r = await fetch(url, { signal: ctrl.signal })
      // the iPhone app hands bundled records over with no status code, so judge those by their bytes
      if (NATIVE) { const ab = await r.arrayBuffer(); if (!ab.byteLength) throw new Error('Empty record ' + url); this.progress.set(id, 1); this.onProgress?.(); return ab }
      if (!r.ok) throw new Error('Could not fetch ' + url)
      const total = Number(r.headers.get('content-length')) || 0
      if (!r.body || !total) { const ab = await r.arrayBuffer(); this.progress.set(id, 1); this.onProgress?.(); return ab }
      const reader = r.body.getReader()
      const out = new Uint8Array(total)
      let got = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        out.set(value, got); got += value.length
        this.progress.set(id, got / total); this.onProgress?.()
      }
      return out.buffer
    } finally { clearTimeout(timer) }
  }

  /** Warm the download without waiting. */
  prefetch(t: Track) { this.bytes(t).catch(() => {}) }

  private async loadInto(deck: number, t: Track) {
    const ab = await this.bytes(t)
    // decodeAudioData detaches its input, so give it a copy and keep the cached bytes
    const buf = await this.ctx!.decodeAudioData(ab.slice(0))
    const s = this.sr / 44100
    const length = Math.min(buf.length - 2, Math.round(t.loop * s))
    // 16-bit is plenty for playback and halves the memory; transferred, not copied, to the audio thread
    const toI16 = (src: Float32Array) => { const o = new Int16Array(length + 1); for (let i = 0; i <= length; i++) { const v = src[i]; o[i] = v >= 1 ? 32767 : v <= -1 ? -32768 : v * 32767 } return o }
    const left = toI16(buf.getChannelData(0))
    const right = buf.numberOfChannels > 1 ? toI16(buf.getChannelData(1)) : left.slice()
    this.node!.port.postMessage({ t: 'load', deck, left, right, length, spb: 60 / t.bpm * this.sr, firstBeat: t.firstBeat * s }, [left.buffer, right.buffer])
  }

  /** Master first so A can start playing; B keeps downloading. Await `incoming` before B is needed. */
  busy = false
  async loadPair(master: Track, incoming: Track): Promise<{ incoming: Promise<void> }> {
    this.busy = true
    await this.start()
    this.progress.clear()
    // one at a time, so A gets the whole connection and starts sooner
    await this.bytes(master)
    this.prefetch(incoming)
    await this.loadInto(this.mi, master)
    const deck = 1 - this.mi
    const inc = this.loadInto(deck, incoming)
    inc.catch(() => {})
    return { incoming: inc }
  }

  /** Load a record onto the incoming deck only (Endless). */
  async loadIncoming(t: Track) {
    await this.loadInto(1 - this.mi, t)
  }

  swap() { this.mi = 1 - this.mi; this.send({ t: 'swap' }) }

  setA(v: Record<string, any>) { this.send({ t: 'set', role: 'a', v }) }
  setB(v: Record<string, any>) { this.send({ t: 'set', role: 'b', v }) }
  master(target: number, now?: number) { this.send({ t: 'master', target, now }) }
  stop() { this.send({ t: 'stop' }) }

  /** The current state, run forward to now so the screen doesn't stutter between snapshots. */
  live(): MixState | null {
    const s = this.state
    if (!s) return null
    const dt = (performance.now() - this.stateAt) / 1000
    const adv = (d: DeckState) => ({ ...d, phase: d.playing ? d.phase + d.rate * this.sr * dt / d.spb : d.phase })
    return { ...s, a: adv(s.a), b: adv(s.b) }
  }

  private async loadSfx(n: string) {
    try {
      const r = await fetch(BASE + 'sfx/' + n + '.wav')
      this.sfx.set(n, await this.ctx!.decodeAudioData(await r.arrayBuffer()))
    } catch { /* sounds are a nicety */ }
  }

  // the Heckler: a crowd loop whose level rises the longer you take
  private crowd: { src: AudioBufferSourceNode; gain: GainNode } | null = null
  startCrowd() {
    const b = this.sfx.get('crowd'); if (!b || !this.ctx || this.crowd) return
    const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true
    const gain = this.ctx.createGain(); gain.gain.value = 0.08
    src.connect(gain).connect(this.ctx.destination); src.start(); this.crowd = { src, gain }
  }
  crowdLevel(v: number) { if (this.crowd && this.ctx) this.crowd.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2) }
  stopCrowd() { if (!this.crowd || !this.ctx) return; const c = this.crowd; this.crowd = null; c.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); setTimeout(() => { try { c.src.stop() } catch { /* gone */ } }, 600) }

  playAt(n: string, when: number, gain = 0.5) {
    const b = this.sfx.get(n)
    if (!b || !this.ctx) return
    const src = this.ctx.createBufferSource()
    src.buffer = b
    const g = this.ctx.createGain()
    g.gain.value = gain
    src.connect(g).connect(this.ctx.destination)
    src.start(when)
  }

  play(n: string, gain = 0.5) {
    const b = this.sfx.get(n)
    if (!b || !this.ctx) return
    const src = this.ctx.createBufferSource()
    src.buffer = b
    const g = this.ctx.createGain()
    g.gain.value = gain
    src.connect(g).connect(this.ctx.destination)
    src.start()
  }
}

export const engine = new Engine()
