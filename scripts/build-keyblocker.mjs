import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const windir = process.env.WINDIR ?? 'C:\\Windows'
const csc = join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')

if (!existsSync(csc)) throw new Error(`Не найден компилятор C#: ${csc}`)
mkdirSync(join(root, 'resources'), { recursive: true })

execFileSync(
  csc,
  [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    '/reference:System.Windows.Forms.dll',
    `/out:${join(root, 'resources', 'keyblocker.exe')}`,
    join(root, 'electron', 'keyblocker.cs'),
  ],
  { stdio: 'inherit' },
)
console.log('keyblocker.exe собран')
