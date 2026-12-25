import phrases from './data/phrases.json'
import type { Word } from './content'

export type PhraseKey = keyof typeof phrases

const SYLLABLE_GAP_MS = 150

let current: HTMLAudioElement | null = null
let turn = 0

/** Same rule as syllable_key() in scripts/generate-audio.py. */
const syllableKey = (syllable: string) => Array.from(syllable, (c) => c.charCodeAt(0).toString(16)).join('-')

function stop() {
  turn++
  current?.pause()
  current = null
  window.speechSynthesis?.cancel()
}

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
function play(file: string, text: string, myTurn: number): Promise<void> {
  if (myTurn !== turn) return Promise.resolve()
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

export function sayPhrase(key: PhraseKey): Promise<void> {
  stop()
  return play(`phrases/${key}`, phrases[key], turn)
}

export function saySyllable(syllable: string): Promise<void> {
  stop()
  return play(`syllables/${syllableKey(syllable)}`, syllable, turn)
}

export function sayWord(word: Word): Promise<void> {
  stop()
  return play(`words/${word.id}`, word.word, turn)
}

/** Syllable by syllable, then nothing else: the child blends the word himself. */
export async function sayBySyllables(word: Word): Promise<void> {
  stop()
  const myTurn = turn
  for (const syllable of word.syllables) {
    if (myTurn !== turn) return
    await play(`syllables/${syllableKey(syllable)}`, syllable, myTurn)
    await new Promise((r) => setTimeout(r, SYLLABLE_GAP_MS))
  }
}

export async function sayPraise(word?: Word): Promise<void> {
  if (word) await sayWord(word)
  const myTurn = turn
  await new Promise((r) => setTimeout(r, 200))
  if (myTurn !== turn) return
  await sayPhrase((['praise1', 'praise2', 'praise3'] as const)[Math.floor(Math.random() * 3)])
}
