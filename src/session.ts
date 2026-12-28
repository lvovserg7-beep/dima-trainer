import {
  buildTask,
  findTask,
  games,
  mathTask,
  oddTask,
  orderTask,
  shuffle,
  statements,
  stories,
  storyTask,
  wordByText,
  wordLevel,
  words,
  wordTask,
  type Task,
} from './content'
import {
  dayKey,
  isAnswer,
  isScored,
  isSolo,
  itemStats,
  nextStep,
  openSyllables,
  placementStep,
  readingTypes,
  type ItemStats,
} from './learning'
import type { AnswerEntry, GameId, JournalEntry, Settings, TaskType, ThemeId } from './shared'

/** A new game opens after this many missions. */
export const MISSIONS_PER_GAME = 3
const MISSIONS_PER_EXTRA_TASK = 10

/** What a task view reports; the session adds the rest. */
export type Answer = Pick<AnswerEntry, 'item' | 'hint' | 'mistake' | 'help' | 'wrong'>
export type Star = 'gold' | 'silver'

type Slot = 'reading' | GameId | 'math'
type RetryType = 'find' | 'bridge' | 'word'

interface Options {
  theme: ThemeId
  settings: Settings
  step: number
  entries: JournalEntry[]
  /** Missions finished since the games appeared. */
  missions: number
  seenGames: GameId[]
  trial?: boolean
  /** Trial of a single game. */
  only?: GameId
}

export const autoLength = (missions: number) => Math.min(8, 5 + Math.floor(missions / MISSIONS_PER_EXTRA_TASK))

/** Games the parent has not switched off, opened one by one. */
export function openGames(missions: number, disabled: GameId[]): GameId[] {
  const allowed = games.map((g) => g.id).filter((id) => !disabled.includes(id))
  return allowed.slice(0, Math.floor(missions / MISSIONS_PER_GAME))
}

/** Spreads the other tasks evenly between the reading ones, reading goes first. */
function interleave(reading: Slot[], other: Slot[]): Slot[] {
  const result: Slot[] = []
  let r = 0
  let o = 0
  while (r < reading.length || o < other.length) {
    const readingLeft = (reading.length - r) / reading.length
    const otherLeft = other.length ? (other.length - o) / other.length : 0
    result.push(readingLeft >= otherLeft ? reading[r++] : other[o++])
  }
  return result
}

/** One mission: chooses tasks one by one, so that it can follow the child's answers. */
export class Session {
  readonly id = Date.now().toString(36)
  readonly plan: Slot[]
  readonly stars: Star[] = []
  /** Syllables and words read without help, for the summary. */
  readonly readAlone: string[] = []
  step: number
  entries: JournalEntry[]

  private readonly placement: boolean
  private readonly used = new Set<string>()
  private retries: { type: RetryType; item: string; due: number }[] = []
  private readingCount = 0
  /** Step at which the current task was given. */
  private taskStep = 0

  constructor(private readonly options: Options) {
    this.step = options.step
    this.entries = [...options.entries]
    this.placement =
      !options.trial &&
      options.settings.autoLevel &&
      !options.entries.some((e) => isAnswer(e) && isScored(e) && readingTypes.includes(e.type))
    this.plan = this.makePlan()
  }

  private makePlan(): Slot[] {
    const { settings, missions, seenGames, only } = this.options
    if (only) return [only, only, only]
    if (this.placement) return ['reading', 'reading', 'reading', 'reading', 'math']

    const length = settings.missionLength || autoLength(missions)
    const playable = openGames(missions, settings.disabledGames).filter(
      (id) => games.find((g) => g.id === id)!.needsStep <= this.step,
    )
    // Not more than one unfamiliar game per mission.
    const fresh = playable.find((id) => !seenGames.includes(id))
    const available = playable.filter((id) => seenGames.includes(id) || id === fresh)
    const pick = (ids: GameId[]) => {
      const list = shuffle(ids.filter((id) => available.includes(id)))
      return fresh && list.includes(fresh) ? [fresh, ...list.filter((id) => id !== fresh)] : list
    }

    const other: Slot[] = Array.from({ length: length >= 8 ? 2 : 1 }, () => 'math')
    if (available.includes('story') && (fresh === 'story' || Math.random() < 0.5)) other[0] = 'story'
    const minReading = Math.max(3, Math.ceil(length / 2))
    other.push(...pick(['truth', 'odd', 'order']).slice(0, length - minReading - other.length))

    const reading: Slot[] = Array.from({ length: length - other.length }, () => 'reading')
    const readingGames = pick(['build', 'pairs']).slice(0, reading.length > 3 ? 2 : 1)
    // The first task stays a familiar one.
    readingGames.forEach((id, i) => (reading[1 + i] = id))
    return interleave(reading, shuffle(other))
  }

  /** The game whose first example has to be shown before the task. */
  needsDemo(task: Task): GameId | null {
    const game = games.find((g) => g.id === task.kind)
    if (!game) return null
    if (this.options.only) return this.stars.length === 0 ? game.id : null
    return this.options.seenGames.includes(game.id) ? null : game.id
  }

  taskAt(index: number): Task {
    this.taskStep = this.step
    const slot = this.plan[index]
    const { theme, settings } = this.options
    const stats = itemStats(this.entries)
    // A trial of one game must work on any step.
    const step = this.options.only ? Math.max(this.step, 2) : this.step

    if (slot === 'math') return mathTask(settings.mathLevel)
    if (slot === 'story') {
      const own = stories.filter((s) => s.theme === theme)
      return storyTask(this.leastRecent(own, 'story', (s) => s.text))
    }
    if (slot === 'truth') {
      return { kind: 'truth', statement: this.leastRecent(statements, 'truth', (s) => s.text) }
    }
    if (slot === 'odd') return oddTask()
    if (slot === 'order') {
      const solved = this.entries.filter((e) => isAnswer(e) && e.type === 'order' && isSolo(e)).length
      return orderTask(theme, solved >= 3 ? 4 : 3)
    }
    // The step may have gone down since the plan was made.
    if (slot === 'build' && step >= 1) {
      const pool = words.filter((w) => w.level === wordLevel(step) && w.syllables.length > 1)
      return buildTask(this.pickWord(pool, stats), step)
    }
    if (slot === 'pairs' && step >= 2) {
      const pool = words.filter((w) => w.level === wordLevel(step))
      const chosen = [0, 1, 2].map(() => this.pickWord(pool, stats))
      return { kind: 'pairs', words: chosen, pictures: shuffle(chosen) }
    }
    return this.readingTask(index, step, stats)
  }

  private readingTask(index: number, step: number, stats: Map<string, ItemStats>): Task {
    const syllables = openSyllables(stats)

    if (this.placement) {
      const [type, level] = ([['find', 0], ['find', 1], ['bridge', 1], ['word', 2]] as const)[index]
      this.taskStep = level
      if (type === 'find') return findTask(this.pickItem(syllables, stats), syllables, level ? 3 : 2)
      return wordTask(type, this.pickWord(words.filter((w) => w.level === 1), stats), level)
    }

    const retry = this.retries.find((r) => r.due <= index)
    if (retry) {
      this.retries = this.retries.filter((r) => r !== retry)
      if (retry.type === 'find') return findTask(retry.item, syllables, step === 0 ? 2 : 3)
      return wordTask(retry.type, wordByText.get(retry.item)!, step)
    }

    const pattern: TaskType[] = step === 0 ? ['find', 'find', 'name'] : step === 1 ? ['find', 'bridge', 'name', 'bridge'] : ['word']
    const type = pattern[this.readingCount++ % pattern.length]
    if (type === 'name') return { kind: 'name', target: this.pickItem(syllables, stats) }
    if (type === 'find') return findTask(this.pickItem(syllables, stats), syllables, step === 0 ? 2 : 3)
    // A word that needed help on an easier step still comes back.
    const level = wordLevel(step)
    const pool = words.filter((w) => w.level === level || (w.level < level && stats.get(w.word)?.lastSolo === false))
    return wordTask(type === 'bridge' ? 'bridge' : 'word', this.pickWord(pool, stats), step)
  }

  private pickWord(pool: typeof words, stats: Map<string, ItemStats>) {
    const themed = pool.filter((w) => w.theme === this.options.theme).map((w) => w.word)
    return wordByText.get(this.pickItem(pool.map((w) => w.word), stats, themed))!
  }

  /** Hard ones and unfinished ones from other days come back, the rest is new. */
  private pickItem(pool: string[], stats: Map<string, ItemStats>, themed: string[] = []): string {
    const unused = pool.filter((item) => !this.used.has(item))
    const candidates = shuffle(unused.length ? unused : pool)
    const today = dayKey(new Date())
    const due = candidates.filter((item) => stats.get(item)?.lastSolo === false)
    const review = candidates.filter((item) => {
      const s = stats.get(item)
      return s && s.lastSolo && s.status !== 'mastered' && s.lastDay !== today
    })
    const fresh = candidates.filter((item) => !stats.has(item))

    const dice = Math.random()
    const order = dice < 0.4 ? [due, review, fresh] : dice < 0.7 ? [review, due, fresh] : [fresh, due, review]
    const group = order.find((list) => list.length) ?? candidates
    const own = group.filter((item) => themed.includes(item))
    const item = own.length && Math.random() < 0.6 ? own[0] : group[0]
    this.used.add(item)
    return item
  }

  /** One of those that have not been shown for the longest time. */
  private leastRecent<T>(list: T[], type: TaskType, label: (item: T) => string): T {
    const lastSeen = new Map<string, number>()
    this.entries.forEach((e, i) => isAnswer(e) && e.type === type && lastSeen.set(e.item, i))
    const sorted = shuffle(list).sort((a, b) => (lastSeen.get(label(a)) ?? -1) - (lastSeen.get(label(b)) ?? -1))
    const unused = sorted.filter((item) => !this.used.has(label(item)))
    const item = unused[0] ?? sorted[0]
    this.used.add(label(item))
    return item
  }

  /** Saves the result of the current task and moves the step if it is time. */
  record(task: Task, answers: Answer[], seconds: number): AnswerEntry[] {
    const index = this.stars.length
    const at = new Date().toISOString()
    const added = answers.map(
      (answer): AnswerEntry => ({
        kind: 'answer',
        at,
        mission: this.id,
        type: task.kind,
        step: this.taskStep,
        ...answer,
        seconds: Math.round(seconds / answers.length),
      }),
    )
    this.entries.push(...added)
    this.stars.push(added.every(isSolo) ? 'gold' : 'silver')

    for (const entry of added) {
      if (!readingTypes.includes(entry.type) || !isScored(entry)) continue
      if (isSolo(entry)) {
        if (!this.readAlone.includes(entry.item)) this.readAlone.push(entry.item)
        continue
      }
      const type: RetryType = entry.type === 'find' || entry.type === 'bridge' ? entry.type : this.step >= 2 ? 'word' : 'bridge'
      this.retries.push({ type, item: entry.item, due: index + 2 })
    }

    if (this.options.settings.autoLevel && !this.options.only) {
      if (!this.placement) this.step = nextStep(this.entries, this.step)
      else if (this.stars.length === this.plan.length) {
        this.step = placementStep(
          this.entries.filter(isAnswer).filter((e) => e.mission === this.id).map((e) => ({ type: e.type, solo: isSolo(e) })),
        )
      }
    }
    return added
  }
}
