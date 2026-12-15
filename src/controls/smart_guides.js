export function anchors(shape) {
    if (shape.segments) {
        const {fromX, fromY, toX, toY} = shape
        return [
            {x: fromX, y: fromY, left: fromX, right: fromX, top: fromY, bottom: fromY},
            {x: toX, y: toY, left: toX, right: toX, top: toY, bottom: toY},
        ]
    }

    const {x, y, w, h} = shape
    const bounds = {left: x, right: x + w, top: y, bottom: y + h}
    return [0, 0.5, 1].map(t => ({x: x + w * t, y: y + h * t, ...bounds}))
}

function nearest(moving, targets, axis, delta, tolerance) {
    let best
    for (const source of moving) {
        const at = source[axis] + delta
        for (const target of targets) {
            const offset = target[axis] - at
            const distance = Math.abs(offset)
            if (distance <= tolerance && (!best || distance < best.distance)) {
                best = {source, target, offset, distance}
            }
        }
    }

    return best
}

export function snapMove(moving, targets, dx, dy, zoom, axisLocked) {
    const threshold = 8 / zoom
    const lockX = axisLocked && dx === 0
    const lockY = axisLocked && dy === 0
    const vertical = nearest(moving, targets, 'x', dx, lockX ? 0 : threshold)
    const horizontal = nearest(moving, targets, 'y', dy, lockY ? 0 : threshold)
    dx += vertical?.offset ?? 0
    dy += horizontal?.offset ?? 0
    const guides = []
    if (vertical) {
        const {source, target} = vertical
        guides.push([target.x, Math.min(source.top + dy, target.top), target.x, Math.max(source.bottom + dy, target.bottom)])
    }

    if (horizontal) {
        const {source, target} = horizontal
        guides.push([Math.min(source.left + dx, target.left), target.y, Math.max(source.right + dx, target.right), target.y])
    }

    return {dx, dy, guides}
}

export function drawGuides(context, guides, zoom) {
    context.save()
    if ('filter' in context) {
        context.filter = 'none'
    }

    context.strokeStyle = document.documentElement.dataset.theme === 'dark' ? '#ff80a5' : '#f43f75'
    context.lineWidth = 1.25 / zoom
    const radius = 3 / zoom
    context.beginPath()
    for (const [x1, y1, x2, y2] of guides) {
        context.moveTo(x1, y1)
        context.lineTo(x2, y2)
        for (const [x, y] of [[x1, y1], [x2, y2]]) {
            context.moveTo(x - radius, y - radius)
            context.lineTo(x + radius, y + radius)
            context.moveTo(x - radius, y + radius)
            context.lineTo(x + radius, y - radius)
        }
    }

    context.stroke()
    context.restore()
}
