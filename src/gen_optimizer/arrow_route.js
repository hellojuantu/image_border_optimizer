const clearance = 24
const loopbackClearance = 90
const segmentPenalty = 24
const maxSimpleElbowSegments = 3

function bounds({x, y, w, h, angle = 0}) {
    const c = Math.abs(Math.cos(angle))
    const s = Math.abs(Math.sin(angle))
    const rx = (w * c + h * s) / 2, ry = (h * c + w * s) / 2
    const cx = x + w / 2, cy = y + h / 2
    return {left: cx - rx, right: cx + rx, top: cy - ry, bottom: cy + ry}
}

function heading({direction}) {
    const horizontal = Math.abs(direction.x) >= Math.abs(direction.y)
    const axis = horizontal ? 'x' : 'y'
    const cross = horizontal ? 'y' : 'x'
    const low = horizontal ? 'left' : 'top'
    const high = horizontal ? 'right' : 'bottom'
    const positive = direction[axis] > 0
    return {axis, cross, sign: positive ? 1 : -1, near: positive ? low : high, far: positive ? high : low}
}

function exitSpace(point, box, opposite, other, {axis, cross, sign, near, far}) {
    if (!other) {
        return {distance: Infinity, facing: false}
    }

    const horizontal = axis === 'x'
    const low = horizontal ? 'top' : 'left'
    const high = horizontal ? 'bottom' : 'right'
    const facing = opposite.direction && heading(opposite).near === far
        && (other[near] - box[far]) * sign > 0
        && box[high] > other[low] && box[low] < other[high]

    const blocked = facing || (point[cross] >= other[low] && point[cross] <= other[high])
    const distance = blocked ? (other[near] - point[axis]) * sign : Infinity
    return {distance, facing}
}

export function fitRouteEndpoint(point, opposite, gap) {
    const ray = heading(point)
    const {distance} = exitSpace(point, bounds(point.target), opposite, bounds(opposite.target), ray)
    const fittedGap = (distance + gap) / 4
    if (fittedGap <= 0 || fittedGap >= gap) {
        return point
    }

    const {axis, sign} = ray
    return {...point, [axis]: point[axis] + sign * (fittedGap - gap)}
}

function exit(point, box, opposite, other) {
    if (!point.direction) {
        return point
    }

    const ray = heading(point)
    const {axis, cross, sign, far} = ray
    const value = point[axis]
    let length = Math.max(0, (box[far] - value) * sign) + clearance
    const {distance, facing} = exitSpace(point, box, opposite, other, ray)
    const limits = [distance]
    if (point[cross] === opposite[cross] || facing) {
        limits.push((opposite[axis] - value) * sign)
    }

    for (const space of limits) {
        if (space > 0) {
            length = Math.min(length, space / 3)
        }
    }

    return {[axis]: value + sign * length, [cross]: point[cross]}
}

function segments(points) {
    const result = []
    for (let i = 1; i < points.length; i++) {
        const {x, y} = points[i - 1]
        const {x: u, y: v} = points[i]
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

function candidatePaths(start, end, {from, to, boxes}, loop, loopbackOnRight) {
    const dx = end.x - start.x, dy = end.y - start.y
    const a = exit(start, from, end, to)
    const b = exit(end, to, start, from)
    const viaX = x => [{x, y: a.y}, {x, y: b.y}]
    const viaY = y => [{x: a.x, y}, {x: b.x, y}]
    const midX = viaX(start.x + dx / 2)
    const midY = viaY(start.y + dy / 2)
    const gap = loop ? loopbackClearance : clearance
    const right = Math.max(start.x, end.x, ...boxes.map(box => box.right)) + gap
    const bottom = Math.max(start.y, end.y, ...boxes.map(box => box.bottom)) + gap
    const left = Math.min(start.x, end.x, ...boxes.map(box => box.left)) - gap
    const top = Math.min(start.y, end.y, ...boxes.map(box => box.top)) - gap

    const horizontal = [viaX(right), viaX(left)]
    const vertical = [viaY(bottom), viaY(top)]
    const outside = loopbackOnRight ? [...horizontal, ...vertical] : [...vertical, ...horizontal]
    const inside = Math.abs(dx) >= Math.abs(dy) ? [midX, midY] : [midY, midX]
    inside.push([{x: a.x, y: b.y}], [{x: b.x, y: a.y}])
    if (from && to) {
        const betweenX = (Math.min(from.right, to.right) + Math.max(from.left, to.left)) / 2
        const betweenY = (Math.min(from.bottom, to.bottom) + Math.max(from.top, to.top)) / 2
        inside.push(viaX(betweenX), viaY(betweenY))
    }

    for (const x of [left, right]) {
        for (const y of [top, bottom]) {
            outside.push([{x, y: a.y}, {x, y}, {x: b.x, y}], [{x: a.x, y}, {x, y}, {x, y: b.y}])
        }
    }

    return {a, b, inside, outside}
}

function scorePath(shaft, {from, to, boxes}) {
    let crossings = 0
    let length = 0
    for (const [i, segment] of shaft.entries()) {
        const [x, y, u, v] = segment
        length += Math.abs(u - x) + Math.abs(v - y)
        for (const box of boxes) {
            if ((box === from && i === 0) || (box === to && i === shaft.length - 1)) {
                continue
            }

            if (crosses(segment, box)) {
                crossings++
            }
        }
    }

    return {crossings, cost: length + segmentPenalty * shaft.length}
}

export function routeArrow(route, start, end, loopbackOnRight) {
    if (start.x === end.x && start.y === end.y) {
        return [[start.x, start.y, end.x, end.y]]
    }

    const from = start.target && bounds(start.target)
    const to = end.target && (end.target === start.target ? from : bounds(end.target))
    const boxes = [...new Set([from, to].filter(Boolean))]
    const obstacles = {from, to, boxes}
    const loop = route === 'Loopback'
    const {a, b, inside, outside} = candidatePaths(start, end, obstacles, loop, loopbackOnRight)
    const paths = loop ? [...outside, ...inside] : [...inside, ...outside]
    let best
    let fewestCrossings = Infinity
    let lowestCost = Infinity
    for (const path of paths) {
        const shaft = segments([start, a, ...path, b, end])
        if (!shaft) {
            continue
        }

        const {crossings, cost} = scorePath(shaft, obstacles)
        const simpleElbow = path === inside[0] && shaft.length <= maxSimpleElbowSegments
        const preferred = loop ? outside.includes(path) : simpleElbow
        if (!crossings && preferred) {
            return shaft
        }

        if (crossings < fewestCrossings || (crossings === fewestCrossings && cost < lowestCost)) {
            best = shaft
            fewestCrossings = crossings
            lowestCost = cost
        }
    }

    return best
}
