import { useRef, useState } from 'react'
import { sayPhrase, sayPraise } from '../audio'
import type { MathTask } from '../content'
import { useTaskHint, type HintControl } from './useTaskHint'

/** Level 1: countable objects. Subtracted ones are faded. */
function Objects({ task, image }: { task: MathTask; image: string }) {
  const group = (count: number, faded = 0) => (
    <div className="grid grid-cols-5 gap-2 rounded-3xl bg-white/80 p-4">
      {Array.from({ length: count }, (_, i) => (
        <img key={i} src={image} alt="" className={`h-14 w-14 ${i >= count - faded ? 'opacity-25' : ''}`} draggable={false} />
      ))}
    </div>
  )
  return (
    <div className="flex items-center gap-6">
      {task.op === '+' ? (
        <>
          {group(task.a)}
          <span className="text-6xl font-bold">+</span>
          {group(task.b)}
        </>
      ) : (
        group(task.a, task.b)
      )}
    </div>
  )
}

/** Level 3: "ten and the rest" instead of counting one by one. */
function TenFrames({ task }: { task: MathTask }) {
  const total = task.op === '+' ? task.a + task.b : task.a
  const color = (i: number) => {
    if (i >= total) return ''
    if (task.op === '+') return i < task.a ? 'bg-[#5b8fd9]' : 'bg-[#f0a35e]'
    return i < task.answer ? 'bg-[#5b8fd9]' : 'bg-[#5b8fd9] opacity-25'
  }
  return (
    <div className="flex gap-8">
      {[0, 10].map((start) => (
        <div key={start} className="grid grid-cols-5 gap-1 rounded-2xl bg-[#8a93a8] p-1">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="flex h-16 w-16 items-center justify-center rounded-lg bg-white">
              <div className={`h-11 w-11 rounded-full ${color(start + i)}`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function MathTaskView({
  task,
  image,
  hints,
  onDone,
}: {
  task: MathTask
  image: string
  hints: HintControl
  onDone: (clean: boolean) => void
}) {
  const [wrong, setWrong] = useState<number[]>([])
  const [shaking, setShaking] = useState<number | null>(null)
  const [solved, setSolved] = useState(false)
  const done = useRef(false)
  const help = useTaskHint(hints)
  const helpAllowed = !help.limited || help.used
  const reveal = wrong.length >= 2 && helpAllowed

  const choose = async (value: number) => {
    if (done.current || wrong.includes(value)) return
    if (value !== task.answer) {
      let helped = false
      if (wrong.length >= 1 || task.level === 2) helped = help.request()
      setWrong((list) => [...list, value])
      setShaking(value)
      await sayPhrase(wrong.length && helped ? 'look' : 'retry')
      return
    }
    done.current = true
    setSolved(true)
    // The praise keeps playing while the next task appears.
    void sayPraise()
    setTimeout(() => onDone(wrong.length === 0), 900)
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <div className="text-[80px] font-extrabold">
        {task.a} {task.op} {task.b} = {solved ? task.answer : '?'}
      </div>
      {/* A mistake on level 2 brings the visual support back. */}
      {task.level === 1 || (task.level === 2 && wrong.length > 0 && helpAllowed) ? (
        <Objects task={task} image={image} />
      ) : task.level === 3 ? (
        <TenFrames task={task} />
      ) : null}
      <div className="flex gap-6">
        {task.choices.map((value) => (
          <button
            key={value}
            onClick={() => void choose(value)}
            onAnimationEnd={() => setShaking(null)}
            className={`h-32 w-32 rounded-3xl border-4 bg-white text-6xl font-extrabold text-[#2b3553] shadow-md transition-all duration-150 hover:-translate-y-1 ${
              value === task.answer && solved
                ? 'border-[#6fbf8b]'
                : value === task.answer && reveal
                  ? 'border-[#ffc94d]'
                  : 'border-transparent'
            } ${wrong.includes(value) ? 'opacity-40' : ''} ${shaking === value ? 'sway' : ''}`}
          >
            {value}
          </button>
        ))}
      </div>
    </div>
  )
}
