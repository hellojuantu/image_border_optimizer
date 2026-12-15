import {rectOuterRadius} from './round_rect'
import {localPoint, worldPoint} from './rotation'

const diamondContours = new WeakMap()
const cornerSteps = 50
const cornerFraction = 0.01
const sharpRectangleRadius = 0.01

function diamondCorners({w, h}) {
    const rx = w / 2, ry = h / 2
    const midX = Math.min(w, Math.floor(rx) + 1)
    const midY = Math.min(h, Math.floor(ry) + 1)
    const x = midX - rx, y = midY - ry
    const dx = midX * cornerFraction, dy = midY * cornerFraction
    return [
        {x: rx, y, start: [-dx, -dy], end: [-dx, dy]},
        {x, y: ry, start: [dx, -dy], end: [-dx, -dy]},
        {x: -rx, y, start: [dx, dy], end: [dx, -dy]},
        {x, y: -ry, start: [-dx, dy], end: [dx, dy]},
    ]
}

function cornerPoint({x, y, start, end}, t, gap) {
    const s = 1 - t
    const nx = end[1] * t ** 2 - start[1] * s ** 2
    const ny = start[0] * s ** 2 - end[0] * t ** 2
    const scale = gap / Math.hypot(nx, ny)
    return {
        x: x + start[0] * s ** 3 + end[0] * t ** 3 + scale * nx,
        y: y + start[1] * s ** 3 + end[1] * t ** 3 + scale * ny,
    }
}

export function diamondMidpoints(shape) {
    return diamondCorners(shape).map(corner => cornerPoint(corner, 0.5, 0))
}

function diamondContour(shape, gap) {
    const cached = diamondContours.get(shape)
    if (cached && cached.w === shape.w && cached.h === shape.h && cached.gap === gap) {
        return cached.points
    }

    const points = []
    for (const corner of diamondCorners(shape)) {
        for (let i = 0; i <= cornerSteps; i++) {
            points.push(cornerPoint(corner, i / cornerSteps, gap))
        }
    }

    diamondContours.set(shape, {w: shape.w, h: shape.h, gap, points})
    return points
}

export function insideDiamondGap(shape, x, y, gap) {
    const points = diamondContour(shape, gap)
    let inside = false
    let a = points.at(-1)
    for (const b of points) {
        const dx = b.x - a.x, dy = b.y - a.y
        const cross = dx * (y - a.y) - dy * (x - a.x)
        if (Math.abs(cross) <= 1e-10 * Math.max(Math.abs(dx), Math.abs(dy))
            && between(x, a.x, b.x) && between(y, a.y, b.y)) {
            return true
        }

        if ((a.y > y) !== (b.y > y) && (cross > 0) === (dy > 0)) {
            inside = !inside
        }

        a = b
    }

    return inside
}

export function sharpDiamondExit(shape, x, y, direction, gap, length = Infinity) {
    const points = diamondContour(shape, gap)
    const {x: dx, y: dy} = direction
    let closest = null
    let beyond = null
    let a = points.at(-1)
    let side = dx * (a.y - y) - dy * (a.x - x)
    for (const b of points) {
        const next = dx * (b.y - y) - dy * (b.x - x)
        if (side * next < 0 || Math.abs(next) <= 1e-10) {
            const t = Math.abs(next) <= 1e-10 ? 1 : side / (side - next)
            const u = a.x - x + t * (b.x - a.x)
            const v = a.y - y + t * (b.y - a.y)
            const distance = u * dx + v * dy
            if (distance > length + 1e-10) {
                beyond = distance
            } else if (distance >= -1e-10) {
                closest = Math.max(closest ?? 0, distance)
            }
        }

        a = b
        side = next
    }

    return closest ?? beyond
}

function between(value, start, end) {
    return value >= Math.min(start, end) - 1e-10 && value <= Math.max(start, end) + 1e-10
}

export function rectangleIntersection(target, point, other, gap) {
    const start = localPoint(target, point.x, point.y)
    const end = localPoint(target, other.x, other.y)
    const left = target.x, top = target.y
    const right = left + target.w, bottom = top + target.h
    const radius = rectOuterRadius(target) || sharpRectangleRadius
    const a = end.y - start.y
    const b = start.x - end.x
    const length = Math.hypot(a, b)
    if (!length) {
        return null
    }

    const c = a * start.x + b * start.y
    let nearest = null
    let distance = Infinity
    function consider(x, y) {
        const dx = end.x - x, dy = end.y - y
        const squared = dx * dx + dy * dy
        if (squared < distance) {
            distance = squared
            nearest = worldPoint(target, x, y)
        }
    }

    if (b) {
        const height = bottom - radius - (top + radius)
        for (const x of [left - gap, right + gap]) {
            if (between(x, start.x, end.x)) {
                const y = (height * c - a * (height * x)) / (height * b)
                if (y >= top + radius && y <= bottom - radius) {
                    consider(x, y)
                }
            }
        }
    }

    if (a) {
        const width = right - radius - (left + radius)
        for (const y of [top - gap, bottom + gap]) {
            if (between(y, start.y, end.y)) {
                const x = (width * c - b * (width * y)) / (width * a)
                if (x >= left + radius && x <= right - radius) {
                    consider(x, y)
                }
            }
        }
    }

    const arcRadius = radius + gap
    const dx = -b / length, dy = a / length
    for (const sx of [-1, 1]) {
        const cx = sx < 0 ? left + radius : right - radius
        for (const sy of [-1, 1]) {
            const cy = sy < 0 ? top + radius : bottom - radius
            const u = cx - start.x, v = cy - start.y
            const offset = u * dy - v * dx
            if (Math.abs(offset) > arcRadius) {
                continue
            }

            const projection = u * dx + v * dy
            const halfChord = Math.sqrt(arcRadius ** 2 - offset ** 2)
            for (const t of [projection - halfChord, projection + halfChord]) {
                const x = start.x + t * dx, y = start.y + t * dy
                if (between(t, 0, length) && sx * (x - cx) >= 0 && sy * (y - cy) >= 0) {
                    consider(x, y)
                }
            }
        }
    }

    return nearest
}
