import { execFile } from 'node:child_process'
import { resourcePath } from './paths'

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

export const pauseMedia = () => run(['-Action', 'pause'])

export async function resumeMedia(ids: string[]): Promise<void> {
  if (ids.length) await run(['-Action', 'resume', '-Ids', ids.join('|')])
}
