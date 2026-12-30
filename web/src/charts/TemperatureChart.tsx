import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { TONE_LABEL, when } from '../ui/labels'
import { niceScale } from './scale'

export type ChartPoint = {
  at: number
  value: number
  tone?: 'ok' | 'minor' | 'critical'
}

const HEIGHT = 240
const PAD = { left: 44, right: 16, top: 14, bottom: 30 }

export function TemperatureChart({
  title,
  unit,
  points,
  low,
  high,
  safeLow,
  safeHigh,
}: {
  title: string
  unit: string
  points: ChartPoint[]
  low?: number
  high?: number
  safeLow?: number
  safeHigh?: number
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    if (!frame.current) {
      return
    }
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)))
    watch.observe(frame.current)
    return () => watch.disconnect()
  }, [])

  const extras = [low, high, safeLow, safeHigh].filter((value): value is number => typeof value === 'number')
  const scale = niceScale([...points.map((point) => point.value), ...extras], 4)
  const first = points[0]?.at ?? 0
  const last = points.at(-1)?.at ?? 0
  const innerWidth = width - PAD.left - PAD.right
  const innerHeight = HEIGHT - PAD.top - PAD.bottom
  const xAt = (at: number) =>
    PAD.left + (last === first ? 0.5 : (at - first) / (last - first)) * innerWidth
  const yAt = (value: number) =>
    PAD.top + (1 - (value - scale.min) / (scale.max - scale.min)) * innerHeight
  const shown = active === null ? null : points[active]
  const latest = points.at(-1)

  function nearest(event: PointerEvent<SVGSVGElement>) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    let best = 0
    points.forEach((point, index) => {
      if (Math.abs(xAt(point.at) - x) < Math.abs(xAt(points[best].at) - x)) {
        best = index
      }
    })
    setActive(best)
  }

  function step(event: KeyboardEvent) {
    const move = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (!move) {
      return
    }
    event.preventDefault()
    setActive((current) =>
      Math.min(points.length - 1, Math.max(0, (current ?? points.length) + move)),
    )
  }

  function area(from: number | undefined, to: number | undefined, name: string) {
    if (from === undefined || to === undefined) {
      return null
    }
    return (
      <rect className={name} x={PAD.left} y={yAt(to)} width={innerWidth} height={Math.max(0, yAt(from) - yAt(to))} />
    )
  }

  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        {latest ? (
          <span>
            Latest {latest.value}
            {unit}
          </span>
        ) : null}
      </figcaption>
      <div className="chart-frame" ref={frame}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={`${title}, ${points.length} readings. Use the left and right arrow keys to read each one.`}
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={step}
        >
          {area(safeLow, safeHigh, 'chart-safe')}
          {area(low, high, 'chart-saved')}
          {scale.ticks.map((tick) => (
            <g key={tick}>
              <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={yAt(tick)} y2={yAt(tick)} />
              <text x={PAD.left - 8} y={yAt(tick) + 4} textAnchor="end">
                {tick}
              </text>
            </g>
          ))}
          {first !== last ? (
            <>
              <text x={PAD.left} y={HEIGHT - 8}>
                {when(first)}
              </text>
              <text x={width - PAD.right} y={HEIGHT - 8} textAnchor="end">
                {when(last)}
              </text>
            </>
          ) : (
            <text x={PAD.left + innerWidth / 2} y={HEIGHT - 8} textAnchor="middle">
              {when(first)}
            </text>
          )}
          {shown ? (
            <line className="chart-cross" x1={xAt(shown.at)} x2={xAt(shown.at)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
          ) : null}
          <polyline className="chart-line" points={points.map((point) => `${xAt(point.at)},${yAt(point.value)}`).join(' ')} />
          {points.map((point, index) =>
            points.length <= 60 || index === active || (point.tone && point.tone !== 'ok') ? (
              <circle
                key={`${point.at}-${index}`}
                className={`chart-dot tone-${point.tone ?? 'plain'}`}
                cx={xAt(point.at)}
                cy={yAt(point.value)}
                r={index === active ? 6.5 : 4.5}
              />
            ) : null,
          )}
        </svg>
        {shown ? (
          <div
            className="chart-tip"
            role="status"
            style={{ left: Math.min(Math.max(xAt(shown.at), 84), width - 84), top: yAt(shown.value) > 100 ? 8 : 120 }}
          >
            <strong>
              {shown.value}
              {unit}
            </strong>
            <span>{shown.tone ? TONE_LABEL[shown.tone] : ''}</span>
            <span>{when(shown.at)}</span>
          </div>
        ) : null}
      </div>
      {low !== undefined ? (
        <p className="rail-key">
          <span>
            <i className="rail-saved" /> Saved range {low} to {high}
            {unit}
          </span>
          <span>
            <i className="rail-safe" /> Safe limit {safeLow} to {safeHigh}
            {unit}
          </span>
        </p>
      ) : null}
    </figure>
  )
}
