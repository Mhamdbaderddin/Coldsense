import type { FormEvent, ReactNode } from 'react'

const CRATES = [
  [40, 96, 92, 'a'], [140, 96, 92, 'b'], [250, 110, 60, 'c'], [322, 96, 92, 'a'],
  [40, 246, 60, 'c'], [112, 232, 92, 'a'], [214, 232, 92, 'd'], [322, 232, 92, 'b'],
  [40, 382, 92, 'b'], [142, 396, 60, 'a'], [214, 382, 92, 'a'], [322, 382, 92, 'c'],
] as const

/** Every signed-out page: the form beside a cold room, seen through its strip curtain. */
export function AuthLayout({
  title,
  intro,
  onSubmit,
  children,
}: {
  title: string
  intro: string
  onSubmit: (event: FormEvent) => void
  children: ReactNode
}) {
  return (
    <main className="auth">
      <div className="cold-room" aria-hidden="true">
        <svg viewBox="0 0 454 560" preserveAspectRatio="xMidYMid slice">
          {CRATES.map(([x, y, width, kind]) => {
            const height = width === 60 ? 46 : 60
            return (
              <g key={`${x}-${y}`} className={`crate crate-${kind}`}>
                <rect x={x} y={y} width={width} height={height} rx="3" />
                <path d={`M${x + 10} ${y + 16}h${width - 20}M${x + 10} ${y + 28}h${width - 20}`} />
              </g>
            )
          })}
          <path className="shelf" d="M24 160h406M24 296h406M24 446h406M24 70v440M430 70v440" />
        </svg>
        <div className="curtain">
          {Array.from({ length: 9 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        <p className="cold-line">Know before it spoils.</p>
      </div>
      <div className="auth-side">
        <form className="auth-form form" onSubmit={onSubmit} noValidate>
          <p className="wordmark">ColdSense</p>
          <h1>{title}</h1>
          <p className="intro">{intro}</p>
          {children}
        </form>
      </div>
    </main>
  )
}
