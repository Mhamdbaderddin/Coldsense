import type { ReactNode } from 'react'

const PICTURES = {
  pin: '/emoji/pin.png',
  box: '/emoji/box.png',
  people: '/emoji/people.png',
  sensor: '/emoji/sensor.png',
  chart: '/emoji/chart.png',
  map: '/emoji/map.png',
  truck: '/emoji/truck.png',
  report: '/emoji/report.png',
  alert: '/emoji/alert.png',
} as const

export function PageTitle({
  kind,
  children,
}: {
  kind: keyof typeof PICTURES
  children: ReactNode
}) {
  return (
    <h1 className="page-title">
      <NavIcon kind={kind} />
      <span>{children}</span>
    </h1>
  )
}

export function NavIcon({ kind }: { kind: keyof typeof PICTURES }) {
  return (
    <span className="nav-icon">
      <img className="emoji-pop" src={PICTURES[kind]} alt="" />
    </span>
  )
}
