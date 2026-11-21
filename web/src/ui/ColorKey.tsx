const ITEMS = [
  { tone: 'ok', label: 'OK', hint: 'Inside the saved range' },
  { tone: 'minor', label: 'Minor', hint: 'A little outside the saved range' },
  { tone: 'critical', label: 'Critical', hint: 'Past the safe limit' },
  { tone: 'waiting', label: 'Waiting', hint: 'No reading yet' },
] as const

export function ColorKey({ includeWaiting = false }: { includeWaiting?: boolean }) {
  const items = includeWaiting ? ITEMS : ITEMS.filter((item) => item.tone !== 'waiting')
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.tone}>
          <span className={`swatch swatch-${item.tone}`} />
          <strong className={`tone-${item.tone}`}>{item.label}</strong>
          <span>{item.hint}</span>
        </li>
      ))}
    </ul>
  )
}
