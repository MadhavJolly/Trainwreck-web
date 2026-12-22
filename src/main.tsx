import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { NATIVE } from './game/platform'
if (NATIVE) document.documentElement.classList.add('native')
createRoot(document.getElementById('root')!).render(<App />)

// installable and offline once it's live (not in dev, not inside a preview frame)
if (!NATIVE && 'serviceWorker' in navigator && import.meta.env.PROD && window.top === window.self) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then(reg => {
    // check for a new version whenever the app comes back to the front
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
  }).catch(() => {}))
  // a new version took over: reload the next time the app is out of sight, so nobody is cut off mid-mix
  let hadController = !!navigator.serviceWorker.controller, updated = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) updated = true; hadController = true })
  document.addEventListener('visibilitychange', () => { if (updated && document.visibilityState === 'hidden') location.reload() })
}
