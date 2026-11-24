// Haptics on the web. Android: the Vibration API. iPhone Safari: a hidden switch control, which
// ticks the Taptic Engine when it's toggled inside a tap. Elsewhere: nothing, the sound carries it.
import { store } from './store'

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

function buzz(pattern: number | number[], inGesture: boolean) {
  if (!store.get().haptics) return
  if (canVibrate) { try { navigator.vibrate(pattern) } catch { /* blocked */ } return }
  if (isIOS && inGesture) iosTick()
}

export const haptics = {
  supported: canVibrate || isIOS,
  /** Key presses, fader notches. Pass true when called straight from a tap. */
  tick(inGesture = true) { buzz(8, inGesture) },
  firm(inGesture = true) { buzz(16, inGesture) },
  drop(inGesture = true) { buzz(canVibrate ? 28 : 10, inGesture) },
  lock(inGesture = true) { buzz([14, 40, 14], inGesture) },
  success() { buzz([20, 60, 20, 60, 40], false) },
  wreck() { buzz(260, false) },
}
