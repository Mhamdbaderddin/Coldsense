import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const saved = path.resolve(web, '../practice-data')
const staging = path.resolve(web, '../practice-data-next')

function newestExport() {
  const dirs = exportDirs().sort()
  return dirs.length === 0 ? null : dirs[dirs.length - 1]
}

function exportDirs() {
  return readdirSync(web, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('firebase-export-'))
    .map((entry) => path.join(web, entry.name))
}

function keepExport(dir) {
  if (!existsSync(path.join(dir, 'firebase-export-metadata.json'))) {
    return false
  }
  rmSync(saved, { recursive: true, force: true })
  cpSync(dir, saved, { recursive: true })
  for (const extra of exportDirs()) {
    rmSync(extra, { recursive: true, force: true })
  }
  return existsSync(path.join(saved, 'firebase-export-metadata.json'))
}

export async function savePracticeData() {
  rmSync(staging, { recursive: true, force: true })
  const response = await fetch('http://127.0.0.1:4400/_admin/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: staging, initiatedBy: 'coldsense' }),
  }).catch(() => null)
  const staged = existsSync(path.join(staging, 'firebase-export-metadata.json'))
  if (response?.ok && staged) {
    rmSync(saved, { recursive: true, force: true })
    cpSync(staging, saved, { recursive: true })
    rmSync(staging, { recursive: true, force: true })
    return existsSync(path.join(saved, 'firebase-export-metadata.json'))
  }
  const leftover = newestExport()
  if (!leftover) {
    return false
  }
  return keepExport(leftover)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ok = await savePracticeData()
  if (!ok) {
    console.error('Could not save the practice data.')
    process.exit(1)
  }
  console.log('Saved practice data.')
}
