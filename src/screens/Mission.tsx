import { useEffect, useRef, useState } from 'react'
import { sayPhrase } from '../audio'
import { CleanStars } from '../components/CleanStars'
import { MathTaskView } from '../components/MathTaskView'
import { PinPad } from '../components/PinPad'
import { ReadingTaskView } from '../components/ReadingTaskView'
import { buildMission, themes, type Task, type ThemeId } from '../content'
import type { Settings } from '../shared'
import { loadProgress, saveProgress } from '../storage'

export function Mission({ settings }: { settings: Settings }) {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [index, setIndex] = useState(0)
  /** For every finished task: was it solved without a mistake. */
  const [results, setResults] = useState<boolean[]>([])
  /** A voluntary second mission: the video is already earned. */
  const [bonus, setBonus] = useState(false)
  const [parent, setParent] = useState(false)
  const [hintsUsed, setHintsUsed] = useState(0)
  const hintsUsedRef = useRef(0)
  const hintLimit = settings.hintLimit ?? null

  const hints = {
    remaining: hintLimit === null ? null : Math.max(0, hintLimit - hintsUsed),
    take: () => {
      if (hintLimit !== null && hintsUsedRef.current >= hintLimit) return false
      hintsUsedRef.current += 1
      setHintsUsed(hintsUsedRef.current)
      return true
    },
  }

  useEffect(() => {
    void window.trainer?.ready()
  }, [])

  const finished = tasks.length > 0 && index >= tasks.length
  useEffect(() => {
    if (!finished) return
    saveProgress({ missions: loadProgress().missions + 1 })
    void window.trainer?.missionCompleted()
    void sayPhrase('done')
  }, [finished])

  const start = (id: ThemeId) => {
    saveProgress({ theme: id })
    setTheme(id)
    setTasks(buildMission(id, settings))
    setIndex(0)
    setResults([])
    hintsUsedRef.current = 0
    setHintsUsed(0)
  }

  const next = (clean: boolean) => {
    setResults((list) => [...list, clean])
    setIndex((i) => i + 1)
  }

  const rest = () => void window.trainer?.finishBreak()
  const look = theme ? themes[theme] : null
  const task = tasks[index]

  return (
    <main className={`relative flex h-screen flex-col overflow-auto p-6 ${look?.background ?? 'bg-[#f7f1e6] text-[#2b3553]'}`}>
      <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-2">
        {task && (
          <>
            <span className="text-2xl font-bold">
              Задание {index + 1} из {tasks.length}
            </span>
            <div className="h-4 w-96 overflow-hidden rounded-full bg-current/15">
              <div
                className="h-full rounded-full bg-[#6fbf8b] transition-all duration-700"
                style={{ width: `${(index / tasks.length) * 100}%` }}
              />
            </div>
          </>
        )}
        {bonus && !finished && (
          <button className="rounded-full bg-current/10 px-6 py-3 text-xl font-bold" onClick={rest}>
            Отдохнуть
          </button>
        )}
        {task && (
          <div className="flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-2">
            <CleanStars results={results} total={tasks.length} />
            {hints.remaining !== null && <span className="text-2xl font-bold">Осталось подсказок: {hints.remaining}</span>}
          </div>
        )}
      </header>

      <section className="min-h-0 flex-1">
        {!theme && (
          <div className="flex h-full flex-col items-center justify-center gap-10">
            <h1 className="text-5xl font-extrabold">Куда отправимся?</h1>
            <div className="grid grid-cols-2 gap-8">
              {(Object.keys(themes) as ThemeId[]).map((id) => (
                <button
                  key={id}
                  onClick={() => start(id)}
                  className={`flex h-60 w-72 flex-col items-center justify-center gap-3 rounded-3xl border-4 shadow-md transition-all duration-500 hover:-translate-y-1 ${themes[id].background} ${
                    loadProgress().theme === id ? 'border-[#ffc94d]' : 'border-transparent'
                  }`}
                >
                  <img src={themes[id].picture} alt="" className="h-32 w-32" draggable={false} />
                  <span className="text-4xl font-extrabold">{themes[id].title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {task?.kind === 'reading' && <ReadingTaskView key={index} task={task} hints={hints} onDone={next} />}
        {task?.kind === 'math' && (
          <MathTaskView key={index} task={task} image={look!.object} hints={hints} onDone={next} />
        )}

        {finished && look && (
          <div className="flex h-full flex-col items-center justify-center gap-10">
            <img src={look.picture} alt="" className="h-56 w-56" />
            <h1 className="text-6xl font-extrabold">Миссия выполнена!</h1>
            <CleanStars results={results} total={tasks.length} />
            <div className="flex gap-8">
              <button className="h-32 w-72 rounded-3xl bg-[#6fbf8b] text-4xl font-extrabold text-[#12301f]" onClick={rest}>
                Отдохнуть
              </button>
              <button
                className="h-32 w-72 rounded-3xl bg-white text-4xl font-extrabold text-[#2b3553]"
                onClick={() => {
                  setBonus(true)
                  setTheme(null)
                  setTasks([])
                  setIndex(0)
                }}
              >
                Ещё одну
              </button>
            </div>
          </div>
        )}
      </section>

      <button
        className="absolute right-3 bottom-3 h-12 w-12 text-3xl opacity-15 hover:opacity-60"
        aria-label="Для родителей"
        onClick={() => setParent(true)}
      >
        ⚙
      </button>

      {parent && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50">
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-slate-800">
            <PinPad
              title="Код родителя, чтобы закрыть задание"
              onSubmit={async (pin) => (await window.trainer?.parentExit(pin)) ?? false}
            />
            <button className="rounded-xl bg-slate-200 px-8 py-3 text-xl" onClick={() => setParent(false)}>
              Назад
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
