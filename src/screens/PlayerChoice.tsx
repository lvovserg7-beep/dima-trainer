import { useEffect, useRef, useState } from 'react'
import { sayPhrase } from '../audio'
import { childIds, children } from '../children'
import { SpokenButton } from '../components/ui'
import type { ChildId, GameId, TrainerState } from '../shared'
import { setChild } from '../storage'
import { Mission, ParentExit } from './Mission'

/** Before every break the children say who is going to play. */
export function PlayerChoice({ state, trial = false, only, preset }: { state: TrainerState; trial?: boolean; only?: GameId; preset?: ChildId }) {
  const [child, setPlayer] = useState<ChildId | null>(() => {
    if (preset) setChild(preset)
    return preset ?? null
  })

  useEffect(() => {
    if (child) return
    void window.trainer?.ready()
    void sayPhrase('whoPlays')
  }, [child])

  const choosing = useRef(false)
  const choose = async (id: ChildId) => {
    if (choosing.current) return
    choosing.current = true
    if (!trial) await window.trainer?.chooseChild(id)
    choosing.current = false
    setChild(id)
    setPlayer(id)
  }

  if (child) {
    return <Mission key={child} child={child} settings={state.profiles[child]} trial={trial} only={only} onChangeChild={preset ? undefined : () => setPlayer(null)} />
  }

  return (
    <main className="relative flex h-screen flex-col items-center justify-center gap-12 overflow-hidden bg-[#f7f1e6] p-6 text-[#2b3553]">
      <button className="text-5xl font-extrabold" onClick={() => void sayPhrase('whoPlays')}>
        Кто будет играть?
      </button>
      <div className="flex gap-12">
        {childIds.map((id) => (
          <SpokenButton
            key={id}
            phrase={children[id].phrase}
            onClick={() => void choose(id)}
            className={`h-80 w-80 border-6 text-[#2b3553] ${children[id].background} ${state.lastChild === id ? 'border-[#ffc94d]' : 'border-transparent'}`}
          >
            <img src={children[id].picture} alt="" className="h-48 w-48" draggable={false} />
          </SpokenButton>
        ))}
      </div>
      {!trial && <ParentExit />}
    </main>
  )
}
