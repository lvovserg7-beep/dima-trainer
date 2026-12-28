import { useEffect, useState } from 'react'
import { clip, say, sayNext, sayPraise } from '../audio'
import type { FindTask, NameTask } from '../content'
import { cardClass, HelpButton, Icon, ReplayButton } from './ui'
import { useAttempt, type TaskProps } from './useAttempt'

/** Hears a syllable and finds it among the written ones. */
export function FindTaskView({ task, lead, hints, onDone }: TaskProps<FindTask>) {
  const attempt = useAttempt(hints, onDone)
  const target = clip.syllable(task.target)
  /** Each step of help removes a wrong choice, the last one shows the answer. */
  const maxHelp = task.choices.length - 1
  const removed = task.choices.filter((s) => s !== task.target).slice(0, attempt.help < maxHelp ? attempt.help : maxHelp)

  useEffect(() => {
    void sayNext([...lead, target])
  }, [])

  const choose = (syllable: string) => {
    if (attempt.isDone() || attempt.wrong.includes(syllable)) return
    if (syllable === task.target) {
      void sayPraise(target)
      attempt.finish(task.target)
      return
    }
    attempt.miss(syllable)
    if (attempt.wrong.length + 1 >= maxHelp && attempt.autoHelp()) attempt.raiseHelp(maxHelp)
    void say([clip.phrase('retry'), target])
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <ReplayButton clips={target} />
      <div className="flex gap-10" data-syllable={task.target}>
        {task.choices.map((syllable) => {
          const isTarget = syllable === task.target
          return (
            <button
              key={syllable}
              data-answer={isTarget || undefined}
              onClick={() => choose(syllable)}
              onAnimationEnd={attempt.stopShaking}
              className={`h-52 w-60 text-[92px] ${cardClass({
                solved: isTarget && attempt.solved,
                reveal: isTarget && attempt.help >= maxHelp,
                faded: attempt.wrong.includes(syllable) || removed.includes(syllable),
                shaking: attempt.shaking === syllable,
              })}`}
            >
              {syllable}
            </button>
          )
        })}
      </div>
      <HelpButton
        available={attempt.available}
        onClick={() => {
          if (!attempt.askHelp()) return
          attempt.raiseHelp(Math.min(attempt.help + 1, maxHelp))
          void say(target)
        }}
      />
    </div>
  )
}

/** Reads a syllable aloud, then checks himself by ear. Not graded: the program cannot hear him. */
export function NameTaskView({ task, lead, hints, onDone }: TaskProps<NameTask>) {
  const attempt = useAttempt(hints, onDone)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    if (lead.length) void sayNext(lead)
  }, [])

  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <div data-syllable={task.target} className="rounded-3xl bg-white px-16 py-6 text-[140px] leading-none font-extrabold text-[#2b3553] shadow-md">
        {task.target}
      </div>
      <div className="flex gap-8">
        <button
          aria-label="Проверить себя"
          data-answer={!checked || undefined}
          onClick={() => {
            setChecked(true)
            void say(clip.syllable(task.target))
          }}
          className="flex h-36 w-36 items-center justify-center rounded-full bg-white shadow-md transition-all duration-300 hover:-translate-y-1"
        >
          <img src="images/ui-ear.svg" alt="" className="h-20 w-20" draggable={false} />
        </button>
        <button
          aria-label="Дальше"
          data-answer={checked || undefined}
          disabled={!checked}
          onClick={() => {
            if (attempt.isDone()) return
            void sayPraise()
            attempt.finish(task.target)
          }}
          className={`flex h-36 w-36 items-center justify-center rounded-full bg-[#6fbf8b] text-[#12301f] shadow-md transition-all duration-500 hover:-translate-y-1 ${checked ? '' : 'opacity-0'}`}
        >
          <Icon name="next" className="h-20 w-20" />
        </button>
      </div>
    </div>
  )
}
