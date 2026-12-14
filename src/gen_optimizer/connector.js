import {config} from '../config/config'
import {anchorRadius} from './anchor'
import GenCircle from './gen_circle'
import GenDiamond from './gen_diamond'
import {localPoint, rotatePoint, withRotation, worldPoint} from './rotation'

const bindingRange = () => Math.min(30, Math.max(15, 1000 / config.zoom.value))
const clamp = x => Math.max(0, Math.min(1, x))

export function radiusAt(target, x, y) {
    const type = target instanceof GenCircle ? 'circle' : target instanceof GenDiamond ? 'diamond' : 'rect'
    return anchorRadius(type, x, y)
}

// Work in the unrotated box, with its center at (0, 0).
function outlinePoint(shape, x, y) {
    const rx = shape.w / 2, ry = shape.h / 2
    const dx = Math.abs(x), dy = Math.abs(y)
    if (shape instanceof GenCircle) {
        const scale = Math.hypot(dx / rx, dy / ry)
        if (scale > 1) {
            // The closest point on an ellipse lies along its normal.
            const a = rx * rx, b = ry * ry
            let low = 0, high = Math.hypot(rx * x, ry * y)
            for (let i = 0; i < 48; i++) {
                const t = (low + high) / 2
                if (Math.hypot(rx * x / (a + t), ry * y / (b + t)) > 1) {
                    low = t
                } else {
                    high = t
                }
            }

            return {x: a * x / (a + high), y: b * y / (b + high)}
        }

        return scale ? {x: x / scale, y: y / scale} : {x: rx, y: 0}
    }

    if (shape instanceof GenDiamond) {
        const t = clamp(((rx - dx) * rx + dy * ry) / (rx * rx + ry * ry))
        return {x: (x < 0 ? -1 : 1) * (1 - t) * rx, y: (y < 0 ? -1 : 1) * t * ry}
    }

    if (dx >= rx || dy >= ry) {
        return {x: Math.sign(x) * Math.min(dx, rx), y: Math.sign(y) * Math.min(dy, ry)}
    }

    return rx - dx < ry - dy ? {x: x < 0 ? -rx : rx, y} : {x, y: y < 0 ? -ry : ry}
}

function projectFocus(target, x, y, other) {
    const {w, h} = target
    const point = localPoint(target, other.x, other.y)
    const ox = point.x - target.x - w / 2, oy = point.y - target.y - h / 2
    const dx = x - ox, dy = y - oy
    const rectangular = !(target instanceof GenCircle || target instanceof GenDiamond)
    const limit = rectangular ? Math.max(0, 1 - 30 / Math.hypot(w, h)) : 1
    let closest = Infinity
    for (const sign of [-1, 1]) {
        const u = rectangular ? w : sign < 0 ? w : 0
        const v = rectangular ? sign * h : sign > 0 ? h : 0
        const det = dx * v - dy * u
        if (!det) {
            continue
        }

        const t = (oy * u - ox * v) / det
        const along = (oy * dx - ox * dy) / det
        if (t >= 0 && Math.abs(along) * 2 <= limit) {
            closest = Math.min(closest, t)
        }
    }

    return Number.isFinite(closest) ? {x: ox + closest * dx, y: oy + closest * dy} : null
}

function midpoints(w, h) {
    return [{x: w / 2, y: 0}, {x: 0, y: h / 2}, {x: -w / 2, y: 0}, {x: 0, y: -h / 2}]
}

export function pickBinding(shapes, x, y, route, {skip, fixed, constrained, other, focus} = {}) {
    if (skip || x == null) {
        return null
    }

    const range = bindingRange()
    let best = null
    let closest = Infinity
    for (const target of shapes) {
        if (!target.nodeId || target.locked || target.isDeleted() || !target.w || !target.h) {
            continue
        }

        const point = localPoint(target, x, y)
        const {w, h} = target
        const dx = point.x - target.x - w / 2, dy = point.y - target.y - h / 2
        if (Math.abs(dx) >= w / 2 + range || Math.abs(dy) >= h / 2 + range) {
            continue
        }

        const radius = radiusAt(target, dx * 2 / w, dy * 2 / h)
        const edge = outlinePoint(target, dx, dy)
        const distance = Math.hypot(edge.x - dx, edge.y - dy)
        if (radius > 1 && distance >= range || distance >= closest) {
            continue
        }

        closest = distance
        best = {target, dx, dy, radius, edge}
        if (radius <= 1 && target.fill !== 'none' && target.opacity) {
            break
        }
    }

    if (!best) {
        return null
    }

    const {target, dx, dy, radius, edge} = best
    const {w, h} = target
    const straight = route === 'Straight'
    const inside = radius < 1 - 1e-9
    if (!straight && !fixed && !dx && !dy) {
        return {target, mode: 'auto', x: 0.5, y: 0.5}
    }

    const mode = fixed || (inside && straight && !focus) ? 'inside' : 'orbit'
    let p = inside && (mode === 'inside' || focus) ? {x: dx, y: dy} : edge
    if (mode === 'orbit' && !focus) {
        const near = bindingRange() + target.border / 2
        const snap = !constrained && midpoints(w, h).find(m => straight
            ? radius > 1 + 1e-9 && Math.hypot(m.x - dx, m.y - dy) <= near
            : Math.abs(m.x - edge.x) <= Math.min(near, Math.max(5, w / 20))
                && Math.abs(m.y - edge.y) <= Math.min(near, Math.max(5, h / 20)))

        if (straight && !snap) {
            p = other && projectFocus(target, dx, dy, other)
            if (!p) {
                const limit = value => Math.min(10, Math.max(-9, value))
                return {target, mode, x: limit(0.5 + dx / w), y: limit(0.5 + dy / h)}
            }
        } else {
            p = snap || edge
        }
    }

    return {target, mode, x: clamp(0.5 + p.x / w), y: clamp(0.5 + p.y / h)}
}

export function focusPoint({target, x, y}) {
    return worldPoint(target, target.x + target.w * x, target.y + target.h * y)
}

function normal(shape, x, y) {
    if (shape instanceof GenCircle) {
        x /= shape.w
        y /= shape.h
    } else if (shape instanceof GenDiamond) {
        x = Math.sign(x) / shape.w
        y = Math.sign(y) / shape.h
    } else if (Math.abs(x) >= Math.abs(y)) {
        x = Math.sign(x)
        y = 0
    } else {
        x = 0
        y = Math.sign(y)
    }

    const length = Math.hypot(x, y) || 1
    return rotatePoint(x / length, y / length, 0, 0, shape.angle)
}

// Exit the target along the line between the two saved focus points. When
// one box moves behind the other, the facing edge can change.
function exitDistance(shape, x, y, dx, dy) {
    if (shape instanceof GenCircle) {
        const a = dx * dx + dy * dy
        const b = x * dx + y * dy
        return Math.max(0, (Math.sqrt(Math.max(0, b * b + a * (1 - x * x - y * y))) - b) / a)
    }

    const exit = (p, d) => d ? (Math.sign(d) - p) / d : Infinity
    const distance = shape instanceof GenDiamond
        ? Math.min(exit(x + y, dx + dy), exit(x - y, dx - dy))
        : Math.min(exit(x, dx), exit(y, dy))

    return Math.max(0, distance)
}

export function resolveEndpoint(binding, point, other, route, loopbackOnRight, sameTarget) {
    if (!binding || binding.mode === 'inside' || (sameTarget && (route === 'Straight' || binding.mode === 'auto'))) {
        return point
    }

    const {target, mode} = binding
    const gap = 5 + target.border / 2
    const x = binding.x * 2 - 1, y = binding.y * 2 - 1
    let dx = other.x - point.x, dy = other.y - point.y
    if (mode === 'orbit' && (route !== 'Straight' || (!dx && !dy))) {
        const edge = outlinePoint(target, x * target.w / 2, y * target.h / 2)
        const direction = normal(target, edge.x / target.w, edge.y / target.h)
        const q = worldPoint(target, target.x + target.w / 2 + edge.x, target.y + target.h / 2 + edge.y)
        return {x: q.x + direction.x * gap, y: q.y + direction.y * gap, direction, target}
    }

    if (route === 'Loopback') {
        dx = loopbackOnRight ? 1 : 0
        dy = loopbackOnRight ? 0 : 1
    } else if (route === 'Elbow') {
        if (Math.abs(dx) >= Math.abs(dy)) {
            dy = 0
        } else {
            dx = 0
        }
    }

    const length = Math.hypot(dx, dy)
    const direction = length ? {x: dx / length, y: dy / length} : {x: 1, y: 0}
    const local = rotatePoint(direction.x, direction.y, 0, 0, -target.angle)
    const rx = target.w / 2 + gap, ry = target.h / 2 + gap
    const distance = exitDistance(target, x * target.w / (2 * rx), y * target.h / (2 * ry), local.x / rx, local.y / ry)
    return {x: point.x + direction.x * distance, y: point.y + direction.y * distance, direction, target}
}

export function drawTarget(context, candidate) {
    if (!candidate) {
        return
    }

    const {binding, x, y, route, constrained} = candidate
    const {target} = binding
    const {w, h} = target
    const pixel = 100 / config.zoom.value
    const path = new Path2D()
    target.outline(path, target.border / 2)
    context.save()
    context.lineJoin = 'round'
    context.setLineDash([])
    context.lineWidth = Math.min(4, Math.max(2.5, target.border)) * Math.min(4, pixel)
    context.strokeStyle = '#6abdfc'
    withRotation(context, target, () => context.stroke(path))

    const local = localPoint(target, x, y)
    const dx = local.x - target.x - w / 2, dy = local.y - target.y - h / 2
    const straight = route === 'Straight'
    if (!constrained && (!straight || radiusAt(target, 2 * dx / w, 2 * dy / h) > 1)) {
        const distance = p => Math.hypot(p.x - dx, p.y - dy)
        const points = midpoints(w, h)
        if (straight) {
            points.sort((a, b) => distance(a) - distance(b))
            points.length = distance(points[0]) <= 2 * (bindingRange() + target.border / 2) ? 1 : 0
        }

        for (const p of points) {
            const mid = worldPoint(target, target.x + w / 2 + p.x, target.y + h / 2 + p.y)
            const snapped = binding.x === 0.5 + p.x / w && binding.y === 0.5 + p.y / h
            context.fillStyle = snapped ? '#6abdfc' : '#41414199'
            context.beginPath()
            context.arc(mid.x, mid.y, 4 * pixel, 0, Math.PI * 2)
            context.fill()
        }
    }

    context.restore()
}
