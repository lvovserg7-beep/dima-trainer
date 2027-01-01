import { useState } from 'react'
import { clip, say } from '../audio'
import { Scene } from '../components/Scene'
import { SpokenButton } from '../components/ui'
import { cards, themeIds, themes, wordByText, words, type ThemeId, type Word } from '../content'
import { itemStats } from '../learning'
import type { JournalEntry } from '../shared'
import { loadProgress } from '../storage'

/** Words without a theme of their own are spread between the pictures, always in the same way. */
const common = words.filter((w) => w.theme === 'common')
function sceneOf(word: Word): ThemeId {
  return word.theme === 'common' ? themeIds[common.indexOf(word) % themeIds.length] : (word.theme as ThemeId)
}

/** Cards that have been collected and words that the child reads by himself. */
export function Collection({ entries, onBack }: { entries: JournalEntry[]; onBack: () => void }) {
  const [tab, setTab] = useState<'cards' | 'words'>('cards')
  const opened = loadProgress().cards
  const mastered = [...itemStats(entries).values()]
    .filter((s) => s.status === 'mastered')
    .map((s) => wordByText.get(s.item))
    .filter((w) => w !== undefined)

  return (
    <div className="flex h-full flex-col items-center gap-6">
      <div className="flex shrink-0 gap-10 pt-3">
        <SpokenButton phrase="hangar" onClick={() => setTab('cards')} className={`h-30 w-60 ${tab === 'cards' ? 'bg-[#ffd98a]' : 'bg-white'} text-[#2b3553]`}>
          <img src="images/ui-hangar.svg" alt="" className="h-14 w-14" draggable={false} />
        </SpokenButton>
        <SpokenButton phrase="myWords" onClick={() => setTab('words')} className={`h-30 w-60 ${tab === 'words' ? 'bg-[#ffd98a]' : 'bg-white'} text-[#2b3553]`}>
          <img src="images/ui-book.svg" alt="" className="h-14 w-14" draggable={false} />
        </SpokenButton>
        <SpokenButton phrase="back" onClick={onBack} className="h-30 w-60 bg-[#6fbf8b] text-[#12301f]">
          <img src="images/star.svg" alt="" className="h-14 w-14" draggable={false} />
        </SpokenButton>
      </div>

      {tab === 'cards' ? (
        <div className="grid max-h-full grid-cols-6 gap-3 overflow-auto" data-cards={opened.length}>
          {cards.map((card) =>
            opened.includes(card.id) ? (
              <button
                key={card.id}
                onClick={() => void say([clip.word(card), clip.fact(card)], 500)}
                className="flex h-32 w-40 flex-col items-center justify-center gap-1 rounded-2xl border-4 border-[#ffd98a] bg-white text-[#2b3553] shadow-md transition-all duration-300 hover:-translate-y-1"
              >
                <img src={card.image} alt="" className="h-18 w-18" draggable={false} />
                <span className="font-extrabold">{card.word}</span>
              </button>
            ) : (
              <div key={card.id} className="flex h-32 w-40 items-center justify-center rounded-2xl bg-white/50">
                <img src={card.image} alt="" className="h-18 w-18 opacity-15 brightness-0" draggable={false} />
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="grid w-full max-w-6xl flex-1 grid-cols-3 gap-4 overflow-auto" data-words={mastered.length}>
          {themeIds.map((theme) => (
            <div key={theme} className={`relative min-h-56 overflow-hidden rounded-3xl shadow-md ${themes[theme].background}`}>
              <Scene theme={theme} />
              <div className="relative flex h-full flex-wrap content-end items-end justify-center gap-3 p-4">
                {mastered
                  .filter((w) => sceneOf(w) === theme)
                  .map((w) => (
                    <button key={w.id} aria-label={w.word} onClick={() => void say(clip.word(w))} className="transition-all duration-300 hover:-translate-y-1">
                      <img src={w.image} alt="" className="h-14 w-14" draggable={false} />
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
