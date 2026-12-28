import { dayKey, isAnswer, isScored, isSolo, mathTypes, readingTypes } from './learning'
import type { AnswerEntry, JournalEntry, TaskType, ThemeId } from './shared'

/** Turns the journal into what the parent sees. No side effects. */

export const typeNames: Record<TaskType, string> = {
  find: 'Найди слог',
  name: 'Назови слог',
  bridge: 'Дочитай слово',
  word: 'Прочитай слово',
  build: 'Собери слово',
  pairs: 'Слово и картинка',
  math: 'Счёт',
  story: 'Счёт в сюжете',
  truth: 'Правда или нет',
  odd: 'Что лишнее',
  order: 'Запомни порядок',
}

/** A task with both a mistake and a hint counts as a mistake here; the journal shows both. */
export type Result = 'solo' | 'hint' | 'mistake'
export const resultOf = (e: AnswerEntry): Result => (e.mistake ? 'mistake' : e.hint ? 'hint' : 'solo')

export function resultText(e: AnswerEntry): string {
  if (!isScored(e)) return 'без оценки'
  if (e.mistake) return e.hint ? 'после ошибки, с подсказкой' : 'после ошибки'
  return e.hint ? 'с подсказкой' : 'без помощи'
}

export function weekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export interface Week {
  start: Date
  solo: number
  hint: number
  mistake: number
  total: number
}

/** The last `count` calendar weeks, the current one at the end. */
export function weeks(answers: AnswerEntry[], count: number, now = new Date()): Week[] {
  const current = weekStart(now)
  const list = Array.from({ length: count }, (_, i): Week => ({
    start: addDays(current, (i - count + 1) * 7),
    solo: 0,
    hint: 0,
    mistake: 0,
    total: 0,
  }))
  for (const answer of answers) {
    const start = dayKey(weekStart(new Date(answer.at)))
    const week = list.find((w) => dayKey(w.start) === start)
    if (!week) continue
    week[resultOf(answer)]++
    week.total++
  }
  return list
}

const MIN_ANSWERS = 20

/** The main conclusion in words. Too few answers give no conclusion. */
export function conclusion(answers: AnswerEntry[], now = new Date()): string {
  const [previous, current] = weeks(answers, 2, now)
  if (previous.total + current.total < MIN_ANSWERS) {
    return `Данных пока мало: ответов за две недели ${previous.total + current.total}. Выводы появятся после ${MIN_ANSWERS}.`
  }
  if (!current.total) return `На этой неделе ответов ещё нет, на прошлой без помощи: ${previous.solo} из ${previous.total}.`
  const thisWeek = `На этой неделе без помощи: ${current.solo} из ${current.total}`
  return previous.total ? `${thisWeek}, на прошлой: ${previous.solo} из ${previous.total}.` : `${thisWeek}.`
}

export const readingAnswers = (entries: JournalEntry[]) =>
  entries.filter(isAnswer).filter((e) => isScored(e) && readingTypes.includes(e.type))
export const mathAnswers = (entries: JournalEntry[]) => entries.filter(isAnswer).filter((e) => mathTypes.includes(e.type))

export interface MissionRow {
  id: string
  at: string
  theme?: ThemeId
  state: 'completed' | 'parent' | 'interrupted'
  answers: AnswerEntry[]
}

/** Missions, the latest first. */
export function missionRows(entries: JournalEntry[]): MissionRow[] {
  const rows = new Map<string, MissionRow>()
  for (const entry of entries) {
    let row = rows.get(entry.mission)
    if (!row) rows.set(entry.mission, (row = { id: entry.mission, at: entry.at, state: 'interrupted', answers: [] }))
    if (isAnswer(entry)) row.answers.push(entry)
    else if (entry.state === 'start') row.theme = entry.theme
    else row.state = entry.state
  }
  return [...rows.values()].reverse()
}

export const soloCount = (answers: AnswerEntry[]) => answers.filter((e) => isScored(e) && isSolo(e)).length

export const missionStateText = { completed: 'пройдена', parent: 'закрыта кодом', interrupted: 'прервана' }

/** Semicolons: Excel with Russian settings opens such a file as a table. */
export function toCsv(entries: JournalEntry[]): string {
  const cell = (value: string | number) => {
    let text = String(value)
    // "+" and "-" at the start would be taken for a formula.
    if (/^[=+\-@]/.test(text)) text = `'${text}`
    return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const rows: (string | number)[][] = [
    ['Дата', 'Время', 'Миссия', 'Состояние миссии', 'Задание', 'Ступень чтения', 'Что было', 'Результат', 'Подсказка', 'Ошибка', 'Шаг помощи', 'Выбрал неверно', 'Секунд'],
  ]
  for (const mission of missionRows(entries).reverse()) {
    for (const e of mission.answers) {
      rows.push([
        new Date(e.at).toLocaleDateString('ru-RU'),
        new Date(e.at).toLocaleTimeString('ru-RU'),
        mission.id,
        missionStateText[mission.state],
        typeNames[e.type],
        e.step,
        e.item,
        resultText(e),
        e.hint ? 'да' : 'нет',
        e.mistake ? 'да' : 'нет',
        e.help,
        e.wrong.join(', '),
        e.seconds,
      ])
    }
  }
  return rows.map((row) => row.map(cell).join(';')).join('\r\n')
}
