import { useEffect, useRef } from 'react'

// How each strip hangs when nothing touches it, in degrees. Two are left slightly open.
const REST = [0, 0, 0, 5, -7, 0, 0, 0, 0]
const STIFFNESS = 38
const DAMPING = 4.2
const LET_GO = 2.2
const MAX_ANGLE = 20
const DEGREES = 180 / Math.PI

/** A cold room's strip curtain. The cursor pulls the strips it passes, then they swing back. */
export function Curtain() {
  const curtain = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = curtain.current
    const room = box?.parentElement
    if (!box || !room || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const strips = [...box.children].map((element, index) => ({
      element: element as HTMLElement,
      rest: REST[index],
      angle: 0,
      speed: 0,
      pull: 0, // degrees the cursor is holding this strip away from its rest
    }))
    let frame = 0
    let before = 0
    let lastX: number | null = null

    function draw(now: number) {
      const seconds = Math.min(0.032, (now - before) / 1000)
      before = now
      let moving = false
      for (const strip of strips) {
        strip.pull *= Math.exp(-LET_GO * seconds)
        const off = strip.angle - strip.rest - strip.pull
        strip.speed += (-STIFFNESS * off - DAMPING * strip.speed) * seconds
        strip.angle += strip.speed * seconds
        strip.element.style.transform = `rotate(${strip.angle.toFixed(2)}deg)`
        moving ||= Math.abs(off) > 0.02 || Math.abs(strip.speed) > 0.05 || Math.abs(strip.pull) > 0.02
      }
      frame = moving ? requestAnimationFrame(draw) : 0
    }

    function wake() {
      if (!frame) {
        before = performance.now()
        frame = requestAnimationFrame(draw)
      }
    }

    function follow(event: PointerEvent) {
      const area = room!.getBoundingClientRect()
      const x = event.clientX - area.left
      const y = Math.max(event.clientY - area.top, area.height * 0.3)
      const moved = lastX === null ? 0 : x - lastX
      lastX = x
      if (!moved) {
        return
      }
      for (const strip of strips) {
        const width = strip.element.offsetWidth
        // Where the strip is at the cursor's height. Clockwise swings its lower end to the left.
        const centre = strip.element.offsetLeft + width / 2 - Math.tan(strip.angle / DEGREES) * y
        const touch = Math.max(0, 1 - Math.abs(centre - x) / (width * 1.1))
        const pull = strip.pull - Math.atan((moved * touch) / y) * DEGREES
        strip.pull = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, pull))
      }
      wake()
    }

    function leave() {
      lastX = null
    }

    room.addEventListener('pointermove', follow)
    room.addEventListener('pointerleave', leave)
    wake()
    return () => {
      cancelAnimationFrame(frame)
      room.removeEventListener('pointermove', follow)
      room.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div className="curtain" ref={curtain}>
      {REST.map((angle, index) => (
        <i key={index} style={{ transform: `rotate(${angle}deg)` }} />
      ))}
    </div>
  )
}
