import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Mission } from './screens/Mission'
import { ParentSettings } from './screens/ParentSettings'
import { Warning } from './screens/Warning'
import type { TrainerState } from './shared'

const root = createRoot(document.getElementById('root')!)
const page = location.hash.slice(1)

// Outside Electron (vite dev server) the mission is shown with default settings.
const preview: TrainerState = {
  settings: {
    intervalMinutes: 20,
    missionLength: 8,
    readingLevel: 1,
    mathLevel: 1,
    autoStart: false,
    postponeMinutes: 3,
    bonusMinutes: 5,
    hintLimit: null,
  },
  hasPin: true,
  enabled: true,
  authorized: false,
  version: '0.0.0',
}

async function render() {
  if (page === 'cover') return root.render(<div className="h-screen bg-[#1d2a4a]" />)
  if (page.startsWith('warning')) return root.render(<Warning canWait={page === 'warning'} />)
  const state = (await window.trainer?.getState()) ?? preview
  root.render(page === 'settings' ? <ParentSettings state={state} /> : <Mission settings={state.settings} />)
}

void render()
