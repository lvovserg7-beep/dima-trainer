import { useEffect, useRef, useState } from 'react'
import { sayBySyllables, sayPhrase, sayPraise, saySyllable } from '../audio'
import type { ReadingTask } from '../content'
import { useTaskHint, type HintControl } from './useTaskHint'

const HINT_DELAY_MS = 12000
const NEXT_TASK_DELAY_MS = 1200

export function ReadingTaskView({
  task,
  hints,
  onDone,
}: {
  task: ReadingTask
  hints: HintControl
  onDone: (clean: boolean) => void
}) {
  const help = useTaskHint(hints)
  const [wrong, setWrong] = useState<string[]>([])
  const [shaking, setShaking] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
  const [solved, setSolved] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => setHint(true), HINT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  const reveal = wrong.length >= 2 && (!help.limited || help.used)
  // Syllables are marked on levels 1-2, and everywhere after a mistake.
  const split = task.level <= 2 || (wrong.length > 0 && (!help.limited || help.used))

  const choose = async (id: string) => {
    if (done.current || wrong.includes(id)) return
    if (id !== task.target.id) {
      const revealed = wrong.length >= 1 && help.request()
      setWrong((list) => [...list, id])
      setShaking(id)
      setHint(true)
      await sayPhrase(revealed ? 'look' : 'retry')
      return
    }
    done.current = true
    setSolved(true)
    // The word and the praise keep playing while the next task appears.
    void sayPraise(task.target)
    setTimeout(() => onDone(wrong.length === 0), NEXT_TASK_DELAY_MS)
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8">
      <div className="flex text-[72px] leading-tight font-extrabold tracking-wide">
        {task.target.syllables.map((syllable, i) => (
          <span key={i} className="flex items-center">
            {i > 0 && split && <span className="px-2 opacity-40">-</span>}
            <button
              className={`rounded-2xl hover:bg-current/10 ${split && i % 2 ? 'text-[#c2703d]' : ''}`}
              onClick={() => !solved && help.request() && void saySyllable(syllable)}
            >
              {syllable}
            </button>
          </span>
        ))}
      </div>

      <button
        disabled={!help.available}
        className={`rounded-full px-8 py-4 text-2xl font-bold transition-all duration-700 disabled:cursor-default disabled:opacity-50 ${
          hint && help.available ? 'bg-[#ffd98a] text-[#4a3710] shadow-[0_0_30px_#ffd98a]' : 'bg-current/10'
        }`}
        onClick={() => !solved && help.request() && void sayBySyllables(task.target)}
      >
        {help.available ? 'Послушать по слогам' : 'Подсказки закончились'}
      </button>

      <div className="flex flex-wrap items-center justify-center gap-6">
        {task.choices.map((choice) => {
          const isTarget = choice.id === task.target.id
          return (
            <button
              key={choice.id}
              onClick={() => void choose(choice.id)}
              onAnimationEnd={() => setShaking(null)}
              className={`flex h-56 w-56 items-center justify-center rounded-3xl border-4 bg-white shadow-md transition-all duration-150 hover:-translate-y-1 ${
                isTarget && solved ? 'border-[#6fbf8b]' : isTarget && reveal ? 'border-[#ffc94d]' : 'border-transparent'
              } ${wrong.includes(choice.id) ? 'opacity-40' : ''} ${shaking === choice.id ? 'sway' : ''}`}
            >
              <img src={choice.image} alt="" className="h-40 w-40" draggable={false} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
