import { sourceLabel, type ReadingOutcome, type ReadingSource } from './readings'

const RESULT_LABEL: Record<ReadingOutcome, string> = {
  ok: 'OK',
  minor: 'Minor',
  critical: 'Critical',
  'no-food': 'No food',
}

export type CsvReading = {
  savedAt: number
  place: string
  temperature: number
  humidity: number
  light: number
  outcome: ReadingOutcome
  source: ReadingSource
  reason: string
}

function cell(value: string | number): string {
  const text = String(value)
  if (/[",\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }
  return text
}

function time(ms: number): string {
  if (!ms) {
    return ''
  }
  return new Date(ms).toISOString()
}

export function readingsCsv(rows: CsvReading[]): string {
  const header = ['time', 'place', 'temperature_c', 'humidity_percent', 'light', 'result', 'why', 'source']
  const lines = rows.map((row) =>
    [
      time(row.savedAt),
      row.place,
      row.temperature,
      row.humidity,
      row.light,
      RESULT_LABEL[row.outcome],
      row.reason,
      sourceLabel(row.source),
    ]
      .map(cell)
      .join(','),
  )
  return [header.join(','), ...lines].join('\n')
}

export function downloadReadingsCsv(filename: string, rows: CsvReading[]) {
  const file = new Blob([readingsCsv(rows)], { type: 'text/csv' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
