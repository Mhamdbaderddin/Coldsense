import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { savePracticeData } from './save-practice.mjs'

const saved = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../practice-data')

const args = [
  'emulators:start',
  '--project',
  'demo-coldsense',
  '--config',
  '../firebase.json',
]

if (existsSync(path.join(saved, 'firebase-export-metadata.json'))) {
  args.push('--import', saved)
}

const child = spawn('firebase', args, { stdio: 'inherit', shell: true })
let stopping = false
let saving = false

async function saveNow() {
  if (saving || stopping) {
    return
  }
  saving = true
  try {
    await savePracticeData()
  } catch {
    // Keep the last good copy if this save fails.
  } finally {
    saving = false
  }
}

const saveTimer = setInterval(() => {
  void saveNow()
}, 3 * 60 * 1000)

async function stopAndSave() {
  if (stopping) {
    return
  }
  stopping = true
  clearInterval(saveTimer)
  const started = Date.now()
  while (saving && Date.now() - started < 20000) {
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  await savePracticeData().catch(() => false)
  child.kill()
}

process.on('SIGINT', () => {
  void stopAndSave()
})
process.on('SIGTERM', () => {
  void stopAndSave()
})

child.on('exit', (code) => {
  process.exit(code ?? 1)
})
