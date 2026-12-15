import {config} from '../config/config'
import {intersects, shapeBounds} from './selection'
import {localPoint, rotatePoint} from '../gen_optimizer/rotation'

import '../public/css/eraser.css'

function target(shape) {
    return {shape, outline: null, bounds: shapeBounds([shape])}
}

function crossesFrame(candidate, {x, y, nx, ny, length, angle}) {
    const {shape} = candidate
    if (!angle) {
        return intersects(shape, {x: Math.min(x, nx), y: Math.min(y, ny), w: Math.abs(nx - x), h: Math.abs(ny - y)})
    }

    const start = rotatePoint(x, y, shape.x + shape.w / 2, shape.y + shape.h / 2, -angle)
    const frame = candidate.frame ??= Object.assign(Object.create(Object.getPrototypeOf(shape)), shape)
    frame.angle = shape.angle - angle
    const scale = Math.max(1, Math.abs(start.x), Math.abs(start.y), length, shape.w, shape.h)
    const epsilon = 8 * Number.EPSILON * scale
    return intersects(frame, {x: start.x - epsilon, y: start.y - epsilon, w: length + 2 * epsilon, h: 2 * epsilon})
}

function touches(context, candidate, sweep) {
    const {shape} = candidate
    if (!shape.segments && !shape.vertices) {
        if (!shape.hollow && crossesFrame(candidate, sweep)) {
            return true
        }

        if (!shape.outlinePath || shape.tiny || (!shape.hollow && shape.color === 'transparent')) {
            return false
        }

        candidate.outline ??= shape.outlinePath()
        context.lineWidth = shape.hollow ? Math.max(shape.border, 2 * sweep.margin) : shape.border
        context.lineJoin = shape.hollow ? 'miter' : 'round'
    }

    const {outline} = candidate
    const {x, y, nx, ny, steps} = sweep
    const start = localPoint(shape, x, y)
    const end = localPoint(shape, nx, ny)
    for (let i = 0; i <= steps; i++) {
        const px = start.x + (end.x - start.x) * i / steps
        const py = start.y + (end.y - start.y) * i / steps
        if (outline ? context.isPointInStroke(outline, px, py) : shape.pointInShapeFrame(px, py)) {
            return true
        }
    }

    return false
}

export function startErasing(control, x, y, altKey) {
    const {context, optimizer} = control
    const zoom = config.zoom.value / 100
    const targets = control.shapes.filter(shape => !shape.locked).map(target)
    const pending = new Set()
    const trail = []
    const key = shape => shape.groupId || shape

    function sample(nx, ny, restore = false) {
        const length = Math.hypot(nx - x, ny - y)
        const steps = Math.max(1, Math.ceil(length * zoom / 2))
        const diagonal = x !== nx && y !== ny
        const angle = diagonal ? Math.atan2(ny - y, nx - x) : 0
        const margin = 4 / zoom
        const sweep = {x, y, nx, ny, length, angle, steps, margin}
        const left = Math.min(x, nx) - margin
        const right = Math.max(x, nx) + margin
        const top = Math.min(y, ny) - margin
        const bottom = Math.max(y, ny) + margin
        context.save()
        context.resetTransform()
        for (const candidate of targets) {
            const {shape, bounds} = candidate
            if (pending.has(key(shape)) !== restore || bounds.x > right || bounds.x + bounds.w < left
                || bounds.y > bottom || bounds.y + bounds.h < top) {
                continue
            }

            if (!touches(context, candidate, sweep)) {
                continue
            }

            if (restore) {
                pending.delete(key(shape))
            } else {
                pending.add(key(shape))
            }
        }

        context.restore()
        x = nx
        y = ny
        trail.push({x, y, time: performance.now()})
        if (trail.length > 12) {
            trail.shift()
        }
    }

    function cancel() {
        control.eraser = null
        optimizer.requestDraw()
    }

    sample(x, y, altKey)
    return {
        move(nx, ny, _shift, alt) {
            if (control.eraser) {
                sample(nx, ny, alt)
            }
        },
        cancel,
        finish(type) {
            if (control.eraser && type === 'pointerup') {
                for (const {shape} of targets) {
                    if (pending.has(key(shape))) {
                        shape.deleted()
                    }
                }
            }

            cancel()
        },
        draw(shape, frame) {
            if (!pending.has(key(shape))) {
                frame.render()
                return
            }

            context.save()
            context.globalAlpha *= 0.22
            frame.render()
            context.restore()
        },
        drawTrail(origin) {
            const now = performance.now()
            if (trail.length < 2 || now - trail.at(-1).time >= 180) {
                return
            }

            context.save()
            context.lineCap = 'round'
            context.strokeStyle = '#20212438'
            const dx = origin?.x ?? 0
            const dy = origin?.y ?? 0
            for (let i = 1; i < trail.length; i++) {
                const point = trail[i]
                const fade = 1 - (now - point.time) / 180
                if (fade <= 0) {
                    continue
                }

                context.lineWidth = 5 * Math.min(fade, i / (trail.length - 1)) / zoom
                context.beginPath()
                context.moveTo(trail[i - 1].x - dx, trail[i - 1].y - dy)
                context.lineTo(point.x - dx, point.y - dy)
                context.stroke()
            }

            context.restore()
            optimizer.requestDraw()
        },
    }
}
