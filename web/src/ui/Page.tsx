import type { ReactNode } from 'react'
import { TONE_LABEL, type Tone } from './labels'
import type { TimeWindow } from '../readings/window'

export function Page({
  title,
  intro,
  actions,
  children,
}: {
  title: ReactNode
  intro?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {intro ? <p className="intro">{intro}</p> : null}
        </div>
        {actions ? <div className="page-actions no-print">{actions}</div> : null}
      </header>
      {children}
    </main>
  )
}

export function Badge({ tone, children }: { tone: Tone; children?: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children ?? TONE_LABEL[tone]}</span>
}

const HINTS: [Tone, string][] = [
  ['ok', 'inside the saved range'],
  ['minor', 'outside the saved range'],
  ['critical', 'past the safe limit'],
  ['waiting', 'no reading yet'],
]

export function ToneKey({ waiting = false }: { waiting?: boolean }) {
  return (
    <ul className="tone-key">
      {HINTS.filter(([tone]) => waiting || tone !== 'waiting').map(([tone, hint]) => (
        <li key={tone}>
          <Badge tone={tone} /> {hint}
        </li>
      ))}
    </ul>
  )
}

export function TimeFilter({
  value,
  from,
  to,
  onChange,
  onFrom,
  onTo,
}: {
  value: TimeWindow
  from: string
  to: string
  onChange: (next: TimeWindow) => void
  onFrom: (next: string) => void
  onTo: (next: string) => void
}) {
  return (
    <>
      <label>
        Time
        <select value={value} onChange={(event) => onChange(event.target.value as TimeWindow)}>
          <option value="all">All</option>
          <option value="day">Last 24 hours</option>
          <option value="week">Last 7 days</option>
          <option value="custom">Choose dates</option>
        </select>
      </label>
      {value === 'custom' ? (
        <>
          <label>
            From
            <input type="date" value={from} onChange={(event) => onFrom(event.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} onChange={(event) => onTo(event.target.value)} />
          </label>
        </>
      ) : null}
    </>
  )
}

export function showForm(id: string) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' })
}
