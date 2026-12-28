import phrases from './data/phrases.json'
import type { Card, Statement, Word } from './content'

export type PhraseKey = keyof typeof phrases

const GAP_MS = 150

/** One recording and its text for the system voice in case the file is missing. */
export interface Clip {
  file: string
  text: string
}

/** Same rule as syllable_key() in scripts/generate-audio.py. */
const syllableKey = (syllable: string) => Array.from(syllable, (c) => c.charCodeAt(0).toString(16)).join('-')

export const clip = {
  phrase: (key: PhraseKey): Clip => ({ file: `phrases/${key}`, text: phrases[key] }),
  syllable: (syllable: string): Clip => ({ file: `syllables/${syllableKey(syllable)}`, text: syllable }),
  word: (word: Pick<Word, 'id' | 'word'>): Clip => ({ file: `words/${word.id}`, text: word.word }),
  number: (n: number): Clip => ({ file: `numbers/${n}`, text: String(n) }),
  fact: (card: Card): Clip => ({ file: `cards/${card.id}`, text: card.fact }),
  statement: (s: Statement): Clip => ({ file: `truth/${s.id}`, text: s.text }),
  why: (s: Statement): Clip => ({ file: `truth/${s.id}-why`, text: s.why }),
  story: (s: { id: string; text: string }): Clip => ({ file: `stories/${s.id}`, text: s.text }),
}

let current: HTMLAudioElement | null = null
let turn = 0
let last: Promise<unknown> = Promise.resolve()

function speak(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve()
    const utterance = new SpeechSynthesisUtterance(text.toLowerCase())
    utterance.lang = 'ru-RU'
    utterance.rate = 0.8
    utterance.onend = () => resolve()
    utterance.onerror = () => resolve()
    window.speechSynthesis.speak(utterance)
  })
}

/** Plays the local MP3 and falls back to the system voice if there is none. */
function play({ file, text }: Clip, myTurn: number): Promise<void> {
  return new Promise((resolve) => {
    const audio = new Audio(`./audio/${file}.mp3`)
    current = audio
    let fellBack = false
    const fallback = () => {
      if (fellBack || myTurn !== turn) return resolve()
      fellBack = true
      void speak(text).then(resolve)
    }
    audio.onended = () => resolve()
    audio.onpause = () => resolve()
    audio.onerror = fallback
    audio.play().catch(fallback)
  })
}

/** Interrupts whatever is playing. Resolves to false if it was interrupted itself. */
export function say(clips: Clip | Clip[], gap = GAP_MS): Promise<boolean> {
  const myTurn = ++turn
  current?.pause()
  current = null
  window.speechSynthesis?.cancel()

  const run = async () => {
    for (const [i, item] of [clips].flat().entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, gap))
      if (myTurn !== turn) return false
      await play(item, myTurn)
    }
    return myTurn === turn
  }
  const result = run()
  last = result
  return result
}

/** Resolves when the current voice stops. */
export const settled = () => last

/** Waits for the praise of the previous task. Dropped if the child has already done something. */
export async function sayNext(clips: Clip | Clip[]): Promise<boolean> {
  const before = turn
  await last
  return before === turn ? say(clips) : false
}

export const sayPhrase = (key: PhraseKey) => say(clip.phrase(key))

/** Repeats the answer and praises. */
export function sayPraise(...answer: Clip[]): Promise<boolean> {
  const praise = (['praise1', 'praise2', 'praise3'] as const)[Math.floor(Math.random() * 3)]
  return say([...answer, clip.phrase(praise)], 200)
}
