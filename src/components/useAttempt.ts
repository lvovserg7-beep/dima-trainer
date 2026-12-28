import { useRef, useState } from 'react'
import type { Clip } from '../audio'
import type { Answer } from '../session'

export interface HintControl {
  /** null means unlimited. */
  remaining: number | null
  take: () => boolean
}

export interface TaskProps<T> {
  task: T
  /** Said before the task: "new game", "now you" or the instruction. */
  lead: Clip[]
  hints: HintControl
  onDone: (answers: Answer[]) => void
}

const NEXT_TASK_DELAY_MS = 1200

/** Everything a task remembers about the attempt: mistakes, help and whether it is solved. */
export function useAttempt(control: HintControl, onDone: (answers: Answer[]) => void) {
  const [wrong, setWrong] = useState<string[]>([])
  const [shaking, setShaking] = useState<string | null>(null)
  const [help, setHelp] = useState(0)
  const [solved, setSolved] = useState(false)
  const [granted, setGranted] = useState(false)
  const state = useRef({ hint: false, granted: false, done: false, help: 0, wrong: [] as string[] })

  /** One hint of the parent's limit opens all help within the task. */
  const request = () => {
    if (control.remaining === null || state.current.granted) return true
    if (!control.take()) return false
    state.current.granted = true
    setGranted(true)
    return true
  }

  return {
    wrong,
    shaking,
    help,
    solved,
    available: control.remaining === null || granted || control.remaining > 0,
    isDone: () => state.current.done,
    stopShaking: () => setShaking(null),
    /** The child pressed the help button. */
    askHelp: () => {
      if (state.current.done || !request()) return false
      state.current.hint = true
      return true
    },
    /** Help that comes by itself after a mistake. */
    autoHelp: request,
    raiseHelp: (step: number) => {
      state.current.help = Math.max(state.current.help, step)
      setHelp(state.current.help)
    },
    miss: (id: string) => {
      state.current.wrong = [...state.current.wrong, id]
      setWrong(state.current.wrong)
      setShaking(id)
    },
    /** `after` is a voice that has to be heard to the end before the next task. */
    finish: (item: string, after?: Promise<unknown>, answers?: Answer[]) => {
      if (state.current.done) return
      state.current.done = true
      setSolved(true)
      const { hint, help: reached, wrong: chosen } = state.current
      const result = answers ?? [{ item, hint, mistake: chosen.length > 0, help: reached, wrong: chosen }]
      const pause = new Promise((r) => setTimeout(r, NEXT_TASK_DELAY_MS))
      void Promise.all([pause, after]).then(() => onDone(result))
    },
  }
}
