import { useEffect, useState } from 'react'
import { clip, say, sayPhrase } from '../audio'
import { children } from '../children'
import { cards, shuffle, wordByText, type Card, type ThemeId } from '../content'
import { currentChild, loadProgress, saveProgress } from '../storage'
import { Icon, SpokenButton } from './ui'

/** Two closed cards to choose from, those of the current theme first. */
function offer(theme: ThemeId, opened: string[]): Card[] {
  const closed = shuffle(cards.filter((c) => !opened.includes(c.id)))
  return [...closed.filter((c) => c.theme === theme), ...closed.filter((c) => c.theme !== theme)].slice(0, 2)
}

/** The end of a mission: choose a card, hear its fact, see what was read without help. */
export function Finish({
  theme,
  readAlone,
  trial,
  onRest,
  onMore,
  onHangar,
}: {
  theme: ThemeId
  readAlone: string[]
  trial: boolean
  onRest: () => void
  onMore: () => void
  onHangar: () => void
}) {
  const [choice] = useState(() => offer(theme, loadProgress().cards))
  const [card, setCard] = useState<Card | null>(null)
  const [stage, setStage] = useState<'pick' | 'card' | 'summary'>(choice.length ? 'pick' : 'summary')

  useEffect(() => {
    void say(choice.length ? [clip.phrase('done'), clip.phrase('pickCard')] : clip.phrase('done'), 400)
  }, [choice])

  const open = (picked: Card) => {
    if (!trial) saveProgress({ cards: [...loadProgress().cards, picked.id] })
    setCard(picked)
    setStage('card')
    void say([clip.word(picked), clip.fact(picked)], 500)
  }

  if (stage === 'pick') {
    return (
      <div className="flex h-full items-center justify-center gap-12">
        {choice.map((c) => (
          <button
            key={c.id}
            data-card={c.id}
            onClick={() => open(c)}
            className="flex h-80 w-72 items-center justify-center rounded-3xl border-8 border-[#ffd98a] bg-white shadow-lg transition-all duration-300 hover:-translate-y-2"
          >
            <img src={c.image} alt="" className="h-48 w-48" draggable={false} />
          </button>
        ))}
      </div>
    )
  }

  if (stage === 'card' && card) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-8">
        <button
          onClick={() => void say([clip.word(card), clip.fact(card)], 500)}
          className="flex w-96 flex-col items-center gap-3 rounded-3xl border-8 border-[#ffd98a] bg-white p-6 text-[#2b3553] shadow-lg"
        >
          <img src={card.image} alt="" className="h-52 w-52" draggable={false} />
          <span className="text-5xl font-extrabold">{card.word}</span>
        </button>
        <button
          aria-label="Дальше"
          onClick={() => {
            setStage('summary')
            const girl = children[currentChild()].girl
            void sayPhrase(readAlone.length ? (girl ? 'summaryGirl' : 'summary') : girl ? 'summaryNoneGirl' : 'summaryNone')
          }}
          className="flex h-32 w-32 items-center justify-center rounded-full bg-[#6fbf8b] text-[#12301f] shadow-md transition-all duration-300 hover:-translate-y-1"
        >
          <Icon name="next" className="h-18 w-18" />
        </button>
      </div>
    )
  }

  return (
    <div data-summary className="flex h-full flex-col items-center justify-center gap-12">
      <div className="flex max-w-5xl flex-wrap items-center justify-center gap-5">
        {readAlone.map((item) => {
          const word = wordByText.get(item)
          return (
            <button
              key={item}
              onClick={() => void say(word ? clip.word(word) : clip.syllable(item))}
              className="flex h-36 w-36 flex-col items-center justify-center rounded-3xl border-4 border-[#ffc94d] bg-white text-[#2b3553] shadow-md"
            >
              {word ? (
                <>
                  <img src={word.image} alt="" className="h-20 w-20" draggable={false} />
                  <span className="text-xl font-extrabold">{item}</span>
                </>
              ) : (
                <span className="text-6xl font-extrabold">{item}</span>
              )}
            </button>
          )
        })}
        {card && (
          <div className="flex h-36 w-36 items-center justify-center rounded-3xl border-4 border-[#ffd98a] bg-[#fff6df] shadow-md">
            <img src={card.image} alt="" className="h-24 w-24" />
          </div>
        )}
      </div>
      <div className="flex gap-10">
        <SpokenButton phrase="rest" onClick={onRest} className="h-48 w-72 bg-[#6fbf8b] text-[#12301f]">
          <img src="images/ui-rest.svg" alt="" className="h-22 w-22" draggable={false} />
        </SpokenButton>
        <SpokenButton phrase="more" onClick={onMore} className="h-48 w-72 bg-white text-[#2b3553]">
          <img src="images/ui-more.svg" alt="" className="h-22 w-22" draggable={false} />
        </SpokenButton>
        <SpokenButton phrase="hangar" onClick={onHangar} className="h-48 w-72 bg-white text-[#2b3553]">
          <img src="images/ui-hangar.svg" alt="" className="h-22 w-22" draggable={false} />
        </SpokenButton>
      </div>
    </div>
  )
}
