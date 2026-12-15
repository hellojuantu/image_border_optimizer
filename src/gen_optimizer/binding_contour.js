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
    let a = points.at(-1)
    for (const b of points) {
        if ((b.y - a.y) * (x - a.x) > (b.x - a.x) * (y - a.y)) {
            return false
        }

        a = b
    }

    return true
}

export function sharpDiamondExit(shape, x, y, direction, gap) {
    const points = diamondContour(shape, gap)
    let a = points.at(-1)
    for (const b of points) {
        const nx = b.y - a.y, ny = a.x - b.x
        const dot = direction.x * nx + direction.y * ny
        if (dot > 0) {
            const along = (x - a.x) * direction.y - (y - a.y) * direction.x
            if (along <= 0 && along >= -dot) {
                return ((a.x - x) * nx + (a.y - y) * ny) / dot
            }
        }

        a = b
    }

    return null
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
    const c = a * start.x + b * start.y
    if (b) {
        const x = end.x > start.x ? right + gap : left - gap
        const height = bottom - radius - (top + radius)
        const y = (height * c - a * (height * x)) / (height * b)
        if (y >= top + radius && y <= bottom - radius && between(x, start.x, end.x)) {
            return worldPoint(target, x, y)
        }
    }

    if (a) {
        const y = end.y > start.y ? bottom + gap : top - gap
        const width = right - radius - (left + radius)
        const x = (width * c - b * (width * y)) / (width * a)
        if (x >= left + radius && x <= right - radius && between(y, start.y, end.y)) {
            return worldPoint(target, x, y)
        }
    }

    return null
}
