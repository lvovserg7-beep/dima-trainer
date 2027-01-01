import { useEffect, useRef, useState } from 'react'
import { clip, say, sayPhrase, type Clip, type PhraseKey } from '../audio'
import { children } from '../children'
import { DemoHand } from '../components/DemoHand'
import { Finish } from '../components/Finish'
import { BuildTaskView, OddTaskView, OrderTaskView, PairsTaskView, TruthTaskView } from '../components/GameViews'
import { MathTaskView } from '../components/MathTaskView'
import { MissionMap } from '../components/MissionMap'
import { PinPad } from '../components/PinPad'
import { Scene } from '../components/Scene'
import { FindTaskView, NameTaskView } from '../components/SyllableTaskView'
import { SpokenButton } from '../components/ui'
import type { TaskProps } from '../components/useAttempt'
import { WordTaskView } from '../components/WordTaskView'
import { themeIds, themes, type Task, type ThemeId } from '../content'
import { Session, type Answer } from '../session'
import type { ChildId, GameId, JournalEntry, Settings, TaskType } from '../shared'
import { loadProgress, missionsSinceGames, saveProgress } from '../storage'
import { Collection } from './Collection'

const instructions: Partial<Record<TaskType, PhraseKey>> = {
  find: 'findSyllable',
  name: 'nameSyllable',
  bridge: 'readBridge',
  word: 'readWord',
  math: 'howMany',
  build: 'buildIntro',
  pairs: 'pairsIntro',
  truth: 'truthIntro',
  odd: 'oddIntro',
  order: 'orderIntro',
}

interface Turn {
  /** Changes with every task and example, so that views start from scratch. */
  key: number
  task: Task
  lead: Clip[]
  /** Set while an example of a new game is being shown. */
  demo: GameId | null
}

/** `trial` is for adults: nothing is recorded, `only` shows a single game. */
export function Mission({
  child,
  settings,
  trial = false,
  only,
  onChangeChild,
}: {
  child: ChildId
  settings: Settings
  trial?: boolean
  only?: GameId
  onChangeChild?: () => void
}) {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [turn, setTurn] = useState<Turn | null>(null)
  /** A voluntary second mission: the video is already earned. */
  const [bonus, setBonus] = useState(false)
  const [collection, setCollection] = useState(false)
  const [hintsUsed, setHintsUsed] = useState(0)
  const hintsUsedRef = useRef(0)
  const step = useRef(settings.readingStep)
  const introduced = useRef(new Set<TaskType>())
  const startedAt = useRef(0)
  const starting = useRef(false)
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
    if (!trial && loadProgress().base === null) saveProgress({ base: loadProgress().missions })
  }, [trial])

  const choosing = !theme
  useEffect(() => {
    if (!choosing) return
    // The name is said aloud, so that a wrong choice is noticed at once.
    void (bonus ? sayPhrase('where') : say([clip.phrase(children[child].phrase), clip.phrase('where')], 400))
  }, [choosing, bonus, child])

  const record = (entries: JournalEntry[]) => {
    if (!trial) void window.trainer?.addJournal(entries)
  }
  const missionEntry = (current: Session, state: 'start' | 'completed', id: ThemeId): JournalEntry => ({
    kind: 'mission',
    at: new Date().toISOString(),
    mission: current.id,
    state,
    theme: id,
  })

  const show = (current: Session, task: Task, afterDemo = false) => {
    const demo = afterDemo ? null : current.needsDemo(task)
    const instruction = instructions[task.kind]
    const lead: Clip[] = []
    if (demo) lead.push(clip.phrase('newGame'))
    if (afterDemo) lead.push(clip.phrase('yourTurn'))
    else if (instruction && !introduced.current.has(task.kind)) lead.push(clip.phrase(instruction))
    introduced.current.add(task.kind)
    startedAt.current = Date.now()
    setTurn((previous) => ({ key: (previous?.key ?? 0) + 1, task, lead, demo }))
  }

  const start = async (id: ThemeId) => {
    if (starting.current) return
    starting.current = true
    if (!trial) saveProgress({ theme: id })
    const created = new Session({
      theme: id,
      settings,
      step: step.current,
      entries: (await window.trainer?.getJournal(child)) ?? [],
      missions: missionsSinceGames(),
      seenGames: loadProgress().seenGames,
      trial,
      only,
    })
    starting.current = false
    record([missionEntry(created, 'start', id)])
    hintsUsedRef.current = 0
    setHintsUsed(0)
    introduced.current = new Set()
    setTheme(id)
    setSession(created)
    show(created, created.taskAt(0))
  }

  const next = (answers: Answer[]) => {
    if (!session || !turn || !theme) return
    if (turn.demo) {
      if (!trial) saveProgress({ seenGames: [...loadProgress().seenGames, turn.demo] })
      // The same kind of task, but a new one: the example has given this one away.
      return show(session, session.taskAt(session.stars.length), true)
    }
    const added = session.record(turn.task, answers, (Date.now() - startedAt.current) / 1000)
    record(added)
    if (session.step !== step.current) {
      step.current = session.step
      if (!trial) void window.trainer?.reportStep(session.step)
    }
    if (session.stars.length < session.plan.length) return show(session, session.taskAt(session.stars.length))

    setTurn(null)
    record([missionEntry(session, 'completed', theme)])
    if (!trial) {
      saveProgress({ missions: loadProgress().missions + 1 })
      void window.trainer?.missionCompleted()
    }
  }

  const rest = () => void window.trainer?.finishBreak()
  const look = theme ? themes[theme] : null
  const finished = session !== null && turn === null

  return (
    <main className={`relative flex h-screen flex-col overflow-hidden ${look?.background ?? 'bg-[#f7f1e6] text-[#2b3553]'}`}>
      {theme && <Scene theme={theme} />}

      {theme && session && !collection && (
        <header className="relative flex shrink-0 items-center justify-center gap-6 px-6 pt-4">
          {bonus && !finished && (
            <SpokenButton phrase="rest" onClick={rest} className="h-24 w-44 bg-white/85 text-xl text-[#2b3553]">
              <img src="images/ui-rest.svg" alt="" className="h-10 w-10" draggable={false} />
            </SpokenButton>
          )}
          <MissionMap theme={theme} stars={session.stars} total={session.plan.length} />
          {hints.remaining !== null && !finished && (
            <div className="flex max-w-40 flex-wrap gap-1" aria-label={`Осталось подсказок: ${hints.remaining}`}>
              {Array.from({ length: hints.remaining }, (_, i) => (
                <img key={i} src="images/ui-ear.svg" alt="" className="h-8 w-8" />
              ))}
            </div>
          )}
        </header>
      )}

      <section className="relative min-h-0 flex-1 overflow-auto p-5">
        {!theme && (
          <div className="flex h-full flex-col items-center justify-center gap-8">
            <button className="flex items-center gap-4 text-5xl font-extrabold" onClick={() => void sayPhrase('where')}>
              Куда отправимся?
            </button>
            <div className="grid grid-cols-3 gap-6">
              {themeIds.map((id) => (
                <SpokenButton
                  key={id}
                  phrase={themes[id].phrase}
                  onClick={() => void start(id)}
                  className={`h-48 w-64 border-6 ${themes[id].background} ${loadProgress().theme === id ? 'border-[#ffc94d]' : 'border-transparent'}`}
                >
                  <img src={themes[id].picture} alt="" className="h-24 w-24" draggable={false} />
                </SpokenButton>
              ))}
            </div>
          </div>
        )}

        {turn && look && (
          <TaskView key={turn.key} task={turn.task} lead={turn.lead} hints={hints} onDone={next} image={look.object} />
        )}
        {turn?.demo && <DemoHand key={`demo-${turn.key}`} />}

        {finished && theme && (
          <>
            {/* Stays mounted, so that the chosen card is not offered again. */}
            <div className={collection ? 'hidden' : 'h-full'}>
              <Finish
                key={session.id}
                theme={theme}
                readAlone={session.readAlone}
                trial={trial}
                onRest={rest}
                onMore={() => {
                  setBonus(true)
                  setTheme(null)
                  setSession(null)
                }}
                onHangar={() => {
                  setCollection(true)
                  void say(clip.phrase('hangar'))
                }}
              />
            </div>
            {collection && <Collection entries={session.entries} onBack={() => setCollection(false)} />}
          </>
        )}
      </section>

      {!theme && !bonus && onChangeChild && (
        <div className="absolute top-6 left-6">
          <SpokenButton phrase={children[child].phrase} onClick={onChangeChild} className={`h-36 w-44 text-2xl text-[#2b3553] ${children[child].background}`}>
            <img src={children[child].picture} alt="" className="h-16 w-16" draggable={false} />
          </SpokenButton>
        </div>
      )}

      {!trial && <ParentExit />}
    </main>
  )
}

export function ParentExit() {
  const [parent, setParent] = useState(false)
  return (
    <>
      <button
        className="absolute right-3 bottom-3 z-50 h-12 w-12 text-3xl opacity-15 hover:opacity-60"
        aria-label="Для родителей"
        onClick={() => setParent(true)}
      >
        ⚙
      </button>

      {parent && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50">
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
    </>
  )
}

function TaskView({ task, image, ...rest }: TaskProps<Task> & { image: string }) {
  switch (task.kind) {
    case 'find':
      return <FindTaskView task={task} {...rest} />
    case 'name':
      return <NameTaskView task={task} {...rest} />
    case 'bridge':
    case 'word':
      return <WordTaskView task={task} {...rest} />
    case 'math':
    case 'story':
      return <MathTaskView task={task} image={image} {...rest} />
    case 'build':
      return <BuildTaskView task={task} {...rest} />
    case 'pairs':
      return <PairsTaskView task={task} {...rest} />
    case 'truth':
      return <TruthTaskView task={task} {...rest} />
    case 'odd':
      return <OddTaskView task={task} {...rest} />
    case 'order':
      return <OrderTaskView task={task} {...rest} />
  }
}
