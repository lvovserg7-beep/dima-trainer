import { useEffect, useState } from 'react'
import { sayPhrase } from '../audio'

/** Shown a minute before the break. No countdown, only a calm voice and two big buttons. */
export function Warning({ canWait }: { canWait: boolean }) {
  const [chosen, setChosen] = useState(false)

  useEffect(() => {
    void sayPhrase(canWait ? 'warning' : 'warningLast')
  }, [canWait])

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
    <main className="flex h-screen flex-col items-center justify-center gap-8 border-8 border-[#ffd98a] bg-[#f7f1e6] p-6 text-[#2b3553]">
      <h1 className="text-5xl font-extrabold">Скоро задание!</h1>
      <p className="text-2xl font-bold">Сделаешь сейчас — получишь больше времени ★</p>
      <div className="flex gap-6">
        <button
          disabled={chosen}
          onClick={now}
          className="h-36 w-80 rounded-3xl bg-[#6fbf8b] text-3xl font-extrabold text-[#12301f] shadow-md disabled:opacity-60"
        >
          Выполнить задание сейчас
        </button>
        <button
          disabled={chosen}
          onClick={() => void wait()}
          className="h-36 w-72 rounded-3xl bg-white text-3xl font-extrabold shadow-md disabled:opacity-60"
        >
          {canWait ? 'Подождать ещё' : 'Понятно'}
        </button>
      </div>
    </main>
  )
}
