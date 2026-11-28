import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
createRoot(document.getElementById('root')!).render(<App />)

// installable and offline once it's live (not in dev, not inside a preview frame)
if ('serviceWorker' in navigator && import.meta.env.PROD && window.top === window.self) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
