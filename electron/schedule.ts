/** Rules of one countdown between two breaks. Pure functions, no Electron. */
import type { Settings } from '../src/shared'

export const WARNING_SECONDS = 60
/** Updates are looked for this long before a break. */
export const UPDATE_SECONDS = 5 * 60

export interface Cycle {
  /** Extra time earned by starting the previous mission early. */
  bonus: number
  /** Extra time taken with "wait"; allowed once per cycle. */
  postponed: number
  /** The child chose to do the mission right away. */
  early: boolean
  /** The update has already been looked for in this cycle. */
  updateChecked?: boolean
}

export const newCycle = (bonus = 0): Cycle => ({ bonus, postponed: 0, early: false })

export const secondsLeft = (elapsed: number, cycle: Cycle, settings: Settings) =>
  Math.max(0, settings.intervalMinutes * 60 + cycle.bonus + cycle.postponed - elapsed)

export const canPostpone = (cycle: Cycle, settings: Settings) => cycle.postponed === 0 && settings.postponeMinutes > 0

export const postpone = (cycle: Cycle, settings: Settings): Cycle =>
  canPostpone(cycle, settings) ? { ...cycle, postponed: settings.postponeMinutes * 60 } : cycle

/** The bonus is given only if the mission was really completed. */
export const nextCycle = (cycle: Cycle, completed: boolean, settings: Settings): Cycle =>
  newCycle(cycle.early && completed ? settings.bonusMinutes * 60 : 0)
