import { app } from 'electron'
import { appendFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { ChildId, JournalEntry } from '../src/shared'

/**
 * Answers of the child, one JSON per line. The file stays on this computer and is never sent.
 * Lines are only added, so a crash can spoil the last one at most.
 */
// Дима's journal keeps the name it had before there were two children.
const file = (child: ChildId) => join(app.getPath('userData'), child === 'dima' ? 'journal.jsonl' : `journal-${child}.jsonl`)

export function readJournal(child: ChildId): JournalEntry[] {
  let text: string
  try {
    text = readFileSync(file(child), 'utf8')
  } catch {
    return []
  }
  const entries: JournalEntry[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      entries.push(JSON.parse(line) as JournalEntry)
    } catch {
      // A line cut short by a power failure.
    }
  }
  return entries
}

export function appendJournal(child: ChildId, entries: JournalEntry[]): void {
  if (!entries.length) return
  try {
    // The leading line break separates the new lines from a possibly broken last one.
    appendFileSync(file(child), '\n' + entries.map((e) => JSON.stringify(e)).join('\n'), 'utf8')
  } catch (error) {
    // Statistics must never get in the way of the mission.
    console.error('journal:', (error as Error).message)
  }
}

export function clearJournal(child: ChildId): boolean {
  try {
    rmSync(file(child), { force: true })
    return true
  } catch (error) {
    console.error('journal:', (error as Error).message)
    return false
  }
}
