export const tipFraction = 1 / 4

function support(shape, nx, ny, gap = 0) {
    const inset = shape.tiny ? 0 : shape.border / 2
    const rx = shape.w / 2 - inset, ry = shape.h / 2 - inset
    const u = Math.abs(rx * nx)
    const v = Math.abs(ry * ny)
    const sum = Math.sqrt(u + v)
    const difference = Math.sqrt(Math.abs(u - v))
    const t = sum / (sum + difference)
    const major = 1 - tipFraction * (t ** 3 + (1 - t) ** 3)
    const minor = tipFraction * (t ** 3 - (1 - t) ** 3)
    const x = Math.sign(nx) * rx * (u >= v ? major : minor)
    const y = Math.sign(ny) * ry * (u >= v ? minor : major)
    return {x: x + (inset + gap) * nx, y: y + (inset + gap) * ny}
}

export function diamondExtent(shape, nx, ny) {
    const {x, y} = support(shape, nx, ny)
    return x * nx + y * ny
}

export function diamondEdge(shape, x, y) {
    const px = Math.abs(x)
    const py = Math.abs(y)
    let low = 0
    let high = Math.PI / 2
    for (let i = 0; i < 48; i++) {
        const angle = (low + high) / 2
        const nx = Math.cos(angle)
        const ny = Math.sin(angle)
        const point = support(shape, nx, ny)
        if ((py - point.y) * nx > (px - point.x) * ny) {
            low = angle
        } else {
            high = angle
        }
    }

    const angle = (low + high) / 2
    const nx = Math.cos(angle) * (x < 0 ? -1 : 1)
    const ny = Math.sin(angle) * (y < 0 ? -1 : 1)
    const distance = x * nx + y * ny - diamondExtent(shape, nx, ny)
    return {x: x - distance * nx, y: y - distance * ny, nx, ny, distance}
}

export function diamondExit(shape, x, y, direction, gap) {
    const {x: dx, y: dy} = direction
    const offset = y * dx - x * dy
    if (Math.abs(offset) > diamondExtent(shape, -dy, dx) + gap) {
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
        const point = support(shape, nx, ny, gap)
        distance = ((point.x - x) * nx + (point.y - y) * ny) / cos
        if (point.y * dx - point.x * dy < offset) {
            low = angle
        } else {
            high = angle
        }
    }

    return distance
}
