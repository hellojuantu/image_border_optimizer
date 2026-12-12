export function rotatePoint(x, y, cx, cy, angle) {
    if (!angle) {
        return {x, y}
    }

    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return {
        x: cx + (x - cx) * cos - (y - cy) * sin,
        y: cy + (x - cx) * sin + (y - cy) * cos,
    }
}

export function localPoint(shape, x, y) {
    return rotatePoint(x, y, shape.x + shape.w / 2, shape.y + shape.h / 2, -shape.angle)
}

export function worldPoint(shape, x, y) {
    return rotatePoint(x, y, shape.x + shape.w / 2, shape.y + shape.h / 2, shape.angle)
}

export function withRotation(context, shape, draw) {
    if (!shape.angle) {
        draw()
        return
    }

    const x = shape.x + shape.w / 2
    const y = shape.y + shape.h / 2
    context.save()
    context.translate(x, y)
    context.rotate(shape.angle)
    context.translate(-x, -y)
    draw()
    context.restore()
}

export function normalizeAngle(angle) {
    const turn = 2 * Math.PI
    const radians = angle % turn
    if (radians > Math.PI) {
        return radians - turn
    }

    return radians < -Math.PI ? radians + turn : radians
}
