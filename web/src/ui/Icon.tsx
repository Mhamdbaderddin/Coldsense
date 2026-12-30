const PATHS = {
  home: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
  alert: 'M12 4 2.5 20h19L12 4ZM12 10v5M12 17.6v.1',
  map: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  truck: 'M2 6h12v11H2zM14 10h4.500L22 13.500V17h-8M6.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  chart: 'M4 4v16h16M7 15l4-5 3 3 5-7',
  report: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7',
  place: 'M3 20V9l9-5 9 5v11M7 20v-8h10v8M7 16h10',
  food: 'M3 8h18v11H3zM3 8l2-3h14l2 3M9 12h6',
  team: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c0-3.500 2.900-6 6.500-6s6.500 2.500 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.100.800 3.500 2.800 3.500 5.500',
  sensor: 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0ZM12 9v8',
  ask: 'M4 5h16v11H11l-4 4v-4H4zM8.500 10.500h.1M12 10.500h.1M15.500 10.500h.1',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
