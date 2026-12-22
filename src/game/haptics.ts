// Haptics. iPhone app: the Taptic Engine, through our own plugin (ios/App/App/TWHaptics.swift).
// Android browsers: the Vibration API. iPhone Safari before iOS 26.5: a hidden switch control that
// ticks when it's toggled inside a tap. Elsewhere: nothing, the sound carries it.
import { registerPlugin } from '@capacitor/core'
import { NATIVE } from './platform'
import { store } from './store'

type Name = 'tick' | 'firm' | 'drop' | 'lock' | 'success' | 'wreck'
/** [seconds after `at`, intensity 0 to 1, sharpness 0 to 1] */
export type Tap = [number, number, number]
type Plugin = {
  play(o: { name: Name }): Promise<void>
  /** `at` is a Date.now() time, so the trip across the bridge doesn't make it late. */
  pulse(o: { at: number; taps: Tap[] }): Promise<void>
  cancelPulse(): Promise<void>
}
const native = NATIVE ? registerPlugin<Plugin>('TWHaptics') : null
const quiet = () => { /* a missed tick is never worth an error */ }

let label: HTMLLabelElement | null = null
const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator
const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent)

function iosTick() {
  if (!label) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.id = 'tw-haptic'
    input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-10px'
    label = document.createElement('label')
    label.htmlFor = 'tw-haptic'
    label.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-10px'
    document.body.append(input, label)
  }
  label.click()
}

function buzz(name: Name, pattern: number | number[], inGesture: boolean) {
  if (!store.get().haptics) return
  if (native) { native.play({ name }).catch(quiet); return }
  if (canVibrate) { try { navigator.vibrate(pattern) } catch { /* blocked */ } return }
  if (isIOS && inGesture) iosTick()
}

export const haptics = {
  supported: NATIVE || canVibrate || isIOS,
  /** Key presses, fader notches. Pass true when called straight from a tap. */
  tick(inGesture = true) { buzz('tick', 8, inGesture) },
  firm(inGesture = true) { buzz('firm', 16, inGesture) },
  drop(inGesture = true) { buzz('drop', canVibrate ? 28 : 10, inGesture) },
  lock(inGesture = true) { buzz('lock', [14, 40, 14], inGesture) },
  success() { buzz('success', [20, 60, 20, 60, 40], false) },
  wreck() { buzz('wreck', 260, false) },
  /** The beat pulse, iPhone app only: taps booked ahead of time so they land with the sound. */
  pulse(at: number, taps: Tap[]) { if (native && store.get().haptics && store.get().pulse) native.pulse({ at, taps }).catch(quiet) },
  cancelPulse() { native?.cancelPulse().catch(quiet) },
}
