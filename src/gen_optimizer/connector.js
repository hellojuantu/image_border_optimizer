import {config} from '../config/config'
import GenCircle from './gen_circle'
import GenDiamond from './gen_diamond'
import {localPoint, rotatePoint, withRotation, worldPoint} from './rotation'

const gap = 6
const clamp = x => Math.max(0, Math.min(1, x))

export function anchorRadius(Shape, x, y) {
    if (Shape === GenCircle) {
        return Math.hypot(x, y)
    }

    return Shape === GenDiamond ? Math.abs(x) + Math.abs(y) : Math.max(Math.abs(x), Math.abs(y))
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

export function pickBinding(shapes, x, y, route, {skip, fixed, constrained} = {}) {
    if (skip || x == null) {
        return null
    }

    const pixel = 100 / config.zoom.value
    for (const target of shapes) {
        if (!target.nodeId || target.isDeleted() || !target.w || !target.h) {
            continue
        }

        const point = localPoint(target, x, y)
        const {w, h} = target
        const dx = point.x - target.x - w / 2, dy = point.y - target.y - h / 2
        if (Math.abs(dx) > w / 2 + 10 * pixel || Math.abs(dy) > h / 2 + 10 * pixel) {
            continue
        }

        const inside = anchorRadius(target.constructor, dx * 2 / w, dy * 2 / h) < 1 - 1e-9
        const edge = outlinePoint(target, dx, dy)
        if (!inside && Math.hypot(edge.x - dx, edge.y - dy) > 10 * pixel + 1e-8) {
            continue
        }

        const snap = constrained ? 0 : Math.min(5 * pixel, w / 8, h / 8)
        if (!fixed && Math.hypot(dx, dy) <= snap) {
            return {target, mode: 'auto', x: 0.5, y: 0.5}
        }

        const mode = fixed || (inside && route === 'Straight') ? 'inside' : 'orbit'
        const p = mode === 'inside' && inside ? {x: dx, y: dy} : edge
        if (mode === 'orbit' && (Math.abs(p.x) <= snap || Math.abs(p.y) <= snap)) {
            if (Math.abs(p.x) <= snap) {
                p.x = 0
                p.y = Math.sign(p.y) * h / 2
            } else {
                p.x = Math.sign(p.x) * w / 2
                p.y = 0
            }
        }

        return {target, mode, x: clamp(0.5 + p.x / w), y: clamp(0.5 + p.y / h)}
    }

    return null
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
        return (Math.sqrt(Math.max(0, b * b + a * (1 - x * x - y * y))) - b) / a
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
    const x = binding.x * 2 - 1, y = binding.y * 2 - 1
    let dx = other.x - point.x, dy = other.y - point.y
    if (mode === 'orbit' && (route !== 'Straight' || (!dx && !dy))) {
        const direction = normal(target, x, y)
        return {x: point.x + direction.x * gap, y: point.y + direction.y * gap, direction, target}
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
    const distance = exitDistance(target, x, y, local.x * 2 / target.w, local.y * 2 / target.h) + gap
    return {x: point.x + direction.x * distance, y: point.y + direction.y * distance, direction, target}
}

export function drawTarget(context, binding) {
    if (!binding) {
        return
    }

    const {target, mode} = binding
    const pixel = 100 / config.zoom.value
    const path = new Path2D()
    target.outline(path, -4 * pixel)
    context.save()
    context.lineJoin = 'round'
    context.setLineDash([])
    context.lineWidth = 3 * pixel
    context.strokeStyle = '#245dd18c'
    withRotation(context, target, () => context.stroke(path))
    const {x, y} = focusPoint(binding)
    context.beginPath()
    context.arc(x, y, 4 * pixel, 0, Math.PI * 2)
    context.lineWidth = 2 * pixel
    context.fillStyle = mode === 'inside' ? '#245dd1' : '#ffffff'
    context.strokeStyle = mode === 'inside' ? '#ffffff' : '#245dd1'
    context.fill()
    context.stroke()
    context.restore()
}
