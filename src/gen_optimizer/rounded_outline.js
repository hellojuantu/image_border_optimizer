export function roundedExtent(shape, nx, ny) {
    const {x, y} = shape.roundedSupport(nx, ny, 0)
    return x * nx + y * ny
}

export function roundedEdge(shape, x, y) {
    const px = Math.abs(x)
    const py = Math.abs(y)
    let low = 0
    let high = Math.PI / 2
    for (let i = 0; i < 48; i++) {
        const angle = (low + high) / 2
        const nx = Math.cos(angle)
        const ny = Math.sin(angle)
        const point = shape.roundedSupport(nx, ny, 0)
        if ((py - point.y) * nx > (px - point.x) * ny) {
            low = angle
        } else {
            high = angle
        }
    }

    const angle = (low + high) / 2
    const nx = Math.cos(angle) * (x < 0 ? -1 : 1)
    const ny = Math.sin(angle) * (y < 0 ? -1 : 1)
    const distance = x * nx + y * ny - roundedExtent(shape, nx, ny)
    return {x: x - distance * nx, y: y - distance * ny, nx, ny, distance}
}

export function roundedExit(shape, x, y, direction, gap) {
    const {x: dx, y: dy} = direction
    const offset = y * dx - x * dy
    if (Math.abs(offset) > roundedExtent(shape, -dy, dx) + gap) {
        return null
    }

    let low = -Math.PI / 2
    let high = Math.PI / 2
    let distance
    for (let i = 0; i < 48; i++) {
        const angle = (low + high) / 2
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const nx = dx * cos - dy * sin
        const ny = dy * cos + dx * sin
        const point = shape.roundedSupport(nx, ny, gap)
        distance = ((point.x - x) * nx + (point.y - y) * ny) / cos
        if (point.y * dx - point.x * dy < offset) {
            low = angle
        } else {
            high = angle
        }
    }

    return distance
}
