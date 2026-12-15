import GenDragger from '../gen_optimizer/gen_dragger'
import {normalizeAngle, rotatePoint, worldPoint} from '../gen_optimizer/rotation'
import {config} from '../config/config'

function rotate(before, cx, cy, delta) {
    for (const [shape, original] of before) {
        if (shape.segments) {
            if (original.fromX === original.toX && original.fromY === original.toY) {
                continue
            }

            for (const end of ['from', 'to']) {
                const binding = original[end + 'Binding']
                const point = rotatePoint(original[end + 'X'], original[end + 'Y'], cx, cy, delta)
                shape[end + 'X'] = point.x
                shape[end + 'Y'] = point.y
                const staysBound = !delta || before.has(binding?.target)
                shape[end + 'Binding'] = staysBound ? binding : null
            }

            continue
        }

        const x = original.x + original.w / 2
        const y = original.y + original.h / 2
        const center = rotatePoint(x, y, cx, cy, delta)
        shape.x = original.x + (center.x - x)
        shape.y = original.y + (center.y - y)
        shape.angle = normalizeAngle(original.angle + delta)
    }

    for (const shape of before.keys()) {
        shape.update()
    }
}

export default class RotationHandle extends GenDragger {
    constructor({x, y, w, h, angle = 0}, handles = []) {
        const frame = {x, y, w, h, angle}
        const cx = x + w / 2, cy = y + h / 2
        let offset = 24
        const top = () => y - offset * 100 / config.zoom.value
        const position = () => worldPoint(frame, cx, top())
        const start = (px, py, before) => {
            const initial = Math.atan2(py - cy, px - cx)
            return (nx, ny, shift) => {
                if (nx === cx && ny === cy) {
                    return
                }

                const next = angle + Math.atan2(ny - cy, nx - cx) - initial
                const step = Math.PI / 12
                frame.angle = shift ? Math.round(next / step) * step : next
                rotate(before, cx, cy, normalizeAngle(frame.angle - angle))
            }
        }

        super(position, start, 'grab')
        while (handles.some(handle => handle.distanceTo(cx, top()) <= handle.radius + this.radius)) {
            offset += 24
        }
    }

    draw(context) {
        const {x, y} = this.position()
        context.save()
        context.beginPath()
        context.arc(x, y, 500 / config.zoom.value, 0, Math.PI * 2)
        context.fillStyle = 'white'
        context.strokeStyle = '#245dd1'
        context.lineWidth = 120 / config.zoom.value
        context.fill()
        context.stroke()
        context.restore()
    }
}
