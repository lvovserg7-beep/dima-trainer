import { useEffect, useState } from 'react'
import { clip, sayPhrase } from '../audio'
import { Icon, ReplayButton, SpokenButton } from '../components/ui'

/** Shown a minute before the break. No countdown, only a calm voice and two big buttons. */
export function Warning({ canWait }: { canWait: boolean }) {
  const [chosen, setChosen] = useState(false)
  const phrase = canWait ? 'warning' : 'warningLast'

  useEffect(() => {
    void sayPhrase(phrase)
  }, [phrase])

  const now = () => {
    setChosen(true)
    void window.trainer?.missionNow()
  }
  const wait = async () => {
    setChosen(true)
    // Let the answer be heard before the window closes.
    if (canWait) await Promise.race([sayPhrase('wait'), new Promise((r) => setTimeout(r, 3000))])
    await window.trainer?.missionWait()
  }

  return (
    <main className="flex h-screen flex-col items-center justify-center gap-6 border-8 border-[#ffd98a] bg-[#f7f1e6] p-4 text-[#2b3553]">
      <div className="flex items-center gap-6">
        <ReplayButton clips={clip.phrase(phrase)} />
        <h1 className="text-5xl font-extrabold">Скоро задание!</h1>
      </div>
      <div className="flex gap-10">
        <SpokenButton phrase="warningNow" disabled={chosen} onClick={now} className="h-48 w-80 bg-[#6fbf8b] text-2xl text-[#12301f]">
          <span className="flex items-center gap-2">
            <img src="images/raketa.svg" alt="" className="h-20 w-20" draggable={false} />
            <img src="images/star.svg" alt="" className="h-12 w-12" draggable={false} />
          </span>
        </SpokenButton>
        <SpokenButton
          phrase={canWait ? 'warningWait' : 'warningOk'}
          disabled={chosen}
          onClick={() => void wait()}
          className="h-48 w-72 bg-white text-2xl text-[#2b3553]"
        >
          {canWait ? <img src="images/ui-rest.svg" alt="" className="h-20 w-20" draggable={false} /> : <Icon name="check" className="h-20 w-20" />}
        </SpokenButton>
      </div>
    </main>
  )
}
