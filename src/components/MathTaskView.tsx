import { useEffect } from 'react'
import { clip, say, sayNext, sayPhrase, sayPraise, type Clip } from '../audio'
import type { MathTask } from '../content'
import { cardClass, HelpButton, ReplayButton } from './ui'
import { useAttempt, type TaskProps } from './useAttempt'

/** Countable objects. Subtracted ones are faded. */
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
            <div key={i} className="flex h-14 w-14 items-center justify-center rounded-lg bg-white">
              <div className={`h-10 w-10 rounded-full ${color(start + i)}`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** An example or a small story: heard, seen as objects and then as numbers. */
export function MathTaskView({ task, image, lead, hints, onDone }: TaskProps<MathTask> & { image: string }) {
  const attempt = useAttempt(hints, onDone)
  const example = `${task.a} ${task.op} ${task.b}`
  const question: Clip[] = task.story
    ? [clip.story(task.story)]
    : [clip.number(task.a), clip.phrase(task.op === '+' ? 'plus' : 'minus'), clip.number(task.b)]
  const reveal = attempt.help >= 2

  useEffect(() => {
    void sayNext([...lead, ...question])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const choose = (value: number) => {
    const id = String(value)
    if (attempt.isDone() || attempt.wrong.includes(id)) return
    if (value === task.answer) {
      // The praise keeps playing while the next task appears.
      void sayPraise(clip.number(task.answer))
      attempt.finish(task.story?.text ?? example)
      return
    }
    attempt.miss(id)
    const second = attempt.wrong.length >= 1
    // A mistake on level 2 brings the pictures back, the second one shows the answer.
    const helped = (second || task.level === 2) && attempt.autoHelp()
    if (helped) attempt.raiseHelp(second ? 2 : 1)
    void sayPhrase(second && helped ? 'look' : 'retry')
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-7">
      <div className="flex items-center gap-8">
        <ReplayButton clips={question} />
        <div data-math={example} className="text-[80px] leading-none font-extrabold whitespace-nowrap">
          {example} = {attempt.solved ? task.answer : '?'}
        </div>
      </div>
      {task.level === 1 || (task.level === 2 && attempt.help > 0) ? (
        <Objects task={task} image={image} />
      ) : task.level === 3 ? (
        <TenFrames task={task} />
      ) : (
        <HelpButton
          available={attempt.available}
          onClick={() => {
            if (!attempt.askHelp()) return
            attempt.raiseHelp(1)
            void say(question)
          }}
        />
      )}
      <div className="flex gap-6">
        {task.choices.map((value) => (
          <button
            key={value}
            data-answer={value === task.answer || undefined}
            data-demo={value === task.answer || undefined}
            onClick={() => choose(value)}
            onAnimationEnd={attempt.stopShaking}
            className={`h-32 w-32 text-6xl ${cardClass({
              solved: value === task.answer && attempt.solved,
              reveal: value === task.answer && reveal,
              faded: attempt.wrong.includes(String(value)),
              shaking: attempt.shaking === String(value),
            })}`}
          >
            {value}
          </button>
        ))}
      </div>
    </div>
  )
}
