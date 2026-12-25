import words from './data/words.json'
import type { Settings } from './shared'

export type ThemeId = 'cars' | 'robots' | 'space' | 'animals'

export interface Word {
  id: string
  word: string
  syllables: string[]
  level: number
  theme: string
  image: string
}

export const themes: Record<ThemeId, { title: string; picture: string; object: string; background: string }> = {
  cars: { title: 'Гараж', picture: 'images/mashina.svg', object: 'images/wheel.svg', background: 'bg-[#fdf3e3] text-[#2b3553]' },
  robots: { title: 'Лаборатория', picture: 'images/robot.svg', object: 'images/battery.svg', background: 'bg-[#eaf5ee] text-[#22403a]' },
  space: { title: 'Космодром', picture: 'images/raketa.svg', object: 'images/planeta.svg', background: 'bg-[#1d2a4a] text-[#f2f4ff]' },
  animals: { title: 'Заповедник', picture: 'images/lisa.svg', object: 'images/paw.svg', background: 'bg-[#f3f6e4] text-[#34421f]' },
}

export interface ReadingTask {
  kind: 'reading'
  level: number
  target: Word
  choices: Word[]
}

export interface MathTask {
  kind: 'math'
  level: number
  a: number
  b: number
  op: '+' | '−'
  answer: number
  choices: number[]
}

export type Task = ReadingTask | MathTask

const all = words as Word[]

const random = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

export function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(0, i)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** Theme words first, then the common set, then other themes. */
function pickTargets(theme: ThemeId, level: number, count: number): Word[] {
  const pool = all.filter((w) => w.level === level)
  const own = shuffle(pool.filter((w) => w.theme === theme))
  const common = shuffle(pool.filter((w) => w.theme === 'common'))
  const rest = shuffle(pool.filter((w) => w.theme !== theme && w.theme !== 'common'))
  const ownCount = Math.min(own.length, Math.ceil(count / 2))
  return shuffle([...own.slice(0, ownCount), ...common, ...own.slice(ownCount), ...rest].slice(0, count))
}

function readingTask(target: Word, level: number): ReadingTask {
  const others = shuffle(all.filter((w) => w.level === level && w.id !== target.id)).slice(0, level === 1 ? 2 : 3)
  return { kind: 'reading', level, target, choices: shuffle([target, ...others]) }
}

function mathTask(level: number): MathTask {
  const limit = level === 3 ? 20 : 10
  const op = Math.random() < 0.5 ? '+' : '−'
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
  const answer = op === '+' ? a + b : a - b
  const near = shuffle([-2, -1, 1, 2, 3].map((d) => answer + d).filter((n) => n >= 0 && n <= limit)).slice(0, 3)
  return { kind: 'math', level, a, b, op, answer, choices: [answer, ...near].sort((x, y) => x - y) }
}

/** Reading with a math "rest" after every few words. */
export function buildMission(theme: ThemeId, settings: Settings): Task[] {
  const length = settings.missionLength
  const mathCount = length >= 8 ? 2 : 1
  const readingCount = length - mathCount
  const reading: Task[] = pickTargets(theme, settings.readingLevel, readingCount).map((w) =>
    readingTask(w, settings.readingLevel),
  )
  const step = Math.ceil(readingCount / mathCount)
  const tasks: Task[] = []
  for (let i = 0; i < readingCount; i++) {
    tasks.push(reading[i])
    if ((i + 1) % step === 0 || i === readingCount - 1) {
      if (tasks.filter((t) => t.kind === 'math').length < mathCount) tasks.push(mathTask(settings.mathLevel))
    }
  }
  return tasks
}
