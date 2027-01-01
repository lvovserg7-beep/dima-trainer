import cardList from './data/cards.json'
import storyList from './data/stories.json'
import truthList from './data/truth.json'
import wordList from './data/words.json'
import type { PhraseKey } from './audio'
import type { GameId, ThemeId } from './shared'

export type { ThemeId }

export interface Word {
  id: string
  word: string
  syllables: string[]
  level: number
  theme: string
  image: string
  group?: string
}

export interface Card {
  id: string
  theme: ThemeId
  word: string
  image: string
  fact: string
}

export interface Statement {
  id: string
  image: string
  answer: boolean
  text: string
  why: string
}

type Op = '+' | '−'

interface Story {
  id: string
  theme: ThemeId
  a: number
  b: number
  op: Op
  text: string
}

export const words = wordList as Word[]
export const cards = cardList as Card[]
export const statements = truthList as Statement[]
export const stories = storyList as Story[]

export const wordByText = new Map(words.map((w) => [w.word, w]))

export const themes: Record<
  ThemeId,
  { title: string; phrase: PhraseKey; picture: string; object: string; background: string }
> = {
  cars: { title: 'Гараж', phrase: 'themeCars', picture: 'images/mashina.svg', object: 'images/wheel.svg', background: 'bg-[#fdf3e3] text-[#2b3553]' },
  robots: { title: 'Лаборатория', phrase: 'themeRobots', picture: 'images/robot.svg', object: 'images/battery.svg', background: 'bg-[#eaf5ee] text-[#22403a]' },
  space: { title: 'Космодром', phrase: 'themeSpace', picture: 'images/raketa.svg', object: 'images/planeta.svg', background: 'bg-[#1d2a4a] text-[#f2f4ff]' },
  animals: { title: 'Заповедник', phrase: 'themeAnimals', picture: 'images/lisa.svg', object: 'images/paw.svg', background: 'bg-[#f3f6e4] text-[#34421f]' },
  sea: { title: 'Море', phrase: 'themeSea', picture: 'images/parusnik.svg', object: 'images/yakor.svg', background: 'bg-[#e7f4fa] text-[#1e3a4c]' },
  farm: { title: 'Ферма', phrase: 'themeFarm', picture: 'images/korova.svg', object: 'images/yaytso.svg', background: 'bg-[#f6f0e4] text-[#3d3424]' },
}
export const themeIds = Object.keys(themes) as ThemeId[]

/** New games open in this order, one at a time. */
export const games: { id: GameId; title: string; needsStep: number }[] = [
  { id: 'build', title: 'Собери слово', needsStep: 1 },
  { id: 'truth', title: 'Правда или нет', needsStep: 0 },
  { id: 'pairs', title: 'Слово и картинка', needsStep: 2 },
  { id: 'odd', title: 'Что лишнее', needsStep: 0 },
  { id: 'order', title: 'Запомни порядок', needsStep: 0 },
  { id: 'story', title: 'Счёт в сюжете', needsStep: 0 },
]

export interface FindTask {
  kind: 'find'
  target: string
  choices: string[]
}

export interface NameTask {
  kind: 'name'
  target: string
}

export interface WordTask {
  /** In a bridge the first syllable is voiced and the child reads the rest. */
  kind: 'bridge' | 'word'
  target: Word
  choices: Word[]
  /** Syllables stand apart from the start. */
  split: boolean
}

export interface BuildTask {
  kind: 'build'
  target: Word
  tiles: string[]
}

export interface PairsTask {
  kind: 'pairs'
  words: Word[]
  pictures: Word[]
}

export interface MathTask {
  kind: 'math' | 'story'
  level: number
  a: number
  b: number
  op: Op
  answer: number
  choices: number[]
  story?: { id: string; text: string }
}

export interface TruthTask {
  kind: 'truth'
  statement: Statement
}

export interface OddTask {
  kind: 'odd'
  odd: Word
  choices: Word[]
}

export interface OrderTask {
  kind: 'order'
  pictures: Word[]
  shuffled: Word[]
}

export type Task =
  | FindTask
  | NameTask
  | WordTask
  | BuildTask
  | PairsTask
  | MathTask
  | TruthTask
  | OddTask
  | OrderTask

export const random = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

export function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(0, i)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** Dictionary level for a reading step. */
export const wordLevel = (step: number) => (step >= 5 ? 3 : step === 4 ? 2 : 1)

/** The first two choices are clearly different; with three, one of them differs by a single letter. */
export function findTask(target: string, pool: string[], count: number): FindTask {
  const [consonant, vowel] = target
  const others = shuffle(pool.filter((s) => s !== target))
  const close = others.filter((s) => s[0] === consonant || s[1] === vowel)
  const far = others.filter((s) => s[0] !== consonant && s[1] !== vowel)
  const wrong = count > 2 ? [...close.slice(0, 1), ...far] : far
  return { kind: 'find', target, choices: shuffle([target, ...wrong.slice(0, count - 1)]) }
}

/** The bigger, the easier it is to confuse the two words by looking at one part only. */
export function similarity(a: Word, b: Word): number {
  const shared = a.syllables.filter((s, i) => b.syllables[i] === s).length
  const letters = Array.from(a.word).filter((c, i) => b.word[i] === c).length
  return shared * 2 + letters + (a.word.length === b.word.length ? 0.5 : 0)
}

export function wordTask(kind: WordTask['kind'], target: Word, step: number): WordTask {
  const others = shuffle(words.filter((w) => w.level === target.level && w.id !== target.id))
  let wrong: Word[]
  if (step <= 2) {
    // Nothing in common, not even the first letter.
    const different = others.filter((w) => w.word[0] !== target.word[0] && similarity(target, w) < 1)
    wrong = (different.length ? different : others).slice(0, 1)
  } else {
    const [similar, ...rest] = others.sort((a, b) => similarity(target, b) - similarity(target, a))
    // On the "similar words" step both wrong pictures are close, later only one.
    wrong = step === 3 ? [similar, rest[0]] : [similar, rest[random(1, rest.length - 1)]]
  }
  return { kind, target, choices: shuffle([target, ...wrong]), split: target.level < 3 && target.syllables.length > 1 }
}

export function buildTask(target: Word, step: number): BuildTask {
  const tiles = [...target.syllables]
  if (step >= 3) {
    const extra = shuffle(words.filter((w) => w.level === target.level).flatMap((w) => w.syllables))
    tiles.push(extra.find((s) => !tiles.includes(s))!)
  }
  let mixed = shuffle(tiles)
  // The tiles must not already stand in the right order.
  while (mixed.join() === tiles.join()) mixed = shuffle(tiles)
  return { kind: 'build', target, tiles: mixed }
}

export function mathTask(level: number): MathTask {
  const limit = level === 3 ? 20 : 10
  const op: Op = Math.random() < 0.5 ? '+' : '−'
  let a: number
  let b: number
  if (op === '+') {
    const sum = level === 3 ? random(11, limit) : random(3, limit)
    a = level === 3 ? random(sum - 10, 10) : random(1, sum - 1)
    b = sum - a
  } else {
    a = level === 3 ? random(11, limit) : random(3, limit)
    b = random(1, level === 3 ? 9 : a - 1)
  }
  return { kind: 'math', level, a, b, op, ...withChoices(a, b, op, limit) }
}

export function storyTask(story: Story): MathTask {
  const { id, text, a, b, op } = story
  return { kind: 'story', level: 1, a, b, op, story: { id, text }, ...withChoices(a, b, op, 10) }
}

function withChoices(a: number, b: number, op: Op, limit: number) {
  const answer = op === '+' ? a + b : a - b
  const near = shuffle([-2, -1, 1, 2, 3].map((d) => answer + d).filter((n) => n >= 0 && n <= limit)).slice(0, 3)
  return { answer, choices: [answer, ...near].sort((x, y) => x - y) }
}

const clearGroups = ['animal', 'food', 'transport', 'body']

export function oddTask(): OddTask {
  const [main, other] = shuffle(clearGroups)
  const same = shuffle(words.filter((w) => w.group === main)).slice(0, 3)
  const odd = shuffle(words.filter((w) => w.group === other))[0]
  return { kind: 'odd', odd, choices: shuffle([...same, odd]) }
}

export function orderTask(theme: ThemeId, count: number): OrderTask {
  const own = shuffle(words.filter((w) => w.theme === theme))
  const pictures = own.slice(0, count)
  let shuffled = shuffle(pictures)
  while (shuffled.every((w, i) => w.id === pictures[i].id)) shuffled = shuffle(pictures)
  return { kind: 'order', pictures, shuffled }
}
