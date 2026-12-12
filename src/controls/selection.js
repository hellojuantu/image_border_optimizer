function rect(x1, y1, x2, y2) {
    return {x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1)}
}

function strokeBounds([x1, y1, x2, y2], radius) {
    const {x, y, w, h} = rect(x1, y1, x2, y2)
    const scale = radius / (Math.hypot(w, h) || 1)
    return {x: x - h * scale, y: y - w * scale, w: w + 2 * h * scale, h: h + 2 * w * scale}
}

function overlaps(a, b) {
    return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
}

function crosses(segment, radius, area) {
    if (!overlaps(strokeBounds(segment, radius), area)) {
        return false
    }

    const [x1, y1, x2, y2] = segment
    const dx = x2 - x1
    const dy = y2 - y1
    const x = area.x + area.w / 2 - (x1 + x2) / 2
    const y = area.y + area.h / 2 - (y1 + y2) / 2
    const extent = (u, v) => (area.w * Math.abs(u) + area.h * Math.abs(v)) / 2
    const length = Math.hypot(dx, dy)
    return Math.abs(x * dx + y * dy) <= length * length / 2 + extent(dx, dy)
        && Math.abs(x * dy - y * dx) <= radius * length + extent(dy, dx)
}

function intersects(shape, area) {
    if (shape.segments) {
        const label = shape.labelBounds?.()
        return (label && overlaps(label, area)) || shape.segments().some(segment => crosses(segment, shape.border / 2, area))
    }

    if (shape.vertices) {
        if (!overlaps(layerBounds(shape)[0], area)) {
            return false
        }

        const radius = shape.border / 2
        const hit = {x: area.x - radius, y: area.y - radius, w: area.w + shape.border, h: area.h + shape.border}
        return shape.points().some((point, i, points) => crosses([...(points[i - 1] || point), ...point], 0, hit))
    }

    if (!overlaps(shape, area)) {
        return false
    }

    const x = Math.max(area.x, Math.min(area.x + area.w, shape.x + shape.w / 2))
    const y = Math.max(area.y, Math.min(area.y + area.h, shape.y + shape.h / 2))
    return shape.pointInFrame(x, y)
}

function layerBounds(shape) {
    if (shape.segments) {
        const bounds = shape.segments().map(segment => strokeBounds(segment, shape.border / 2))
        const label = shape.labelBounds?.()
        if (label) {
            bounds.push(label)
        }

        return bounds
    }

    if (shape.vertices) {
        const {x, y, w, h, border} = shape
        return [{x: x - border / 2, y: y - border / 2, w: w + border, h: h + border}]
    }

    return [shape]
}

export function shapeBounds(shapes) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const shape of shapes) {
        for (const {x, y, w, h} of layerBounds(shape)) {
            left = Math.min(left, x)
            top = Math.min(top, y)
            right = Math.max(right, x + w)
            bottom = Math.max(bottom, y + h)
        }
    }

    return left === Infinity ? null : rect(left, top, right, bottom)
}

function groupKey(shape) {
    return shape.groupId || shape
}

export default class Selection {
    constructor(getShapes) {
        this.getShapes = getShapes
        this.items = new Set()
    }

    clear() {
        this.items.clear()
    }

    select(shape, additive = false) {
        if (!additive) {
            this.clear()
        }

        const remove = this.items.has(shape)
        for (const member of this.getShapes()) {
            if (groupKey(member) === groupKey(shape)) {
                if (remove) {
                    this.items.delete(member)
                } else {
                    this.items.add(member)
                }
            }
        }
    }

    marquee(x1, y1, x2, y2, additive = false) {
        if (!additive) {
            this.clear()
        }

        const area = rect(x1, y1, x2, y2)
        const shapes = this.getShapes()
        const hits = new Set(shapes.filter(shape => !shape.locked && intersects(shape, area)).map(groupKey))
        for (const shape of shapes) {
            if (hits.has(groupKey(shape))) {
                this.items.add(shape)
            }
        }
    }

    bounds() {
        return shapeBounds(this.items)
    }

    startMove(x, y) {
        const offsets = Array.from(this.items, shape => [shape, shape.x - x, shape.y - y])
        return (nx, ny) => {
            for (const [shape, dx, dy] of offsets) {
                shape.moveTo(nx + dx, ny + dy, this.items)
            }
        }
    }

    get hasLocked() {
        for (const shape of this.items) {
            if (shape.locked) {
                return true
            }
        }
        return false
    }

    toggleLock() {
        const locked = !this.hasLocked
        for (const shape of this.items) {
            shape.locked = locked
        }
    }

    get groups() {
        return Map.groupBy(this.items, groupKey)
    }

    get canGroup() {
        return !this.hasLocked && this.groups.size > 1
    }

    arrange(axis, action) {
        const size = axis === 'x' ? 'w' : 'h'
        const groups = Array.from(this.groups.values(), members => {
            const bounds = shapeBounds(members)
            return {members, start: bounds[axis], size: bounds[size], center: bounds[axis] + bounds[size] / 2}
        })
        if (groups.length < (action === 'distribute' ? 3 : 2)) {
            return
        }

        const bounds = this.bounds()
        const targets = action === 'distribute'
            ? distribute(groups, bounds[axis], bounds[size])
            : groups.map(group => bounds[axis] + (bounds[size] - group.size) * {start: 0, center: 0.5, end: 1}[action])
        groups.forEach(({members, start}, index) => {
            const delta = targets[index] - start
            for (const shape of members) {
                shape.moveTo(shape.x + (axis === 'x' ? delta : 0), shape.y + (axis === 'y' ? delta : 0), this.items)
            }
        })
    }

    get canUngroup() {
        return !this.hasLocked && Array.from(this.items).some(shape => shape.groupId)
    }

    group() {
        if (!this.canGroup) {
            return false
        }

        const shapes = this.getShapes()
        const members = shapes.filter(shape => this.items.has(shape))
        const rest = shapes.filter(shape => !this.items.has(shape))
        const id = crypto.randomUUID()
        for (const member of members) {
            member.groupId = id
        }

        rest.splice(shapes.indexOf(members[0]), 0, ...members)
        shapes.splice(0, shapes.length, ...rest)
        return true
    }

    ungroup() {
        for (const shape of this.items) {
            delete shape.groupId
        }
    }

    moveLayer(shape, to) {
        const shapes = this.getShapes()
        const from = shapes.indexOf(shape)
        const target = shapes[to]
        if (shape.locked || from < 0 || !target || groupKey(target) === groupKey(shape)) {
            return false
        }

        const members = shapes.filter(item => groupKey(item) === groupKey(shape))
        const rest = shapes.filter(item => groupKey(item) !== groupKey(shape))
        const inTarget = item => groupKey(item) === groupKey(target)
        const index = from < to ? rest.findLastIndex(inTarget) + 1 : rest.findIndex(inTarget)
        rest.splice(index, 0, ...members)
        shapes.splice(0, shapes.length, ...rest)
        return true
    }
}

function distribute(groups, start, span) {
    groups.sort((a, b) => a.center - b.center)
    const occupied = groups.reduce((sum, group) => sum + group.size, 0)
    const gap = (span - occupied) / (groups.length - 1)
    if (gap < 0) {
        const first = groups[0].center
        const step = (groups.at(-1).center - first) / (groups.length - 1)
        return groups.map((group, index) => first + step * index - group.size / 2)
    }

    return groups.map(group => {
        const target = start
        start += group.size + gap
        return target
    })
}
