/** Drawing the topology map's cables. */

export type XY = { x: number; y: number }

const CORNER = 10 // px radius where a cable turns into or out of its lane

/** Every cable is drawn like cable management: straight across from a to its lane at x, along the lane, then straight
 * across to b, with rounded corners. The lane can sit between two columns, or outside one (a loop back to the same side). */
export function tray(a: XY, b: XY, x: number) {
  const dy = b.y - a.y
  const r = Math.min(CORNER, Math.abs(dy) / 2, Math.abs(x - a.x), Math.abs(b.x - x))
  if (Math.abs(dy) < 1 || r <= 0) return `M${a.x},${a.y} H${x} V${b.y} H${b.x}`
  const dir = Math.sign(dy)
  const into = Math.sign(x - a.x)
  const out = Math.sign(b.x - x)
  return `M${a.x},${a.y} H${x - into * r} Q${x},${a.y} ${x},${a.y + dir * r} V${b.y - dir * r} Q${x},${b.y} ${x + out * r},${b.y} H${b.x}`
}
