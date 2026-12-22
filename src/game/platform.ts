// Where the game is running: a browser, or bundled inside the iPhone app (Capacitor).
import { Capacitor } from '@capacitor/core'

export const NATIVE = Capacitor.isNativePlatform()

/** The public address, for anything that leaves this device: share text, invites, email links. */
export const publicUrl = () => NATIVE ? 'https://trainwreck.vercel.app/' : location.origin + location.pathname
export const publicHost = () => new URL(publicUrl()).host
