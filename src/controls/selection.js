import {labelInkBounds} from '../gen_optimizer/shape_label'
import {translationGuard} from '../gen_optimizer/geometry_limits'
import {newId} from '../gen_optimizer/gen_utils'
import GenArrow from '../gen_optimizer/gen_arrow'
import GenCircle from '../gen_optimizer/gen_circle'
import GenDiamond from '../gen_optimizer/gen_diamond'
import {rectOuterRadius} from '../gen_optimizer/round_rect'
import {diamondEdge, diamondExtent} from '../gen_optimizer/round_diamond'
import {localPoint, rotatePoint, worldPoint} from '../gen_optimizer/rotation'

function rect(x1, y1, x2, y2) {
    return {x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1)}
}

function segmentStroke(shape) {
    const segments = shape.segments()
    const arrow = shape instanceof GenArrow
    const radius = (arrow ? shape.strokeWidth(segments) : shape.border) / 2
    const round = arrow || shape.pattern === 'Dotted'
    return {segments, radius, round}
}

function strokeBounds([x1, y1, x2, y2], radius, round) {
    const {x, y, w, h} = rect(x1, y1, x2, y2)
    if (round) {
        return {x: x - radius, y: y - radius, w: w + 2 * radius, h: h + 2 * radius}
    }

    const scale = radius / (Math.hypot(w, h) || 1)
    return {x: x - h * scale, y: y - w * scale, w: w + 2 * h * scale, h: h + 2 * w * scale}
}

function encloses(area, bounds) {
    const epsilon = 8 * Number.EPSILON * Math.max(1, Math.abs(bounds.x), Math.abs(bounds.y), bounds.w, bounds.h)
    return area.x <= bounds.x + epsilon && area.y <= bounds.y + epsilon
        && area.x + area.w >= bounds.x + bounds.w - epsilon
        && area.y + area.h >= bounds.y + bounds.h - epsilon
}

function overlaps(a, b) {
    return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
}

function touchesDisk(area, x, y, radius) {
    const dx = Math.max(0, area.x - x, x - area.x - area.w)
    const dy = Math.max(0, area.y - y, y - area.y - area.h)
    return Math.hypot(dx, dy) <= radius
}

function crosses(segment, radius, area, round) {
    if (!overlaps(strokeBounds(segment, radius, round), area)) {
        return false
    }

    const [x1, y1, x2, y2] = segment
    if (round && (touchesDisk(area, x1, y1, radius) || touchesDisk(area, x2, y2, radius))) {
        return true
    }

    const dx = x2 - x1
    const dy = y2 - y1
    const x = area.x + area.w / 2 - (x1 + x2) / 2
    const y = area.y + area.h / 2 - (y1 + y2) / 2
    const extent = (u, v) => (area.w * Math.abs(u) + area.h * Math.abs(v)) / 2
    const length = Math.hypot(dx, dy)
    return Math.abs(x * dx + y * dy) <= length * length / 2 + extent(dx, dy)
        && Math.abs(x * dy - y * dx) <= radius * length + extent(dy, dx)
}

function crossesCurve([x, y, cx, cy, nx, ny], radius, area, depth = 0) {
    if (Math.max(x, cx, nx) + radius < area.x || Math.min(x, cx, nx) - radius > area.x + area.w
        || Math.max(y, cy, ny) + radius < area.y || Math.min(y, cy, ny) - radius > area.y + area.h) {
        return false
    }

    if (touchesDisk(area, x, y, radius) || touchesDisk(area, nx, ny, radius)) {
        return true
    }

    const mx = (x + nx) / 2, my = (y + ny) / 2
    const hx = (mx + cx) / 2, hy = (my + cy) / 2
    if (depth >= 32 || Math.max(Math.abs(hx - mx), Math.abs(hy - my)) <= 0.01) {
        const round = true
        return (x !== nx || y !== ny) && crosses([x, y, nx, ny], radius, area, round)
    }

    return crossesCurve([x, y, (x + cx) / 2, (y + cy) / 2, hx, hy], radius, area, depth + 1)
        || crossesCurve([hx, hy, (cx + nx) / 2, (cy + ny) / 2, nx, ny], radius, area, depth + 1)
}

function worldBounds(shape) {
    const {x, y, w, h, border, angle} = shape
    const cos = Math.abs(Math.cos(angle))
    const sin = Math.abs(Math.sin(angle))
    const stroke = shape.tiny ? 0 : border
    const diameter = 2 * rectOuterRadius(shape)
    function extent(u, v) {
        if (shape instanceof GenCircle) {
            return Math.hypot((w - stroke) * u, (h - stroke) * v) + stroke
        }

        if (shape instanceof GenDiamond) {
            if (shape.rounded) {
                return 2 * diamondExtent(shape, u, v)
            }

            return Math.max((w - stroke) * u, (h - stroke) * v) + stroke
        }

        return (w - diameter) * u + (h - diameter) * v + diameter
    }

    const width = extent(cos, sin)
    const height = extent(sin, cos)
    return {x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height}
}

function crossesUnitCircle([x, y], [endX, endY]) {
    const dx = endX - x, dy = endY - y
    const lengthSquared = dx * dx + dy * dy
    const projection = -(x * dx + y * dy) / (lengthSquared || 1)
    const t = Math.max(0, Math.min(1, projection))
    return Math.hypot(x + t * dx, y + t * dy) <= 1
}

function rotatedIntersection(shape, area) {
    const {x, y, w, h} = area
    const cx = shape.x + shape.w / 2, cy = shape.y + shape.h / 2
    if (cx >= x && cx <= x + w && cy >= y && cy <= y + h) {
        return true
    }

    const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => {
        const point = localPoint(shape, px, py)
        const u = (point.x - cx) * 2 / shape.w, v = (point.y - cy) * 2 / shape.h
        return shape instanceof GenDiamond ? [u + v, u - v] : [u, v]
    })

    return corners.some((start, index) => {
        const end = corners[(index + 1) % corners.length]
        if (shape instanceof GenCircle) {
            return crossesUnitCircle(start, end)
        }

        return crosses([...start, ...end], 0, {x: -1, y: -1, w: 2, h: 2})
    })
}

function roundedIntersection(shape, area, radius) {
    const {x, y, w, h, angle} = shape
    const horizontal = {x, y: y + radius, w, h: h - 2 * radius, angle}
    const vertical = {x: x + radius, y, w: w - 2 * radius, h, angle}
    if (rotatedIntersection(horizontal, area) || rotatedIntersection(vertical, area)) {
        return true
    }

    for (const px of [x + radius, x + w - radius]) {
        for (const py of [y + radius, y + h - radius]) {
            const center = worldPoint(shape, px, py)
            if (touchesDisk(area, center.x, center.y, radius)) {
                return true
            }
        }
    }

    return false
}

function roundDiamondIntersection(shape, area) {
    if (!overlaps(worldBounds(shape), area)) {
        return false
    }

    const cx = shape.x + shape.w / 2, cy = shape.y + shape.h / 2
    for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
            const x = area.x + (1 - sx) * area.w / 2
            const y = area.y + (1 - sy) * area.h / 2
            const point = localPoint(shape, x, y)
            const edge = diamondEdge(shape, point.x - cx, point.y - cy)
            if (edge.distance <= 0) {
                return true
            }

            const normal = rotatePoint(edge.nx, edge.ny, 0, 0, shape.angle)
            if (normal.x * sx >= 0 && normal.y * sy >= 0) {
                return false
            }
        }
    }

    return true
}

export function intersects(shape, area) {
    if (shape.segments) {
        const label = shape.labelBounds?.()
        const {segments, radius, round} = segmentStroke(shape)
        return (label && overlaps(label, area)) || segments.some(segment => crosses(segment, radius, area, round))
    }

    if (shape.vertices) {
        const {bounds, curves} = shape.inkGeometry()
        return overlaps(bounds, area) && curves.some(curve => crossesCurve(curve, shape.border / 2, area))
    }

    if (shape instanceof GenDiamond && shape.rounded) {
        return roundDiamondIntersection(shape, area)
    }

    const radius = rectOuterRadius(shape)
    if (radius) {
        return overlaps(worldBounds(shape), area) && roundedIntersection(shape, area, radius)
    }

    if (shape.angle) {
        return overlaps(worldBounds(shape), area) && rotatedIntersection(shape, area)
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
        const {segments, radius, round} = segmentStroke(shape)
        const bounds = segments.map(segment => strokeBounds(segment, radius, round))
        const label = shape.labelBounds?.()
        if (label) {
            bounds.push(label)
        }

        return bounds
    }

    if (shape.vertices) {
        return [shape.inkGeometry().bounds]
    }

    if (shape.angle || (shape instanceof GenDiamond && shape.rounded)) {
        return [worldBounds(shape)]
    }

    return [shape]
}

export function shapeBounds(shapes) {
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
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

function labelInk(shape) {
    const painted = shape.label && shape.labelBox && shape.label.color !== 'transparent'
    return painted ? labelInkBounds(shape) : null
}

function hasVisibleBody(shape) {
    const {vertices, color, fill} = shape
    if (vertices?.length > 1) {
        const [x, y] = vertices[0]
        return color !== 'transparent' && vertices.some(([u, v]) => u !== x || v !== y)
    }

    if (shape.image) {
        return Math.min(shape.w, shape.h) > 2 * shape.border || (shape.border > 0 && color !== 'transparent')
    }

    return color !== 'transparent' || (!!fill && fill !== 'none')
}

function canPaint(shape) {
    return !shape.isDeleted() && shape.opacity !== 0
}

export function hasVisibleInk(shape) {
    return canPaint(shape) && (hasVisibleBody(shape) || !!labelInk(shape))
}

function inkBounds(shapes, {includeLabelFrames}) {
    const visible = []
    for (const shape of shapes) {
        if (!canPaint(shape)) {
            continue
        }

        const ink = labelInk(shape)
        if (hasVisibleBody(shape) || (includeLabelFrames && ink)) {
            visible.push(shape)
        }

        if (ink) {
            visible.push(ink)
        }
    }

    return shapeBounds(visible)
}

export function visibleBounds(shapes) {
    return inkBounds(shapes, {includeLabelFrames: true})
}

export function viewportBounds(shapes) {
    return inkBounds(shapes, {includeLabelFrames: false})
}

function insideOutline(shape, view) {
    const {context} = shape
    const path = shape.outlinePath()
    context.save()
    context.resetTransform()
    context.lineWidth = shape.border
    const inside = (px, py) => {
        const point = localPoint(shape, px, py)
        return context.isPointInPath(path, point.x, point.y) && !context.isPointInStroke(path, point.x, point.y)
    }

    const empty = inside(view.x, view.y) && inside(view.x + view.w, view.y)
        && inside(view.x, view.y + view.h) && inside(view.x + view.w, view.y + view.h)

    context.restore()
    return empty
}

function visibleLabel(shape, view) {
    const ink = labelInk(shape)
    return ink && (overlaps(ink, view) ? ink : null)
}

function visibleArrowBounds(shape, view) {
    const {segments, radius, round} = segmentStroke(shape)
    const bounds = segments.filter(segment => crosses(segment, radius, view, round))
        .map(segment => strokeBounds(segment, radius, round))

    const label = visibleLabel(shape, view)
    if (label) {
        bounds.push(label)
    }

    return shapeBounds(bounds)
}

export function visibleIntersection(shape, view) {
    if (!hasVisibleBody(shape)) {
        return visibleLabel(shape, view)
    }

    let bounds
    if (shape instanceof GenArrow && shape.label) {
        bounds = visibleArrowBounds(shape, view)
    } else if (intersects(shape, view)) {
        bounds = shapeBounds([shape])
    }

    if (!bounds) {
        return null
    }

    const x = Math.max(view.x, bounds.x)
    const y = Math.max(view.y, bounds.y)
    const right = Math.min(view.x + view.w, bounds.x + bounds.w)
    const bottom = Math.min(view.y + view.h, bounds.y + bounds.h)
    if (x >= right || y >= bottom) {
        return null
    }

    if (shape.outline && shape.fill === 'none' && !shape.tiny && bounds.w >= view.w && bounds.h >= view.h) {
        if (insideOutline(shape, view)) {
            return visibleLabel(shape, view)
        }
    }

    return {x, y, w: right - x, h: bottom - y}
}

export default class Selection {
    constructor(getShapes) {
        this.getShapes = getShapes
        this.editingGroup = null
        this.items = new Set()
    }

    clear() {
        this.editingGroup = null
        this.items.clear()
    }

    contains(shape, parent = this.editingGroup) {
        return !parent || shape.groupIds.includes(parent)
    }

    groupDepth(shape, parent = this.editingGroup) {
        const depth = shape.groupIds.indexOf(parent)
        return depth < 0 ? shape.groupIds.length : depth
    }

    groupKey(shape, parent) {
        return shape.groupIds[this.groupDepth(shape, parent) - 1] ?? shape
    }

    enterGroup(shape) {
        if (!this.items.has(shape) || this.hasLocked || this.groupKey(shape) === shape) {
            return false
        }

        this.editingGroup = this.groupKey(shape)
        this.select(shape)
        return true
    }

    select(shape, additive = false) {
        if (!this.contains(shape)) {
            this.clear()
        } else if (!additive) {
            this.items.clear()
        }

        const remove = this.items.has(shape)
        for (const member of this.getShapes()) {
            if (this.groupKey(member) === this.groupKey(shape)) {
                if (remove) {
                    this.items.delete(member)
                } else {
                    this.items.add(member)
                }
            }
        }
    }

    startMarquee(x, y, additive) {
        const {items, editingGroup} = this
        let initialSelection = additive ? [...items].filter(shape => !shape.locked) : null
        if (!additive) {
            this.items = new Set()
            this.editingGroup = null
        }

        let candidates
        return {
            move: (nx, ny, shift) => {
                candidates ??= this.marqueeCandidates()
                const area = rect(x, y, nx, ny)
                // Shift held from pointerdown keeps a fixed base. A later press adds to the live preview.
                if (!shift) {
                    initialSelection = null
                }

                const base = initialSelection ?? this.items
                const next = shift ? new Set(base) : new Set()
                for (const {shape, bounds, members} of candidates) {
                    if (!next.has(shape) && encloses(area, bounds)) {
                        for (const member of members) {
                            next.add(member)
                        }
                    }
                }

                if (next.size === this.items.size && next.isSubsetOf(this.items)) {
                    return false
                }

                this.items = next
                return true
            },
            cancel: () => {
                this.items = items
                this.editingGroup = editingGroup
            },
        }
    }

    marqueeCandidates() {
        const shapes = this.getShapes().filter(shape => !shape.locked && this.contains(shape))
        const groups = Map.groupBy(shapes, shape => this.groupKey(shape))
        return shapes.map(shape => ({
            shape,
            bounds: shapeBounds([shape]),
            members: groups.get(this.groupKey(shape)),
        }))
    }

    bounds() {
        return shapeBounds(this.items)
    }

    startMove(x, y) {
        const canMove = translationGuard(this.items)
        const moves = Array.from(this.items, shape => shape.startDrag(x, y, this.items))
        return (nx, ny) => {
            if (!canMove(nx - x, ny - y)) {
                return false
            }

            for (const move of moves) {
                move(nx, ny)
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
        if (this.editingGroup && this.items.size) {
            const member = this.items.values().next().value
            this.clear()
            this.select(member)
        }

        const locked = !this.hasLocked
        for (const shape of this.items) {
            shape.locked = locked
        }
    }

    get groups() {
        return Map.groupBy(this.items, shape => this.groupKey(shape))
    }

    get canGroup() {
        return !this.hasLocked && this.groups.size > 1
            && (!this.editingGroup || this.getShapes().some(shape => this.contains(shape) && !this.items.has(shape)))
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
        let targets
        if (action === 'distribute') {
            targets = distribute(groups, bounds[axis], bounds[size])
        } else {
            const fraction = {start: 0, center: 0.5, end: 1}[action]
            targets = groups.map(group => bounds[axis] + (bounds[size] - group.size) * fraction)
        }

        groups.forEach(({members, start}, index) => {
            const delta = targets[index] - start
            if (Math.abs(delta) < 1e-9) {
                return
            }

            for (const shape of members) {
                shape.moveTo(shape.x + (axis === 'x' ? delta : 0), shape.y + (axis === 'y' ? delta : 0), this.items)
            }
        })
    }

    get canUngroup() {
        return !this.hasLocked && Array.from(this.items).some(shape => this.groupDepth(shape))
    }

    group() {
        if (!this.canGroup) {
            return false
        }

        const shapes = this.getShapes()
        const members = shapes.filter(shape => this.items.has(shape))
        const rest = shapes.filter(shape => !this.items.has(shape))
        const id = newId()
        for (const member of members) {
            member.groupIds = member.groupIds.toSpliced(this.groupDepth(member), 0, id)
        }

        rest.splice(shapes.indexOf(members[0]), 0, ...members)
        shapes.splice(0, shapes.length, ...rest)
        return true
    }

    ungroup() {
        for (const shape of this.items) {
            const depth = this.groupDepth(shape)
            if (depth) {
                shape.groupIds = shape.groupIds.toSpliced(depth - 1, 1)
            }
        }
    }

    insert(items) {
        const shapes = this.getShapes()
        const index = shapes.findIndex(shape => this.contains(shape))
        if (this.editingGroup && index >= 0) {
            const member = shapes[index]
            const parents = member.groupIds.slice(this.groupDepth(member))
            for (const shape of items) {
                shape.groupIds = [...shape.groupIds, ...parents]
            }
        }

        shapes.splice(Math.max(0, index), 0, ...items)
        this.items = items
    }

    shiftLayerRuns(shapes) {
        const before = new Map()
        const firstInGroup = new Map()
        let last
        let sibling
        let target
        for (const [index, shape] of shapes.entries()) {
            const key = this.groupKey(shape)
            if (!this.items.has(shape)) {
                target = null
            } else if (sibling && !this.items.has(shapes[index - 1])) {
                const previous = this.groupKey(sibling)
                target = key === previous ? sibling : firstInGroup.get(previous)
            }

            if (!firstInGroup.has(key) || firstInGroup.get(key) === target) {
                firstInGroup.set(key, shape)
            }

            if (target) {
                before.set(shape, before.get(target))
                before.set(target, shape)
            } else {
                before.set(shape, last)
                last = shape
                if (this.contains(shape)) {
                    sibling = shape
                }
            }
        }

        const order = []
        for (let shape = last; shape; shape = before.get(shape)) {
            order.push(shape)
        }

        return order.reverse()
    }

    layerOrder(step, toEdge) {
        const shapes = this.getShapes()
        if (!this.items.size) {
            return shapes
        }

        const front = step < 0
        const layers = front ? shapes : shapes.toReversed()
        let order
        if (toEdge) {
            const start = layers.findIndex(shape => this.contains(shape))
            const moving = layers.filter(shape => this.items.has(shape))
            const rest = layers.slice(start).filter(shape => !this.items.has(shape))
            order = layers.slice(0, start).concat(moving, rest)
        } else {
            order = this.shiftLayerRuns(layers)
        }

        if (!front) {
            order.reverse()
        }

        const unchanged = order.every((shape, index) => shape === shapes[index])
        return unchanged ? shapes : order
    }

    bindingOrder(arrow) {
        const shapes = this.getShapes()
        if (!arrow?.candidate || arrow.locked) {
            return shapes
        }

        const {target} = arrow.candidate.binding
        const to = shapes.indexOf(target)
        if (to < 0 || to >= shapes.indexOf(arrow)) {
            return shapes
        }

        // Group IDs run from the innermost group out. Move siblings under the nearest common parent.
        const parent = arrow.groupIds.find(id => target.groupIds.includes(id)) ?? null
        const sourceKey = this.groupKey(arrow, parent)
        const targetKey = this.groupKey(target, parent)
        if (sourceKey === targetKey) {
            return shapes
        }

        const members = shapes.filter(item => this.groupKey(item, parent) === sourceKey)
        const rest = shapes.filter(item => this.groupKey(item, parent) !== sourceKey)
        const index = rest.findIndex(item => this.groupKey(item, parent) === targetKey)
        rest.splice(index, 0, ...members)
        return rest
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
