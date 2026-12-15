import GenDragger from '../gen_optimizer/gen_dragger'
import {hasDistinctEndpoints} from '../gen_optimizer/gen_line'
import {withinBoardLimits} from '../gen_optimizer/geometry_limits'
import {normalizeAngle, rotatePoint, worldPoint} from '../gen_optimizer/rotation'
import {config} from '../config/config'

function rotate(before, cx, cy, delta) {
    const changes = []
    for (const [shape, original] of before) {
        if (shape.segments) {
            const segment = {}
            for (const end of ['from', 'to']) {
                const x = original[end + 'X']
                const y = original[end + 'Y']
                const point = rotatePoint(x, y, cx, cy, delta)
                if (!withinBoardLimits(point.x, point.y)) {
                    return false
                }

                const binding = original[end + 'Binding']
                const stationary = Math.abs(point.x - x) < 1e-9 && Math.abs(point.y - y) < 1e-9
                const staysBound = stationary || before.has(binding?.target)
                segment[end + 'X'] = point.x
                segment[end + 'Y'] = point.y
                segment[end + 'Binding'] = staysBound ? binding : null
            }

            if (!segment.fromBinding && !segment.toBinding && !hasDistinctEndpoints(segment)) {
                return false
            }

            changes.push([shape, segment])
            continue
        }

        const x = original.x + original.w / 2
        const y = original.y + original.h / 2
        const center = rotatePoint(x, y, cx, cy, delta)
        const left = original.x + (center.x - x), top = original.y + (center.y - y)
        if (!withinBoardLimits(left, top)) {
            return false
        }

        changes.push([shape, {x: left, y: top, angle: normalizeAngle(original.angle + delta)}])
    }

    for (const [shape, geometry] of changes) {
        Object.assign(shape, geometry)
    }

    for (const shape of before.keys()) {
        shape.update()
    }

    return true
}

export default class RotationHandle extends GenDragger {
    constructor({x, y, w, h, angle = 0}, {handles = [], topEdge = y} = {}) {
        const frame = {x, y, w, h, angle}
        const cx = x + w / 2, cy = y + h / 2
        let offset = 24
        const top = () => topEdge - offset * 100 / config.zoom.value
        const position = () => worldPoint(frame, cx, top())
        const start = (px, py, before) => {
            const initial = Math.atan2(py - cy, px - cx)
            return (nx, ny, shift) => {
                if (nx === cx && ny === cy) {
                    return
                }

                const next = angle + Math.atan2(ny - cy, nx - cx) - initial
                const step = Math.PI / 12
                const snapped = shift ? Math.round(next / step) * step : next
                if (!rotate(before, cx, cy, normalizeAngle(snapped - angle))) {
                    return false
                }

                frame.angle = snapped
            }
        }

        super(position, start, 'grab')
        while (handles.some(handle => handle.distanceTo(cx, top()) <= handle.radius + this.radius)) {
            offset += 24
        }
    }

    draw(context, view) {
        const {x, y} = this.position()
        const {a, d} = context.getTransform()
        context.save()
        context.setTransform(a, 0, 0, d, 0, 0)
        context.beginPath()
        context.arc(x - view.x, y - view.y, 500 / config.zoom.value, 0, Math.PI * 2)
        context.fillStyle = 'white'
        context.strokeStyle = '#245dd1'
        context.lineWidth = 120 / config.zoom.value
        context.fill()
        context.stroke()
        context.restore()
    }
}
