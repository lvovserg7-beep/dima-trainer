import { useEffect, useRef, useState } from 'react'
import { clip, say, sayNext, sayPhrase, sayPraise } from '../audio'
import type { WordTask } from '../content'
import { cardClass, HelpButton } from './ui'
import { useAttempt, type TaskProps } from './useAttempt'

const GLOW_DELAY_MS = 30000
const SLIDE_MS = 900

/**
 * Reads a word and finds its picture. Help comes in steps:
 * the first syllable, the next one, then the syllables slide together and the whole word sounds.
 */
export function WordTaskView({ task, lead, hints, onDone }: TaskProps<WordTask>) {
  const attempt = useAttempt(hints, onDone)
  const parts = task.target.syllables
  /** In a bridge the first syllable is a gift. */
  const given = task.kind === 'bridge' ? 1 : 0
  const maxHelp = parts.length === 1 ? 1 : parts.length - given + 1
  const [active, setActive] = useState<number | null>(null)
  const [joined, setJoined] = useState(!task.split)
  const [glow, setGlow] = useState(false)
  /** Changes when something new starts, so that an old animation stops. */
  const run = useRef(0)

  const reveal = attempt.wrong.length > 0 && attempt.help >= maxHelp

  const sound = async (i: number) => {
    setActive(i)
    const finished = await say(clip.syllable(parts[i]))
    setActive((current) => (current === i ? null : current))
    return finished
  }

  const blend = async () => {
    const mine = ++run.current
    if (parts.length > 1) {
      setJoined(false)
      for (let i = 0; i < parts.length; i++) if (!(await sound(i))) return
      setJoined(true)
      await new Promise((r) => setTimeout(r, SLIDE_MS))
      if (mine !== run.current) return
    }
    await say(clip.word(task.target))
  }

  const helpTo = async (step: number) => {
    attempt.raiseHelp(step)
    if (step >= maxHelp) return blend()
    run.current++
    setJoined(false)
    await sound(given + step - 1)
  }

  useEffect(() => {
    const timer = setTimeout(() => setGlow(true), GLOW_DELAY_MS)
    void (async () => {
      if (lead.length && !(await sayNext(lead))) return
      if (!given) return
      setActive(0)
      await sayNext(clip.syllable(parts[0]))
      setActive(null)
    })()
    return () => clearTimeout(timer)
    // Only once per task: the view is mounted anew for every task.
  }, [])

  const choose = async (id: string, word: string) => {
    if (attempt.isDone() || attempt.wrong.includes(word)) return
    run.current++
    if (id === task.target.id) {
      setJoined(true)
      setActive(null)
      // The word and the praise keep playing while the next task appears.
      void sayPraise(clip.word(task.target))
      attempt.finish(task.target.word)
      return
    }
    attempt.miss(word)
    const mistakes = attempt.wrong.length + 1
    const oneLeft = task.choices.length - mistakes === 1
    const allowed = attempt.autoHelp()
    if (!(await sayPhrase('retry')) || !allowed) return
    await helpTo(oneLeft || mistakes >= 2 ? maxHelp : Math.min(attempt.help + 1, maxHelp))
  }

  const coloured = task.split || attempt.help > 0
  return (
    <div className="flex h-full flex-col items-center justify-center gap-7">
      <div data-word={task.target.word} className="flex text-[84px] leading-tight font-extrabold tracking-wide">
        {parts.map((syllable, i) => (
          <button
            key={i}
            onClick={() => {
              if (i < given) void sound(i)
              else if (attempt.askHelp()) {
                attempt.raiseHelp(1)
                void sound(i)
              }
            }}
            style={{ marginLeft: i > 0 && !joined ? '0.55em' : 0, transitionDuration: `${SLIDE_MS}ms` }}
            className={`rounded-2xl transition-all ease-in-out ${coloured && i % 2 ? 'text-[#d07a3f]' : ''} ${
              active === i ? 'bg-[#ffc94d]/40' : i < given ? 'opacity-55' : ''
            }`}
          >
            {syllable}
          </button>
        ))}
      </div>

      <HelpButton
        available={attempt.available}
        glow={glow}
        onClick={() => attempt.askHelp() && void helpTo(Math.min(attempt.help + 1, maxHelp))}
      />

      <div className="flex flex-wrap items-center justify-center gap-8">
        {task.choices.map((choice) => {
          const isTarget = choice.id === task.target.id
          return (
            <button
              key={choice.id}
              data-answer={isTarget || undefined}
              onClick={() => void choose(choice.id, choice.word)}
              onAnimationEnd={attempt.stopShaking}
              className={`h-56 w-56 ${cardClass({
                solved: isTarget && attempt.solved,
                reveal: isTarget && reveal,
                faded: attempt.wrong.includes(choice.word),
                shaking: attempt.shaking === choice.word,
              })}`}
            >
              <img src={choice.image} alt="" className="h-40 w-40" draggable={false} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
