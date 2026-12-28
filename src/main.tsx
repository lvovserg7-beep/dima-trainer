import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import { createRoot } from 'react-dom/client'
import { childIds } from './children'
import { games } from './content'
import './index.css'
import { ParentSettings } from './screens/ParentSettings'
import { PlayerChoice } from './screens/PlayerChoice'
import { Warning } from './screens/Warning'
import type { Settings, TrainerState } from './shared'

const root = createRoot(document.getElementById('root')!)
const page = location.hash.slice(1)

// Outside Electron (vite dev server) the mission is shown with default settings.
const defaults: Settings = {
    intervalMinutes: 20,
    missionLength: 0,
    readingStep: 1,
    autoLevel: true,
    mathLevel: 1,
    autoStart: false,
    postponeMinutes: 3,
    bonusMinutes: 5,
    hintLimit: null,
    disabledGames: [],
}
const preview: TrainerState = {
  profiles: { dima: defaults, veronika: defaults },
  lastChild: 'dima',
  hasPin: true,
  enabled: true,
  authorized: false,
  version: '0.0.0',
}

async function render() {
  if (page === 'cover') return root.render(<div className="h-screen bg-[#1d2a4a]" />)
  if (page.startsWith('warning')) return root.render(<Warning canWait={page === 'warning'} />)
  const state = (await window.trainer?.getState()) ?? preview
  if (page === 'settings') return root.render(<ParentSettings state={state} />)
  // A trial from the settings is already for a certain child: trial-<child>[-<game>].
  const [kind, who, game] = page.split('-')
  const trial = kind === 'trial'
  root.render(
    <PlayerChoice
      state={state}
      trial={trial}
      preset={trial ? childIds.find((id) => id === who) : undefined}
      only={trial ? games.find((g) => g.id === game)?.id : undefined}
    />,
  )
}

void render()
