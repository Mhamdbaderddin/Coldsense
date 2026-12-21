import type { ReactNode } from 'react'
import { publicUrl } from '../lib/publicUrl'

const PICTURES = {
  pin: publicUrl('emoji/pin.png'),
  box: publicUrl('emoji/box.png'),
  people: publicUrl('emoji/people.png'),
  sensor: publicUrl('emoji/sensor.png'),
  chart: publicUrl('emoji/chart.png'),
  map: publicUrl('emoji/map.png'),
  truck: publicUrl('emoji/truck.png'),
  report: publicUrl('emoji/report.png'),
  alert: publicUrl('emoji/alert.png'),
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
