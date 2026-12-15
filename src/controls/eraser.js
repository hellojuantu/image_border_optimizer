import {config} from '../config/config'
import {shapeBounds} from './selection'
import {localPoint} from '../gen_optimizer/rotation'

import '../public/css/eraser.css'

function target(shape) {
    const outline = shape.hollow ? shape.outlinePath() : null
    return {shape, outline, bounds: shapeBounds([shape])}
}

function touches(context, target, x, y) {
    if (target.outline) {
        return context.isPointInStroke(target.outline, x, y)
    }

    return target.shape.pointInShapeFrame(x, y, {includeInterior: true})
}

export function startErasing(control, x, y, altKey) {
    const {context, optimizer} = control
    const zoom = config.zoom.value / 100
    const targets = control.shapes.filter(shape => !shape.locked).map(target)
    const pending = new Set()
    const trail = []
    const key = shape => shape.groupId || shape

    function sample(nx, ny, restore = false) {
        const distance = Math.hypot(nx - x, ny - y) * zoom
        const steps = Math.max(1, Math.ceil(distance / 2))
        const margin = 4 / zoom
        const left = Math.min(x, nx) - margin
        const right = Math.max(x, nx) + margin
        const top = Math.min(y, ny) - margin
        const bottom = Math.max(y, ny) + margin
        context.save()
        context.resetTransform()
        for (const candidate of targets) {
            const {shape, outline, bounds} = candidate
            if (pending.has(key(shape)) !== restore || bounds.x > right || bounds.x + bounds.w < left
                || bounds.y > bottom || bounds.y + bounds.h < top) {
                continue
            }

            if (outline) {
                context.lineWidth = Math.max(shape.border, 2 * margin)
            }

            const start = localPoint(shape, x, y)
            const end = localPoint(shape, nx, ny)
            for (let i = 0; i <= steps; i++) {
                const px = start.x + (end.x - start.x) * i / steps
                const py = start.y + (end.y - start.y) * i / steps
                if (touches(context, candidate, px, py)) {
                    if (restore) {
                        pending.delete(key(shape))
                    } else {
                        pending.add(key(shape))
                    }

                    break
                }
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
        erasing: true,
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
        draw(shape) {
            if (!pending.has(key(shape))) {
                shape.render()
                return
            }

            context.save()
            context.globalAlpha *= 0.22
            shape.render()
            context.restore()
        },
        drawTrail() {
            const now = performance.now()
            if (trail.length < 2 || now - trail.at(-1).time >= 180) {
                return
            }

            context.save()
            context.lineCap = 'round'
            context.strokeStyle = '#20212438'
            for (let i = 1; i < trail.length; i++) {
                const point = trail[i]
                const fade = 1 - (now - point.time) / 180
                if (fade <= 0) {
                    continue
                }

                context.lineWidth = 5 * Math.min(fade, i / (trail.length - 1)) / zoom
                context.beginPath()
                context.moveTo(trail[i - 1].x, trail[i - 1].y)
                context.lineTo(point.x, point.y)
                context.stroke()
            }

            context.restore()
            optimizer.requestDraw()
        },
    }
}
