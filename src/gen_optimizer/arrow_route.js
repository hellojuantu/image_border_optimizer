// A rotated box also encloses the corresponding ellipse or diamond.
function bounds({x, y, w, h, angle = 0}) {
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
    const rx = (w * c + h * s) / 2, ry = (h * c + w * s) / 2
    const cx = x + w / 2, cy = y + h / 2
    return {left: cx - rx, right: cx + rx, top: cy - ry, bottom: cy + ry}
}

// Start and finish on the nearest cardinal to the outward normal.
function exit(point, box, opposite, other) {
    const {x, y, direction} = point
    if (!direction) {
        return point
    }

    // Leave room to turn between close neighbours.
    function turn(axis, sign, edge, limit) {
        const value = point[axis]
        let length = Math.max(0, ((edge ?? value) - value) * sign) + 24
        for (const next of [limit, opposite[axis]]) {
            const space = (next - value) * sign
            if (space > 0) {
                length = Math.min(length, space / 3)
            }
        }

        return value + sign * length
    }

    if (Math.abs(direction.x) >= Math.abs(direction.y)) {
        return {x: direction.x > 0 ? turn('x', 1, box?.right, other?.left) : turn('x', -1, box?.left, other?.right), y}
    }

    return {x, y: direction.y > 0 ? turn('y', 1, box?.bottom, other?.top) : turn('y', -1, box?.top, other?.bottom)}
}

function segments(points) {
    const result = []
    for (let i = 1; i < points.length; i++) {
        const {x, y} = points[i - 1], {x: u, y: v} = points[i]
        if (x === u && y === v) {
            continue
        }

        const prev = result.at(-1)
        if (prev && (x === u ? prev[0] === x : prev[1] === y)) {
            if ((x - prev[0]) * (u - x) + (y - prev[1]) * (v - y) < 0) {
                return null
            }

            prev[2] = u
            prev[3] = v
        } else {
            result.push([x, y, u, v])
        }
    }

    return result
}

function crosses([x, y, u, v], box) {
    return Math.min(x, u) < box.right && Math.max(x, u) > box.left
        && Math.min(y, v) < box.bottom && Math.max(y, v) > box.top
}

export function routeArrow(route, start, end, loopbackOnRight) {
    const dx = end.x - start.x, dy = end.y - start.y
    if (!dx && !dy) {
        return [[start.x, start.y, end.x, end.y]]
    }

    const from = start.target && bounds(start.target)
    const to = end.target === start.target ? from : end.target && bounds(end.target)
    const a = exit(start, from, end, to), b = exit(end, to, start, from)
    const viaX = x => [{x, y: a.y}, {x, y: b.y}]
    const viaY = y => [{x: a.x, y}, {x: b.x, y}]
    const loop = route === 'Loopback'
    const midX = viaX(start.x + dx / 2), midY = viaY(start.y + dy / 2)
    const gap = loop ? 90 : 24
    const boxes = [...new Set([from, to].filter(Boolean))]
    const right = Math.max(start.x, end.x, ...boxes.map(box => box.right)) + gap
    const bottom = Math.max(start.y, end.y, ...boxes.map(box => box.bottom)) + gap
    const left = Math.min(start.x, end.x, ...boxes.map(box => box.left)) - gap
    const top = Math.min(start.y, end.y, ...boxes.map(box => box.top)) - gap

    // Only the two connected shapes are obstacles. Try the usual midpoint or
    // loop first, then compare corners and detours around the outside edges.
    const outside = loopbackOnRight ? [viaX(right), viaY(bottom)] : [viaY(bottom), viaX(right)]
    outside.push(viaX(left), viaY(top))
    const inside = Math.abs(dx) >= Math.abs(dy) ? [midX, midY] : [midY, midX]
    inside.push([{x: a.x, y: b.y}], [{x: b.x, y: a.y}])
    if (from && to) {
        inside.push(viaX((Math.min(from.right, to.right) + Math.max(from.left, to.left)) / 2))
        inside.push(viaY((Math.min(from.bottom, to.bottom) + Math.max(from.top, to.top)) / 2))
    }

    for (const x of [left, right]) {
        for (const y of [top, bottom]) {
            outside.push([{x, y: a.y}, {x, y}, {x: b.x, y}], [{x: a.x, y}, {x, y}, {x, y: b.y}])
        }
    }

    // When overlapping nodes trap an endpoint, prefer the fewest crossings.
    // Otherwise trade one additional bend against 24 pixels of travel.
    let best, fewest = Infinity, shortest = Infinity
    const paths = loop ? [...outside, ...inside] : [...inside, ...outside]
    for (const path of paths) {
        const shaft = segments([start, a, ...path, b, end])
        if (!shaft) {
            continue
        }

        let hits = 0, length = 0
        for (const [i, segment] of shaft.entries()) {
            const [x, y, u, v] = segment
            length += Math.abs(u - x) + Math.abs(v - y)
            for (const box of boxes) {
                if ((box === from && i === 0) || (box === to && i === shaft.length - 1)) {
                    continue
                }

                if (crosses(segment, box)) {
                    hits++
                }
            }
        }

        if (!hits && (loop ? outside.includes(path) : path === inside[0] && shaft.length <= 3)) {
            return shaft
        }

        const cost = length + 24 * shaft.length
        if (hits < fewest || hits === fewest && cost < shortest) {
            best = shaft
            fewest = hits
            shortest = cost
        }
    }

    return best
}
