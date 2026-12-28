import { execFile } from 'node:child_process'
import { resourcePath } from './paths'

/** How often a running mission checks that nothing has started playing behind it. */
const GUARD_INTERVAL_MS = 5000

function run(args: string[]): Promise<string[]> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', resourcePath('media.ps1'), ...args],
      { windowsHide: true, timeout: 10000 },
      (error, stdout) => {
        if (error) {
          console.error('media.ps1:', error.message)
          return resolve([])
        }
        try {
          resolve(JSON.parse(stdout.trim()) as string[])
        } catch {
          resolve([])
        }
      },
    )
  })
}

/** Returns the keys of the paused sessions, for resumeMedia(). */
export const pauseMedia = () => run(['-Action', 'pause'])

export async function resumeMedia(keys: string[]): Promise<void> {
  if (keys.length) await run(['-Action', 'resume', '-Keys', keys.join('|')])
}

/**
 * Keeps pausing during the mission. Windows does not see a video while it is silent,
 * so a single attempt at the start can miss it.
 * The returned function stops the guard and waits for the attempt in progress.
 */
export function guardMedia(onPaused: (keys: string[]) => void): () => Promise<void> {
  let running: Promise<void> | null = null
  const timer = setInterval(() => {
    if (running) return
    running = pauseMedia()
      .then((keys) => {
        if (keys.length) onPaused(keys)
      })
      .finally(() => (running = null))
  }, GUARD_INTERVAL_MS)

  return async () => {
    clearInterval(timer)
    await running
  }
}
