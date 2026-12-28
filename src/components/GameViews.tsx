import { useEffect, useRef, useState } from 'react'
import { clip, say, sayNext, sayPhrase, sayPraise } from '../audio'
import type { BuildTask, OddTask, OrderTask, PairsTask, TruthTask, Word } from '../content'
import type { Answer } from '../session'
import { cardClass, HelpButton, Icon, ReplayButton, SpokenButton } from './ui'
import { useAttempt, type TaskProps } from './useAttempt'

/** `data-demo` marks the next right click: DemoHand uses it to show how the game is played. */

const Picture = ({ word, size = 'h-32 w-32' }: { word: Word; size?: string }) => (
  <img src={word.image} alt="" className={size} draggable={false} />
)

/** Hears a word and puts its syllables in order. */
export function BuildTaskView({ task, lead, hints, onDone }: TaskProps<BuildTask>) {
  const attempt = useAttempt(hints, onDone)
  const parts = task.target.syllables
  const word = clip.word(task.target)
  const [placed, setPlaced] = useState<number[]>([])
  const [slotHelp, setSlotHelp] = useState(0)
  const expected = parts[placed.length]
  const nextTile = task.tiles.findIndex((s, i) => s === expected && !placed.includes(i))

  useEffect(() => {
    void sayNext([...lead, word])
  }, [])

  const choose = (index: number) => {
    if (attempt.isDone() || placed.includes(index)) return
    const syllable = task.tiles[index]
    if (syllable !== expected) {
      attempt.miss(syllable)
      if (attempt.wrong.length >= 1 && attempt.autoHelp()) {
        attempt.raiseHelp(2)
        setSlotHelp(2)
      }
      void say([clip.phrase('retry'), clip.syllable(expected)])
      return
    }
    setPlaced([...placed, index])
    setSlotHelp(0)
    if (placed.length + 1 < parts.length) return void say(clip.syllable(syllable))
    void sayPraise(word)
    attempt.finish(task.target.word)
  }

  return (
    <div data-build={task.target.word} className="flex h-full flex-col items-center justify-center gap-7">
      <div className="flex items-center gap-8">
        <ReplayButton clips={word} />
        <Picture word={task.target} />
        <div className={`flex text-[72px] font-extrabold transition-all duration-700 ${attempt.solved ? 'gap-0' : 'gap-4'}`}>
          {parts.map((_, i) => (
            <div
              key={i}
              className={`flex h-28 min-w-36 items-center justify-center rounded-2xl px-2 transition-all duration-700 ${
                attempt.solved ? 'min-w-0 px-0' : 'border-4 border-dashed border-current/40'
              }`}
            >
              {task.tiles[placed[i]] ?? ''}
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-8">
        {task.tiles.map((syllable, i) => (
          <button
            key={i}
            data-answer={i === nextTile || undefined}
            data-demo={i === nextTile || undefined}
            onClick={() => choose(i)}
            onAnimationEnd={attempt.stopShaking}
            className={`h-36 w-44 text-[64px] ${placed.includes(i) ? 'invisible' : ''} ${cardClass({
              reveal: i === nextTile && slotHelp >= 2,
              shaking: attempt.shaking === syllable,
            })}`}
          >
            {syllable}
          </button>
        ))}
      </div>
      <HelpButton
        available={attempt.available}
        onClick={() => {
          if (!attempt.askHelp()) return
          const step = Math.min(slotHelp + 1, 2)
          setSlotHelp(step)
          attempt.raiseHelp(step)
          void say(clip.syllable(expected))
        }}
      />
    </div>
  )
}

/** Matches words with pictures. Every word gets its own result. */
export function PairsTaskView({ task, lead, hints, onDone }: TaskProps<PairsTask>) {
  const attempt = useAttempt(hints, onDone)
  const [matched, setMatched] = useState<string[]>([])
  const [word, setWord] = useState<Word | null>(null)
  const [picture, setPicture] = useState<Word | null>(null)
  const answers = useRef(
    new Map(task.words.map((w): [string, Answer] => [w.id, { item: w.word, hint: false, mistake: false, help: 0, wrong: [] }])),
  )

  useEffect(() => {
    if (lead.length) void sayNext(lead)
  }, [])

  const check = (chosenWord: Word | null, chosenPicture: Word | null) => {
    setWord(chosenWord)
    setPicture(chosenPicture)
    if (!chosenWord || !chosenPicture) return
    if (chosenWord.id !== chosenPicture.id) {
      const answer = answers.current.get(chosenWord.id)!
      answer.mistake = true
      answer.wrong.push(chosenPicture.word)
      attempt.miss(chosenPicture.id)
      setPicture(null)
      void sayPhrase('retry')
      return
    }
    const now = [...matched, chosenWord.id]
    setMatched(now)
    setWord(null)
    setPicture(null)
    if (now.length < task.words.length) return void say(clip.word(chosenWord))
    void sayPraise(clip.word(chosenWord))
    attempt.finish('', undefined, [...answers.current.values()])
  }

  const help = () => {
    const target = word ?? task.words.find((w) => !matched.includes(w.id))
    if (!target || !attempt.askHelp()) return
    setWord(target)
    const answer = answers.current.get(target.id)!
    answer.hint = true
    answer.help = Math.min(answer.help + 1, 2)
    const syllables = target.syllables.map(clip.syllable)
    void say(answer.help === 1 && syllables.length > 1 ? syllables : [...syllables, clip.word(target)])
  }

  const next = word ?? task.words.find((w) => !matched.includes(w.id))
  return (
    <div data-pairs className="flex h-full flex-col items-center justify-center gap-8">
      <div className="flex gap-8">
        {task.words.map((w) => (
          <button
            key={w.id}
            data-demo={(!word && next?.id === w.id) || undefined}
            data-pair-word={w.word}
            onClick={() => !matched.includes(w.id) && check(w, picture)}
            className={`h-32 w-72 text-5xl ${cardClass({ solved: matched.includes(w.id), reveal: word?.id === w.id })} ${
              matched.includes(w.id) ? 'opacity-60' : ''
            }`}
          >
            {w.syllables.map((s, i) => (
              <span key={i} className={i % 2 ? 'text-[#d07a3f]' : ''}>
                {s}
              </span>
            ))}
          </button>
        ))}
      </div>
      <div className="flex gap-8">
        {task.pictures.map((w) => (
          <button
            key={w.id}
            data-demo={(word && next?.id === w.id) || undefined}
            data-pair-picture={w.word}
            onClick={() => !matched.includes(w.id) && check(word, w)}
            onAnimationEnd={attempt.stopShaking}
            className={`h-48 w-72 ${cardClass({
              solved: matched.includes(w.id),
              reveal: picture?.id === w.id,
              shaking: attempt.shaking === w.id,
            })} ${matched.includes(w.id) ? 'opacity-60' : ''}`}
          >
            <Picture word={w} />
          </button>
        ))}
      </div>
      <HelpButton available={attempt.available} onClick={help} />
    </div>
  )
}

/** A voiced statement and a picture. Every answer is explained. */
export function TruthTaskView({ task, lead, hints, onDone }: TaskProps<TruthTask>) {
  const attempt = useAttempt(hints, onDone)
  const { statement } = task
  const right = statement.answer ? 'yes' : 'no'

  useEffect(() => {
    void sayNext([...lead, clip.statement(statement)])
  }, [])

  const choose = (value: 'yes' | 'no') => {
    if (attempt.isDone()) return
    if (value !== right) {
      if (!attempt.wrong.length) attempt.miss(value === 'yes' ? 'Да' : 'Нет')
      void say(clip.why(statement))
      return
    }
    // After a mistake the explanation has just been heard.
    attempt.finish(statement.text, attempt.wrong.length ? sayPraise() : sayPraise(clip.why(statement)))
  }

  const button = (value: 'yes' | 'no') => (
    <SpokenButton
      phrase={value}
      data-demo={value === right || undefined}
      onClick={() => choose(value)}
      className={`h-44 w-56 border-6 bg-white text-[#2b3553] ${
        value !== right ? 'border-transparent' : attempt.solved ? 'border-[#6fbf8b]' : attempt.wrong.length ? 'border-[#ffc94d]' : 'border-transparent'
      } ${value !== right && attempt.wrong.length ? 'opacity-35' : ''}`}
    >
      <Icon name={value === 'yes' ? 'check' : 'cross'} className={`h-20 w-20 ${value === 'yes' ? 'text-[#4c9c69]' : 'text-[#5b78b5]'}`} />
    </SpokenButton>
  )

  return (
    <div data-truth={right} className="flex h-full flex-col items-center justify-center gap-10">
      <div className="flex items-center gap-10">
        <ReplayButton clips={clip.statement(statement)} />
        <div className="flex h-64 w-64 items-center justify-center rounded-3xl bg-white shadow-md">
          <img src={statement.image} alt="" className="h-48 w-48" draggable={false} />
        </div>
      </div>
      <div className="flex gap-12">
        {button('yes')}
        {button('no')}
      </div>
    </div>
  )
}

/** Three pictures of one group and a stranger. */
export function OddTaskView({ task, lead, hints, onDone }: TaskProps<OddTask>) {
  const attempt = useAttempt(hints, onDone)

  useEffect(() => {
    if (lead.length) void sayNext(lead)
  }, [])

  const choose = (choice: Word) => {
    if (attempt.isDone() || attempt.wrong.includes(choice.word)) return
    if (choice.id === task.odd.id) {
      void sayPraise(clip.word(choice))
      attempt.finish(choice.word)
      return
    }
    attempt.miss(choice.word)
    const helped = attempt.wrong.length >= 1 && attempt.autoHelp()
    if (helped) attempt.raiseHelp(1)
    void sayPhrase(helped ? 'look' : 'retry')
  }

  return (
    <div data-odd className="flex h-full flex-col items-center justify-center gap-10">
      <ReplayButton clips={clip.phrase('oddIntro')} />
      <div className="grid grid-cols-4 gap-8">
        {task.choices.map((choice) => {
          const isOdd = choice.id === task.odd.id
          return (
            <button
              key={choice.id}
              data-answer={isOdd || undefined}
              data-demo={isOdd || undefined}
              onClick={() => choose(choice)}
              onAnimationEnd={attempt.stopShaking}
              className={`h-56 w-56 ${cardClass({
                solved: isOdd && attempt.solved,
                reveal: isOdd && attempt.help > 0,
                faded: attempt.wrong.includes(choice.word),
                shaking: attempt.shaking === choice.word,
              })}`}
            >
              <Picture word={choice} size="h-40 w-40" />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Looks at a row of pictures as long as needed, then repeats it. */
export function OrderTaskView({ task, lead, hints, onDone }: TaskProps<OrderTask>) {
  const attempt = useAttempt(hints, onDone)
  const [looking, setLooking] = useState(true)
  const [count, setCount] = useState(0)
  const [reveal, setReveal] = useState(false)
  const expected = task.pictures[count]

  useEffect(() => {
    if (lead.length) void sayNext(lead)
  }, [])

  const choose = (choice: Word) => {
    if (attempt.isDone()) return
    if (choice.id !== expected.id) {
      attempt.miss(choice.word)
      const helped = attempt.wrong.length >= 1 && attempt.autoHelp()
      if (helped) {
        attempt.raiseHelp(2)
        setReveal(true)
      }
      void sayPhrase(helped ? 'look' : 'retry')
      return
    }
    setReveal(false)
    setCount(count + 1)
    if (count + 1 < task.pictures.length) return void say(clip.word(choice))
    void sayPraise(clip.word(choice))
    attempt.finish(task.pictures.map((w) => w.word).join(', '))
  }

  return (
    <div data-order={looking ? 'look' : 'repeat'} className="flex h-full flex-col items-center justify-center gap-8">
      <div className="flex gap-6">
        {task.pictures.map((w, i) => (
          <div
            key={w.id}
            className={`flex h-48 w-48 flex-col items-center justify-center gap-2 rounded-3xl ${
              looking || i < count ? 'bg-white shadow-md' : 'border-4 border-dashed border-current/40'
            }`}
          >
            {(looking || i < count) && <Picture word={w} />}
          </div>
        ))}
      </div>
      {looking ? (
        <button
          aria-label="Запомнил"
          data-demo
          data-answer
          onClick={() => {
            setLooking(false)
            void sayPhrase('orderGo')
          }}
          className="flex h-36 w-36 items-center justify-center rounded-full bg-[#6fbf8b] text-[#12301f] shadow-md transition-all duration-300 hover:-translate-y-1"
        >
          <Icon name="check" className="h-20 w-20" />
        </button>
      ) : (
        <>
          <div className="flex gap-6">
            {task.shuffled.map((w) => {
              const used = task.pictures.findIndex((p) => p.id === w.id) < count
              return (
                <button
                  key={w.id}
                  data-answer={w.id === expected?.id || undefined}
                  data-demo={w.id === expected?.id || undefined}
                  onClick={() => choose(w)}
                  onAnimationEnd={attempt.stopShaking}
                  className={`h-48 w-48 ${used ? 'invisible' : ''} ${cardClass({
                    reveal: reveal && w.id === expected?.id,
                    shaking: attempt.shaking === w.word,
                  })}`}
                >
                  <Picture word={w} />
                </button>
              )
            })}
          </div>
          <HelpButton
            available={attempt.available}
            onClick={() => {
              if (!attempt.askHelp()) return
              attempt.raiseHelp(1)
              // The row can be looked at again.
              setLooking(true)
            }}
          />
        </>
      )}
    </div>
  )
}
