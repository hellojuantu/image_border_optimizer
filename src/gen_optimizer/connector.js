import {config} from '../config/config'
import GenCircle from './gen_circle'
import GenDiamond from './gen_diamond'

function near(shape, x, y, margin) {
    const rx = shape.w / 2
    const ry = shape.h / 2
    const dx = Math.abs(x - shape.x - rx)
    const dy = Math.abs(y - shape.y - ry)
    if (Math.hypot(Math.max(0, dx - rx), Math.max(0, dy - ry)) > margin) {
        return false
    }

    if (shape instanceof GenCircle) {
        return Math.hypot(dx / (rx + margin), dy / (ry + margin)) <= 1
    }

    if (shape instanceof GenDiamond && dx * ry + dy * rx > rx * ry) {
        const t = Math.max(0, Math.min(1, ((rx - dx) * rx + dy * ry) / (rx * rx + ry * ry)))
        return Math.hypot(dx - (1 - t) * rx, dy - t * ry) <= margin
    }

    return true
}

export function findTarget(shapes, x, y, exclude = null) {
    const margin = 10 * 100 / config.zoom.value
    return shapes.find(shape => shape !== exclude && shape.labelBox && !shape.segments && !shape.isDeleted()
        && shape.w > 0 && shape.h > 0 && near(shape, x, y, margin)) || null
}

export function anchor(shape, towardX, towardY) {
    const x = shape.x + shape.w / 2
    const y = shape.y + shape.h / 2
    const dx = towardX - x
    const dy = towardY - y
    const length = Math.hypot(dx, dy)
    const ux = length ? dx / length : 1
    const uy = length ? dy / length : 0
    const nx = ux ? Math.abs(ux) * 2 / shape.w : 0
    const ny = uy ? Math.abs(uy) * 2 / shape.h : 0
    let scale = Math.max(nx, ny)
    if (shape instanceof GenCircle) {
        scale = Math.hypot(nx, ny)
    } else if (shape instanceof GenDiamond) {
        scale = nx + ny
    }

    const distance = 1 / scale + 6
    return {x: x + ux * distance, y: y + uy * distance}
}

export function drawTarget(context, shape) {
    if (!shape) {
        return
    }

    const pixel = 100 / config.zoom.value
    const path = new Path2D()
    shape.outline(path, -4 * pixel)
    context.save()
    context.lineJoin = 'round'
    context.setLineDash([])
    context.lineWidth = 3 * pixel
    context.strokeStyle = '#245dd18c'
    context.stroke(path)
    context.restore()
}
