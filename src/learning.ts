import letters from './data/letters.json'
import type { AnswerEntry, JournalEntry, TaskType } from './shared'

/** Rules of learning, computed only from the journal. No side effects. */

export const MAX_STEP = 5
const GOLDS_TO_STEP_UP = 5
const MISTAKES_TO_STEP_DOWN = 2
const DAYS_TO_MASTER = 3

export const readingTypes: TaskType[] = ['find', 'name', 'bridge', 'word', 'build', 'pairs']
export const mathTypes: TaskType[] = ['math', 'story']
/** Here the child reads without having heard the word, so only these prove that it is mastered. */
const masteryTypes: TaskType[] = ['find', 'word', 'pairs']
/** One entry per task, so a streak counts tasks. */
const streakTypes: TaskType[] = ['find', 'bridge', 'word', 'build']

export const isAnswer = (entry: JournalEntry): entry is AnswerEntry => entry.kind === 'answer'
/** The program cannot hear whether a syllable was read aloud correctly. */
export const isScored = (entry: AnswerEntry) => entry.type !== 'name'
export const isSolo = (entry: AnswerEntry) => !entry.hint && !entry.mistake

export function dayKey(date: Date | string): string {
  const d = new Date(date)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export type ItemStatus = 'mastered' | 'learning' | 'hard'

export interface ItemStats {
  item: string
  kind: 'syllable' | 'word'
  status: ItemStatus
  total: number
  solo: number
  lastSolo: boolean
  lastDay: string
  /** What was chosen instead, with counts. */
  confused: Map<string, number>
}

/** Statistics of every syllable and word the child has met. */
export function itemStats(entries: JournalEntry[]): Map<string, ItemStats> {
  const groups = new Map<string, AnswerEntry[]>()
  for (const entry of entries) {
    if (!isAnswer(entry) || !isScored(entry) || !readingTypes.includes(entry.type)) continue
    const list = groups.get(entry.item)
    if (list) list.push(entry)
    else groups.set(entry.item, [entry])
  }

  const result = new Map<string, ItemStats>()
  for (const [item, list] of groups) {
    const last = list[list.length - 1]
    const soloDays = new Set(list.filter((e) => isSolo(e) && masteryTypes.includes(e.type)).map((e) => dayKey(e.at)))
    const recentHelp = list.slice(-4).filter((e) => !isSolo(e)).length
    const confused = new Map<string, number>()
    for (const wrong of list.flatMap((e) => e.wrong)) confused.set(wrong, (confused.get(wrong) ?? 0) + 1)
    result.set(item, {
      item,
      kind: list.some((e) => e.type === 'find') ? 'syllable' : 'word',
      status: soloDays.size >= DAYS_TO_MASTER && isSolo(last) ? 'mastered' : recentHelp >= 2 ? 'hard' : 'learning',
      total: list.length,
      solo: list.filter(isSolo).length,
      lastSolo: isSolo(last),
      lastDay: dayKey(last.at),
      confused,
    })
  }
  return result
}

/** Five golds in a row: one step up. Two mistakes in a row: one step down. */
export function nextStep(entries: JournalEntry[], step: number): number {
  let golds = 0
  let mistakes = 0
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]
    if (!isAnswer(entry) || !streakTypes.includes(entry.type)) continue
    // The streak starts again after every change of the step.
    if (entry.step !== step) break
    if (isSolo(entry) && !mistakes) golds++
    else if (entry.mistake && !golds) mistakes++
    else break
    if (golds >= GOLDS_TO_STEP_UP) return Math.min(MAX_STEP, step + 1)
    if (mistakes >= MISTAKES_TO_STEP_DOWN) return Math.max(0, step - 1)
  }
  return step
}

/** The first short mission shows where to start. */
export function placementStep(answers: { type: TaskType; solo: boolean }[]): number {
  const solo = (type: TaskType) => answers.filter((a) => a.type === type && a.solo).length
  if (solo('word') && solo('bridge')) return 2
  if (solo('bridge') || solo('find') >= 2) return 1
  return 0
}

function combine(consonants: string[], vowels: string[]): string[] {
  return consonants.flatMap((c) => vowels.map((v) => c + v)).filter((s) => !letters.never.includes(s))
}

/** Syllables the child works with. A new letter comes when most of the current ones are familiar. */
export function openSyllables(stats: Map<string, ItemStats>): string[] {
  const vowels = [...letters.vowels]
  const consonants = [...letters.consonants]
  let open = combine(consonants, vowels)
  for (const letter of letters.next) {
    const known = open.filter((s) => (stats.get(s)?.solo ?? 0) > 0).length
    if (known < open.length * 0.8) break
    if (letters.allVowels.includes(letter)) vowels.push(letter)
    else consonants.push(letter)
    open = combine(consonants, vowels)
  }
  return open
}
