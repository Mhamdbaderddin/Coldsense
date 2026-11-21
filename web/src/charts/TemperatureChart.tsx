type Point = {
  label: string
  value: number
  tone?: 'ok' | 'minor' | 'critical'
}

type TemperatureChartProps = {
  points: Point[]
  low?: number
  high?: number
  safeLow?: number
  safeHigh?: number
  label: string
}

const WIDTH = 640
const HEIGHT = 240
const PAD = { left: 40, right: 16, top: 16, bottom: 28 }

const TONE_COLOR = {
  ok: '#166534',
  minor: '#b45309',
  critical: '#991b1b',
} as const

export function TemperatureChart({ points, low, high, safeLow, safeHigh, label }: TemperatureChartProps) {
  const extras = [low, high, safeLow, safeHigh].filter((value): value is number => typeof value === 'number')
  const values = points.map((point) => point.value)
  const min = Math.min(...values, ...extras) - 1
  const max = Math.max(...values, ...extras) + 1
  const span = max - min || 1
  const innerWidth = WIDTH - PAD.left - PAD.right
  const innerHeight = HEIGHT - PAD.top - PAD.bottom

  function xAt(index: number) {
    if (points.length === 1) {
      return PAD.left + innerWidth / 2
    }
    return PAD.left + (index / (points.length - 1)) * innerWidth
  }

  function yAt(value: number) {
    return PAD.top + (1 - (value - min) / span) * innerHeight
  }

  const line = points.map((point, index) => `${xAt(index)},${yAt(point.value)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
      <line
        x1={PAD.left}
        y1={PAD.top}
        x2={PAD.left}
        y2={HEIGHT - PAD.bottom}
        stroke="#cbd5e1"
      />
      <line
        x1={PAD.left}
        y1={HEIGHT - PAD.bottom}
        x2={WIDTH - PAD.right}
        y2={HEIGHT - PAD.bottom}
        stroke="#cbd5e1"
      />
      <text x={4} y={yAt(max) + 4} fontSize="12" fill="#64748b">
        {Math.round(max)}
      </text>
      <text x={4} y={yAt(min) + 4} fontSize="12" fill="#64748b">
        {Math.round(min)}
      </text>
      {typeof safeLow === 'number' && typeof low === 'number' ? (
        <rect
          x={PAD.left}
          y={Math.min(yAt(safeLow), yAt(low))}
          width={innerWidth}
          height={Math.abs(yAt(safeLow) - yAt(low))}
          fill="#fdba74"
          opacity="0.45"
        />
      ) : null}
      {typeof low === 'number' && typeof high === 'number' ? (
        <rect
          x={PAD.left}
          y={Math.min(yAt(low), yAt(high))}
          width={innerWidth}
          height={Math.abs(yAt(high) - yAt(low))}
          fill="#86efac"
          opacity="0.55"
        />
      ) : null}
      {typeof high === 'number' && typeof safeHigh === 'number' ? (
        <rect
          x={PAD.left}
          y={Math.min(yAt(high), yAt(safeHigh))}
          width={innerWidth}
          height={Math.abs(yAt(high) - yAt(safeHigh))}
          fill="#fdba74"
          opacity="0.45"
        />
      ) : null}
      {typeof low === 'number' ? (
        <line
          x1={PAD.left}
          y1={yAt(low)}
          x2={WIDTH - PAD.right}
          y2={yAt(low)}
          stroke="#b45309"
          strokeDasharray="5 4"
        />
      ) : null}
      {typeof high === 'number' ? (
        <line
          x1={PAD.left}
          y1={yAt(high)}
          x2={WIDTH - PAD.right}
          y2={yAt(high)}
          stroke="#b45309"
          strokeDasharray="5 4"
        />
      ) : null}
      <polyline fill="none" stroke="#0e7490" strokeWidth="2" points={line} />
      {points.map((point, index) => (
        <circle
          key={`${point.label}-${index}`}
          cx={xAt(index)}
          cy={yAt(point.value)}
          r="4"
          fill={point.tone ? TONE_COLOR[point.tone] : '#0e7490'}
        />
      ))}
    </svg>
  )
}
