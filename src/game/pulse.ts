// The beat pulse: both records' kicks, felt in the hand. Apart, they're two taps with a gap you can
// feel. In time, they land as one heavy thump. It carries nothing you can't already hear.
import type { BeatEvent, DeckState } from './engine'
import type { Tap } from './haptics'

/** Closer than this, two taps blur into one on the motor, so they're played as one thump. */
export const TOGETHER_MS = 15

/**
 * Called on each of A's beats: works out where the next pair of kicks will land.
 * `inMs` is how long after this beat the first tap is due.
 */
export function nextPulse(e: BeatEvent, a: DeckState, b: DeckState, sr: number): { inMs: number; taps: Tap[] } | null {
  if (!a.playing || a.rate <= 0) return null
  const aMs = a.spb / a.rate / sr * 1000
  if (e.off === null || !b.playing || b.scrubbing || b.rate <= 0) return { inMs: aMs, taps: [[0, 0.6, 0.3]] }
  const bMs = b.spb / b.rate / sr * 1000
  // off is how far ahead B is, in ms of A. B's kick nearest this beat was that far back; its next is one B beat on.
  let bAt = bMs * (1 - e.off / aMs)
  while (bAt - aMs > bMs / 2) bAt -= bMs
  while (aMs - bAt > bMs / 2) bAt += bMs
  const gap = bAt - aMs
  if (Math.abs(gap) <= TOGETHER_MS) return { inMs: aMs + gap / 2, taps: [[0, 1, 0.35]] }
  const A: [number, number] = [0.6, 0.3], B: [number, number] = [0.45, 0.8]
  return gap > 0
    ? { inMs: aMs, taps: [[0, ...A], [gap / 1000, ...B]] }
    : { inMs: bAt, taps: [[0, ...B], [-gap / 1000, ...A]] }
}
