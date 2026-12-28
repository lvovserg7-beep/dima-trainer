// Downloads Fluent Emoji (MIT, https://github.com/microsoft/fluentui-emoji) as local SVG
// and writes src/data/words.json. Needed only when the dictionary changes.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { extraImages, words } from './words-source.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main'
const images = join(root, 'public', 'images')

async function download(url) {
  const response = await fetch(url)
  return response.ok ? response.text() : null
}

/** Existing pictures are kept; delete a file to download it again. */
async function fetchEmoji(name, id) {
  if (existsSync(join(images, `${id}.svg`))) return true
  const file = name.toLowerCase().replaceAll(' ', '_')
  const folder = `${base}/assets/${encodeURIComponent(name)}`
  const svg =
    (await download(`${folder}/Flat/${file}_flat.svg`)) ??
    // Emoji with skin tones keep the default variant in a subfolder.
    (await download(`${folder}/Default/Flat/${file}_flat_default.svg`))
  if (!svg) return false
  await writeFile(join(images, `${id}.svg`), svg)
  return true
}

await mkdir(images, { recursive: true })
await mkdir(join(root, 'src', 'data'), { recursive: true })

const failed = []
const result = []
for (const [id, syllables, level, theme, emoji, group] of words) {
  if (!(await fetchEmoji(emoji, id))) {
    failed.push(`${id}: ${emoji}`)
    continue
  }
  const parts = syllables.split('-')
  result.push({ id, word: parts.join(''), syllables: parts, level, theme, image: `images/${id}.svg`, ...(group && { group }) })
}
for (const [id, emoji] of Object.entries(extraImages)) {
  if (!(await fetchEmoji(emoji, id))) failed.push(`${id}: ${emoji}`)
}

const license = await download(`${base}/LICENSE`)
if (license) await writeFile(join(images, 'LICENSE-fluentui-emoji.txt'), license)

await writeFile(join(root, 'src', 'data', 'words.json'), JSON.stringify(result, null, 2) + '\n')
console.log(`Слов: ${result.length}. Не скачано: ${failed.length ? failed.join(', ') : 'нет'}`)
