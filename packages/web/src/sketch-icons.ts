/**
 * Hand-drawn "oil pastel" icons for the Sketch theme.
 *
 * Each icon is a list of pen strokes on a 24-unit grid. The renderer turns every stroke into a filled outline with a
 * wobbling centre line, a ragged edge and a few loose crumbs, so the result reads like a pastel mark instead of a
 * vector stroke. A seed derived from the icon name keeps the output stable between builds.
 */

type Point = readonly [x: number, y: number]

/** One pen movement. `closed` joins the last point back to the first and leaves a hole inside the stroke. */
interface Stroke {
  points: readonly Point[]
  closed?: boolean
  /** Scales the default pen width. */
  weight?: number
}

/** A solid blob, such as the dot of an "i". */
interface Blob {
  blob: Point
  radius: number
}

type Mark = Stroke | Blob

const tau = Math.PI * 2

const line = (...points: Point[]): Stroke => ({ points })

function arc(cx: number, cy: number, r: number, from: number, to: number, ry = r): Point[] {
  const steps = Math.max(6, Math.ceil((Math.abs(to - from) * r) / 0.9))
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * ry] as const
  })
}

const circle = (cx: number, cy: number, r: number): Stroke => ({
  points: arc(cx, cy, r, 0, tau).slice(0, -1),
  closed: true,
})

function roundedRect(x: number, y: number, width: number, height: number, r: number): Stroke {
  const right = x + width
  const bottom = y + height
  return {
    points: [
      ...arc(right - r, y + r, r, -Math.PI / 2, 0),
      ...arc(right - r, bottom - r, r, 0, Math.PI / 2),
      ...arc(x + r, bottom - r, r, Math.PI / 2, Math.PI),
      ...arc(x + r, y + r, r, Math.PI, Math.PI * 1.5),
    ],
    closed: true,
  }
}

const dot = (x: number, y: number, radius = 1.35): Blob => ({ blob: [x, y], radius })

const bulb: readonly Mark[] = [
  { points: [...arc(12, 9.6, 5.6, Math.PI * 0.78, Math.PI * 2.22)], weight: 1 },
  line([9.4, 14], [9.6, 16.4], [14.4, 16.4], [14.6, 14]),
  line([10, 19.4], [14, 19.4]),
]

/** Icon drawings. Names match the navigation icon names a page can use, plus the chrome glyphs the theme replaces. */
export const sketchIconDrawings = {
  // Chrome glyphs
  chevron: [line([6, 9.5], [12, 15], [18, 9.5])],
  check: [line([5, 12.5], [9.6, 17], [19, 7])],
  close: [line([6.5, 6.5], [17.5, 17.5]), line([17.5, 6.5], [6.5, 17.5])],
  search: [circle(10.5, 10.5, 6.2), line([15.2, 15.2], [20, 20])],
  arrow: [line([4.5, 12], [19, 12]), line([13.5, 6.5], [19, 12], [13.5, 17.5])],
  external: [
    line([13, 4.5], [19.5, 4.5], [19.5, 11]),
    line([19.5, 4.5], [11, 13]),
    line([16.5, 14.5], [16.5, 19.5], [4.5, 19.5], [4.5, 7.5], [9.5, 7.5]),
  ],
  copy: [
    roundedRect(8.5, 8.5, 11, 11, 2),
    line([15.5, 5.5], [15.5, 4.5], [4.5, 4.5], [4.5, 15.5], [5.5, 15.5]),
  ],
  link: [
    { points: arc(8, 12, 4, Math.PI * 0.35, Math.PI * 1.65) },
    { points: arc(16, 12, 4, Math.PI * 1.35, Math.PI * 2.65) },
    line([9, 12], [15, 12]),
  ],
  // Callouts
  note: [circle(12, 12, 8.4), line([12, 11], [12, 16.5]), dot(12, 7.6, 1.2)],
  tip: bulb,
  important: [
    roundedRect(4, 4.5, 16, 13, 3),
    line([8, 17.5], [7, 21], [12, 17.5]),
    line([12, 8], [12, 11.5]),
    dot(12, 14.2, 1.1),
  ],
  warning: [
    {
      points: [
        [12, 3.8],
        [21, 19.6],
        [3, 19.6],
      ],
      closed: true,
    },
    line([12, 9.5], [12, 13.6]),
    dot(12, 16.6, 1.1),
  ],
  danger: [circle(12, 12, 8.4), line([9, 9], [15, 15]), line([15, 9], [9, 15])],
  // Navigation
  book: [
    line([12, 6.5], [12, 19.5]),
    {
      points: [
        [12, 6.5],
        [8, 5],
        [3.5, 5.5],
        [3.5, 18.5],
        [8, 18],
        [12, 19.5],
      ],
      closed: false,
    },
    {
      points: [
        [12, 6.5],
        [16, 5],
        [20.5, 5.5],
        [20.5, 18.5],
        [16, 18],
        [12, 19.5],
      ],
      closed: false,
    },
  ],
  rocket: [
    {
      points: [
        [12, 2.8],
        [15.6, 7],
        [15.6, 14.5],
        [8.4, 14.5],
        [8.4, 7],
      ],
      closed: true,
    },
    circle(12, 9, 1.6),
    line([8.4, 11.5], [5, 15.5], [8.4, 15.5]),
    line([15.6, 11.5], [19, 15.5], [15.6, 15.5]),
    line([10.5, 17.5], [10, 20.5]),
    line([13.5, 17.5], [14, 20.5]),
  ],
  code: [
    line([8.5, 6.5], [3.5, 12], [8.5, 17.5]),
    line([15.5, 6.5], [20.5, 12], [15.5, 17.5]),
    line([13.5, 5], [10.5, 19]),
  ],
  cube: [
    {
      points: [
        [12, 3.5],
        [19.5, 7.5],
        [19.5, 16.5],
        [12, 20.5],
        [4.5, 16.5],
        [4.5, 7.5],
      ],
      closed: true,
    },
    line([4.5, 7.5], [12, 11.5], [19.5, 7.5]),
    line([12, 11.5], [12, 20.5]),
  ],
  pen: [
    {
      points: [
        [15.5, 4.5],
        [19.5, 8.5],
        [8.5, 19.5],
        [4, 20],
        [4.5, 15.5],
      ],
      closed: true,
    },
    line([13, 7], [17, 11]),
  ],
  star: [
    {
      points: Array.from({ length: 10 }, (_, index) => {
        const radius = index % 2 ? 3.8 : 8.6
        const angle = -Math.PI / 2 + (index * Math.PI) / 5
        return [12 + Math.cos(angle) * radius, 12.6 + Math.sin(angle) * radius] as const
      }),
      closed: true,
    },
  ],
  sun: [
    circle(12, 12, 4),
    ...Array.from({ length: 8 }, (_, index): Stroke => {
      const angle = (index * Math.PI) / 4
      return line(
        [12 + Math.cos(angle) * 7, 12 + Math.sin(angle) * 7],
        [12 + Math.cos(angle) * 9.4, 12 + Math.sin(angle) * 9.4],
      )
    }),
  ],
  moon: [
    {
      points: [
        ...arc(12, 12, 8, Math.PI * (5 / 3), Math.PI / 3),
        ...arc(17, 12, 7, Math.PI * 0.545, Math.PI * 1.455).slice(1, -1),
      ],
      closed: true,
    },
  ],
  monitor: [roundedRect(3, 4.5, 18, 12, 2), line([12, 16.5], [12, 19.5]), line([8, 20], [16, 20])],
  // A branch mark: generic, and not a copy of any company logo.
  github: [
    circle(7, 5.5, 2.2),
    circle(7, 18.5, 2.2),
    circle(17, 7.5, 2.2),
    line([7, 7.7], [7, 16.3]),
    { points: [[17, 9.7], ...arc(12, 9.7, 5, 0, Math.PI / 2).slice(1), [7, 14.7]] },
  ],
  folder: [
    {
      points: [
        [3.5, 6.5],
        [9.5, 6.5],
        [11.5, 8.5],
        [20.5, 8.5],
        [20.5, 18.5],
        [3.5, 18.5],
      ],
      closed: true,
    },
  ],
  gear: [
    circle(12, 12, 3),
    {
      points: Array.from({ length: 32 }, (_, index) => {
        const angle = (index * tau) / 32
        const radius = Math.floor(index / 2) % 2 ? 6.6 : 8.6
        return [12 + Math.cos(angle) * radius, 12 + Math.sin(angle) * radius] as const
      }),
      closed: true,
    },
  ],
  bulb,
  home: [
    line([3.5, 11.5], [12, 4], [20.5, 11.5]),
    {
      points: [
        [6, 10],
        [6, 20],
        [18, 20],
        [18, 10],
      ],
    },
    {
      points: [
        [10, 20],
        [10, 14.5],
        [14, 14.5],
        [14, 20],
      ],
    },
  ],
  sparkle: [
    {
      points: [
        [12, 3],
        [13.6, 10.4],
        [21, 12],
        [13.6, 13.6],
        [12, 21],
        [10.4, 13.6],
        [3, 12],
        [10.4, 10.4],
      ],
      closed: true,
    },
  ],
} satisfies Record<string, readonly Mark[]>

export type SketchIconName = keyof typeof sketchIconDrawings

/** Mulberry32: small, fast and identical in every JavaScript engine. */
function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function hash(text: string) {
  let value = 2166136261
  for (const character of text) value = Math.imul(value ^ character.charCodeAt(0), 16777619)
  return value >>> 0
}

/** Low-frequency noise: random knots every few units, smoothly interpolated. */
function wobble(next: () => number, length: number, spacing: number, amplitude: number) {
  const knots = Array.from(
    { length: Math.ceil(length / spacing) + 2 },
    () => (next() * 2 - 1) * amplitude,
  )
  return (distance: number) => {
    const position = distance / spacing
    const index = Math.floor(position)
    const t = position - index
    const smooth = t * t * (3 - 2 * t)
    return knots[index]! * (1 - smooth) + knots[index + 1]! * smooth
  }
}

function resample(points: readonly Point[], closed: boolean, spacing: number) {
  const path = closed ? [...points, points[0]!] : points
  const output: { point: Point; distance: number }[] = []
  let travelled = 0
  for (let index = 0; index < path.length - 1; index++) {
    const [ax, ay] = path[index]!
    const [bx, by] = path[index + 1]!
    const length = Math.hypot(bx - ax, by - ay)
    const steps = Math.max(1, Math.round(length / spacing))
    for (let step = 0; step < steps; step++) {
      const t = step / steps
      output.push({
        point: [ax + (bx - ax) * t, ay + (by - ay) * t],
        distance: travelled + length * t,
      })
    }
    travelled += length
  }
  if (!closed) output.push({ point: path.at(-1)!, distance: travelled })
  return { samples: output, length: travelled }
}

const area = (ring: readonly Point[]) =>
  ring.reduce((sum, [x, y], index) => {
    const [nx, ny] = ring[(index + 1) % ring.length]!
    return sum + x * ny - nx * y
  }, 0) / 2

/** Orient a ring so every filled piece winds the same way and nonzero fill unions them. */
const orient = (ring: Point[], positive: boolean) =>
  area(ring) > 0 === positive ? ring : ring.reverse()

function strokeRings(stroke: Stroke, width: number, next: () => number): Point[][] {
  const closed = stroke.closed === true
  const { samples, length } = resample(stroke.points, closed, 0.55)
  const drift = wobble(next, length, 3.2, 0.32)
  const swell = wobble(next, length, 2.4, 0.18)
  const half = (width * (stroke.weight ?? 1)) / 2
  const left: Point[] = []
  const right: Point[] = []
  const count = samples.length
  for (let index = 0; index < count; index++) {
    const previous = samples[closed ? (index - 1 + count) % count : Math.max(0, index - 1)]!.point
    const following = samples[closed ? (index + 1) % count : Math.min(count - 1, index + 1)]!.point
    let nx = previous[1] - following[1]
    let ny = following[0] - previous[0]
    const norm = Math.hypot(nx, ny) || 1
    nx /= norm
    ny /= norm
    const { point, distance } = samples[index]!
    const shift = drift(distance)
    const cx = point[0] + nx * shift
    const cy = point[1] + ny * shift
    const grain = () => (next() * 2 - 1) * 0.11
    const outer = half * (1 + swell(distance)) + grain()
    const inner = half * (1 - swell(distance) * 0.6) + grain()
    left.push([cx + nx * outer, cy + ny * outer])
    right.push([cx - nx * inner, cy - ny * inner])
  }
  if (closed) return [orient(left, true), orient(right, false)]
  /** A round cap from one edge to the other that bulges along `direction`, away from the stroke body. */
  const cap = (from: Point, to: Point, direction: Point) => {
    const center: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    const angle = Math.atan2(from[1] - center[1], from[0] - center[0])
    const radius = Math.hypot(from[0] - center[0], from[1] - center[1])
    const sweep = Math.atan2(to[1] - center[1], to[0] - center[0]) - angle
    const positive = ((sweep % tau) + tau) % tau
    const middle = angle + positive / 2
    const outward = Math.cos(middle) * direction[0] + Math.sin(middle) * direction[1] > 0
    const turn = outward ? positive : positive - tau
    return Array.from({ length: 5 }, (_, step) => {
      const a = angle + (turn * (step + 1)) / 6
      const r = radius * (0.92 + next() * 0.12)
      return [center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r] as const
    })
  }
  const start = samples[0]!.point
  const end = samples.at(-1)!.point
  const second = samples[Math.min(1, count - 1)]!.point
  const penultimate = samples[Math.max(0, count - 2)]!.point
  const endCap = cap(left.at(-1)!, right.at(-1)!, [
    end[0] - penultimate[0],
    end[1] - penultimate[1],
  ])
  const startCap = cap(right[0]!, left[0]!, [start[0] - second[0], start[1] - second[1]])
  return [orient([...left, ...endCap, ...right.reverse(), ...startCap], true)]
}

function blobRing({ blob: [x, y], radius }: Blob, next: () => number): Point[] {
  return orient(
    Array.from({ length: 10 }, (_, index) => {
      const angle = (index * tau) / 10
      const r = radius * (0.85 + next() * 0.3)
      return [x + Math.cos(angle) * r, y + Math.sin(angle) * r] as const
    }),
    true,
  )
}

/** Loose pastel crumbs beside a stroke edge. */
function crumbs(rings: readonly Point[][], next: () => number, count: number): Point[][] {
  const edges = rings.flat()
  return Array.from({ length: count }, () => {
    const [x, y] = edges[Math.floor(next() * edges.length)]!
    const offset = 0.35 + next() * 0.5
    const angle = next() * tau
    return blobRing(
      {
        blob: [x + Math.cos(angle) * offset, y + Math.sin(angle) * offset],
        radius: 0.18 + next() * 0.16,
      },
      next,
    )
  })
}

const format = (value: number) => (Math.round(value * 10) / 10).toString()

const ringData = (ring: readonly Point[]) =>
  "M" + ring.map(([x, y]) => `${format(x)} ${format(y)}`).join("L") + "Z"

/**
 * Path data for one icon in a 24-unit view box, one entry per pen mark. Marks stay separate paths so the hole inside a
 * closed stroke never cuts away another stroke that crosses it.
 */
export function sketchIconPaths(name: SketchIconName, { width = 2.1 } = {}): string[] {
  const next = random(hash(name))
  const marks = sketchIconDrawings[name].map((mark): Point[][] =>
    "blob" in mark ? [blobRing(mark, next)] : strokeRings(mark, width, next),
  )
  return [...marks, crumbs(marks.flat(), next, 4)].map((rings) => rings.map(ringData).join(""))
}

/** A complete SVG document for one icon. */
export function sketchIconSvg(name: SketchIconName, fill = "currentColor"): string {
  const paths = sketchIconPaths(name).map((d) => `<path d="${d}"/>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}">${paths.join("")}</svg>`
}

/** The icon as a CSS `url()` value for `mask` or `background`. */
export function sketchIconUrl(name: SketchIconName, fill = "black"): string {
  return `url("data:image/svg+xml,${encodeURIComponent(sketchIconSvg(name, fill)).replaceAll("%20", " ")}")`
}

export const isSketchIconName = (name: string): name is SketchIconName =>
  Object.hasOwn(sketchIconDrawings, name)
