import {config} from '../config/config'
import {anchorRadius} from './anchor'
import {worldBounds} from './shape_bounds'
import {fitRouteEndpoint} from './arrow_route'
import {diamondMidpoints, insideDiamondGap, rectangleIntersection, sharpDiamondExit} from './binding_contour'
import GenCircle from './gen_circle'
import GenDiamond from './gen_diamond'
import {roundedEdge, roundedExit, roundedExtent} from './rounded_outline'
import {localPoint, rotatePoint, withRotation, worldPoint} from './rotation'

const shortArrowLength = 10
const bindingGap = target => 5 + target.border / 2
const minBindingRange = 15
const maxBindingRange = 30
const bindingRange = () => Math.min(maxBindingRange, Math.max(minBindingRange, 1000 / config.zoom.value))
const clamp = x => Math.max(0, Math.min(1, x))

export function radiusAt(target, x, y, edge) {
    if (target instanceof GenCircle) {
        return anchorRadius('circle', x, y)
    }

    if (target.rounded) {
        const point = edge ?? roundedEdge(target, x * target.w / 2, y * target.h / 2)
        return 1 + point.distance / Math.min(target.w, target.h)
    }

    if (target instanceof GenDiamond) {
        return anchorRadius('diamond', x, y)
    }

    return anchorRadius('rect', x, y)
}

function ellipseProjection(x, y, rx, ry) {
    const scale = Math.hypot(x / rx, y / ry)
    if (scale > 1) {
        const a = rx * rx
        const b = ry * ry
        let low = 0
        let high = Math.hypot(rx * x, ry * y)
        for (let i = 0; i < 48; i++) {
            const t = (low + high) / 2
            const normalizedX = rx * x / (a + t)
            const normalizedY = ry * y / (b + t)
            if (Math.hypot(normalizedX, normalizedY) > 1) {
                low = t
            } else {
                high = t
            }
        }

        return {x: a * x / (a + high), y: b * y / (b + high)}
    }

    return scale ? {x: x / scale, y: y / scale} : {x: rx, y: 0}
}

function projectDiamondEdge(x, y, rx, ry) {
    const projection = (rx - Math.abs(x)) * rx + Math.abs(y) * ry
    const edgeLengthSquared = rx * rx + ry * ry
    const t = clamp(projection / edgeLengthSquared)
    return {x: (x < 0 ? -1 : 1) * (1 - t) * rx, y: (y < 0 ? -1 : 1) * t * ry}
}

function outlinePoint(shape, x, y) {
    const rx = shape.w / 2, ry = shape.h / 2
    const dx = Math.abs(x)
    const dy = Math.abs(y)
    if (shape instanceof GenCircle) {
        return ellipseProjection(x, y, rx, ry)
    }

    if (shape.rounded) {
        return roundedEdge(shape, x, y)
    }

    if (shape instanceof GenDiamond) {
        return projectDiamondEdge(x, y, rx, ry)
    }

    if (dx >= rx || dy >= ry) {
        return {x: Math.sign(x) * Math.min(dx, rx), y: Math.sign(y) * Math.min(dy, ry)}
    }

    if (rx - dx < ry - dy) {
        return {x: x < 0 ? -rx : rx, y}
    }

    return {x, y: y < 0 ? -ry : ry}
}

function projectFocus(target, x, y, other) {
    const {w, h} = target
    const point = localPoint(target, other.x, other.y)
    const ox = point.x - target.x - w / 2, oy = point.y - target.y - h / 2
    const dx = x - ox, dy = y - oy
    const rectangular = !(target instanceof GenCircle || target instanceof GenDiamond)
    const limit = rectangular ? Math.max(0, 1 - 30 / Math.hypot(w, h)) : 1
    const {width, height} = outlineSize(target)
    const axes = rectangular ? [[w, -h], [w, h]] : [[width, 0], [0, height]]
    let closest = Infinity
    for (const [u, v] of axes) {
        const det = dx * v - dy * u
        if (!det) {
            continue
        }

        const t = (oy * u - ox * v) / det
        const along = (oy * dx - ox * dy) / det
        if (t >= 0 && Math.abs(along) * 2 <= limit) {
            closest = Math.min(closest, t)
        }
    }

    return Number.isFinite(closest) ? {x: ox + closest * dx, y: oy + closest * dy} : null
}

function outlineSize(target) {
    if (target instanceof GenDiamond && target.rounded) {
        return {width: 2 * roundedExtent(target, 1, 0), height: 2 * roundedExtent(target, 0, 1)}
    }

    return {width: target.w, height: target.h}
}

function midpoints(target, straight) {
    if (straight && target instanceof GenDiamond && !target.rounded) {
        return diamondMidpoints(target)
    }

    const {width, height} = outlineSize(target)
    return [{x: width / 2, y: 0}, {x: 0, y: height / 2}, {x: -width / 2, y: 0}, {x: 0, y: -height / 2}]
}

function closestMidpoint(points, x, y, range) {
    const distance = point => Math.hypot(point.x - x, point.y - y)
    const [closest] = points.sort((a, b) => distance(a) - distance(b))
    return distance(closest) <= range ? closest : null
}

function snapMidpoint({target, dx, dy, radius, edge}, straight) {
    const {w, h, border} = target
    const near = bindingRange() + border / 2
    if (straight) {
        if (radius <= 1 + 1e-9) {
            return null
        }

        return closestMidpoint(midpoints(target, straight), dx, dy, near)
    }

    const toleranceX = Math.min(near, Math.max(5, w / 20))
    const toleranceY = Math.min(near, Math.max(5, h / 20))
    return midpoints(target).find(point =>
        Math.abs(point.x - edge.x) <= toleranceX && Math.abs(point.y - edge.y) <= toleranceY)
}

function smallerOverlap(container, target) {
    const bounds = worldBounds(target)
    const area = bounds.w * bounds.h
    if (area >= container.w * container.h * 0.75) {
        return false
    }

    const right = Math.min(container.x + container.w, bounds.x + bounds.w)
    const bottom = Math.min(container.y + container.h, bounds.y + bounds.h)
    const width = Math.max(0, right - Math.max(container.x, bounds.x))
    const height = Math.max(0, bottom - Math.max(container.y, bounds.y))
    return width * height > area * 0.25
}

function bindingTarget(shapes, x, y) {
    const range = bindingRange()
    const candidates = []
    for (const target of shapes) {
        if ((!target.nodeId && !target.image) || target.isDeleted() || !target.w || !target.h) {
            continue
        }

        const point = localPoint(target, x, y)
        if (target.image) {
            if (target.opacity && target.pointInFrame(point.x, point.y)) {
                break
            }

            continue
        }

        const {w, h} = target
        const dx = point.x - target.x - w / 2, dy = point.y - target.y - h / 2
        if (Math.abs(dx) >= w / 2 + range || Math.abs(dy) >= h / 2 + range) {
            continue
        }

        const edge = outlinePoint(target, dx, dy)
        const radius = radiusAt(target, dx * 2 / w, dy * 2 / h, edge)
        const distance = Math.hypot(edge.x - dx, edge.y - dy)
        const inside = radius <= 1
        if (!target.locked && (inside || distance < range)) {
            candidates.push({target, dx, dy, radius, edge, distance})
        }

        if (inside && target.fill !== 'none' && target.opacity) {
            break
        }
    }

    if (candidates.length < 2) {
        return candidates[0]
    }

    candidates.sort((a, b) => a.distance - b.distance)
    const closest = candidates[0]
    if (closest.radius > 1) {
        return closest
    }

    const bounds = worldBounds(closest.target)
    return candidates.find(candidate => candidate.radius <= 1 && smallerOverlap(bounds, candidate.target)) ?? closest
}

function sharesInterior(target, other, otherBinding) {
    if (otherBinding) {
        return otherBinding.target === target && otherBinding.mode === 'inside'
    }

    // A free endpoint (including Ctrl-drag) can still be inside the start shape.
    return !other || bindingTarget([target], other.x, other.y)?.radius < 1 - 1e-9
}

export function pickBinding(shapes, x, y, route, {skip, fixed, constrained, other, otherBinding, focus}) {
    if (skip || x == null) {
        return null
    }

    const hit = bindingTarget(shapes, x, y)
    if (!hit) {
        return null
    }

    const {target, dx, dy, radius, edge} = hit
    const {w, h} = target
    const straight = route === 'Straight'
    const inside = radius < 1 - 1e-9
    const bind = (mode, point) => ({
        target,
        mode,
        x: clamp(0.5 + point.x / w),
        y: clamp(0.5 + point.y / h),
    })

    const startsOnBorder = !other && !(target instanceof GenCircle || target instanceof GenDiamond)
        && Math.abs(radius - 1) <= 1e-9

    const pinStraight = straight && !focus && (inside || startsOnBorder || otherBinding?.target === target)
    const pinRoute = !straight && inside && sharesInterior(target, other, otherBinding)
    if (fixed || pinStraight || pinRoute) {
        const point = inside ? {x: dx, y: dy} : edge
        if (target instanceof GenDiamond && target.rounded) {
            if (anchorRadius('diamond', 2 * point.x / w, 2 * point.y / h) > 1) {
                return bind('inside', projectDiamondEdge(point.x, point.y, w / 2, h / 2))
            }
        }

        return bind('inside', point)
    }

    if (!straight && !dx && !dy) {
        return {target, mode: 'auto', x: 0.5, y: 0.5}
    }

    if (focus) {
        return bind('orbit', inside ? {x: dx, y: dy} : edge)
    }

    const midpoint = constrained ? null : snapMidpoint(hit, straight)
    if (midpoint || !straight) {
        return bind('orbit', midpoint || edge)
    }

    const projected = other && projectFocus(target, dx, dy, other)
    if (projected) {
        return bind('orbit', projected)
    }

    const limit = value => Math.min(10, Math.max(-9, value))
    return {target, mode: 'orbit', x: limit(0.5 + dx / w), y: limit(0.5 + dy / h)}
}

function ellipseFocusOffset(target, dx, dy) {
    const edge = outlinePoint(target, dx, dy)
    const distance = Math.hypot(dx - edge.x, dy - edge.y)
    if (distance <= minBindingRange) {
        return {x: dx, y: dy}
    }

    const scale = clamp((maxBindingRange - distance) / (maxBindingRange - minBindingRange))
    return {
        x: edge.x + (dx - edge.x) * scale,
        y: edge.y + (dy - edge.y) * scale,
    }
}

export function focusPoint({target, x, y}) {
    if (target instanceof GenCircle) {
        const radius = Math.hypot(2 * x - 1, 2 * y - 1)
        const limit = 1 + 2 * minBindingRange / Math.max(target.w, target.h)
        if (radius > limit) {
            const offset = ellipseFocusOffset(target, (x - 0.5) * target.w, (y - 0.5) * target.h)
            return offsetFromCenter(target, offset)
        }
    }

    return worldPoint(target, target.x + target.w * x, target.y + target.h * y)
}

function normal(shape, edge) {
    if (shape.rounded) {
        return rotatePoint(edge.nx, edge.ny, 0, 0, shape.angle)
    }

    let x = edge.x / shape.w, y = edge.y / shape.h
    if (shape instanceof GenCircle) {
        x /= shape.w
        y /= shape.h
    } else if (shape instanceof GenDiamond) {
        x = Math.sign(x) / shape.w
        y = Math.sign(y) / shape.h
    } else if (Math.abs(x) >= Math.abs(y)) {
        x = Math.sign(x)
        y = 0
    } else {
        x = 0
        y = Math.sign(y)
    }

    const length = Math.hypot(x, y) || 1
    return rotatePoint(x / length, y / length, 0, 0, shape.angle)
}

function circleExit(x, y, dx, dy, radius) {
    const a = dx * dx + dy * dy
    const b = x * dx + y * dy
    const discriminant = b * b + a * (radius * radius - x * x - y * y)
    if (discriminant < 0) {
        return null
    }

    return (Math.sqrt(discriminant) - b) / a
}

function axisExit(position, velocity) {
    return velocity ? (Math.sign(velocity) - position) / velocity : Infinity
}

function ellipseGapExit(shape, offset, direction, rx, ry, exit) {
    const outline = Math.hypot(shape.w * direction.y, shape.h * direction.x) / 2
    if (!exit || offset <= outline) {
        return exit
    }

    const outer = Math.hypot(rx * direction.y, ry * direction.x)
    const fraction = clamp((outer - offset) / (outer - outline))
    return exit * fraction ** 2
}

function exitDistance(shape, px, py, direction, gap, length) {
    if (shape.rounded) {
        return roundedExit(shape, px, py, direction, gap)
    }

    if (shape instanceof GenDiamond) {
        return sharpDiamondExit(shape, px, py, direction, gap, length)
    }

    const rx = shape.w / 2 + gap, ry = shape.h / 2 + gap
    const x = px / rx, y = py / ry
    const dx = direction.x / rx, dy = direction.y / ry
    if (shape instanceof GenCircle) {
        const exit = Math.max(0, circleExit(x, y, dx, dy, 1) ?? 0)
        const offset = Math.abs(px * direction.y - py * direction.x)
        return ellipseGapExit(shape, offset, direction, rx, ry, exit)
    }

    const distance = Math.max(0, Math.min(axisExit(x, dx), axisExit(y, dy)))
    const endX = px + distance * direction.x
    const endY = py + distance * direction.y
    if (gap && Math.abs(endX) > shape.w / 2 && Math.abs(endY) > shape.h / 2) {
        const corner = {x: Math.sign(endX) * shape.w / 2, y: Math.sign(endY) * shape.h / 2}
        const u = px - corner.x, v = py - corner.y
        const t = circleExit(u, v, direction.x, direction.y, gap)
        if (t === null || (u + t * direction.x) * corner.x < 0 || (v + t * direction.y) * corner.y < 0) {
            return null
        }

        return t
    }

    return distance
}

function offsetFromCenter(target, offset) {
    const centerX = target.x + target.w / 2
    const centerY = target.y + target.h / 2
    return worldPoint(target, centerX + offset.x, centerY + offset.y)
}

function nearestEdge(target, x, y) {
    const edge = outlinePoint(target, x, y)
    const direction = normal(target, edge)
    const anchor = offsetFromCenter(target, edge)
    const gap = bindingGap(target)
    return {x: anchor.x + direction.x * gap, y: anchor.y + direction.y * gap, direction, target}
}

function outlineEndpoint(binding, point, other, {route, loopbackOnRight, sameTarget}) {
    if (!binding) {
        return point
    }

    const {target, mode} = binding
    if (route !== 'Straight' && (mode === 'inside' || (sameTarget && mode === 'auto'))) {
        return point
    }

    const focus = localPoint(target, point.x, point.y)
    const x = focus.x - target.x - target.w / 2
    const y = focus.y - target.y - target.h / 2
    if (route !== 'Straight' && mode === 'orbit') {
        return nearestEdge(target, x, y)
    }

    let dx = other.x - point.x, dy = other.y - point.y
    if (route === 'Loopback') {
        dx = loopbackOnRight ? 1 : 0
        dy = loopbackOnRight ? 0 : 1
    } else if (route === 'Elbow') {
        if (Math.abs(dx) >= Math.abs(dy)) {
            dy = 0
        } else {
            dx = 0
        }
    }

    if (route === 'Straight' && !target.rounded && !(target instanceof GenCircle || target instanceof GenDiamond)) {
        const intersection = rectangleIntersection(target, point, other, bindingGap(target))
        if (intersection) {
            return intersection
        }
    }

    const length = Math.hypot(dx, dy)
    const direction = length ? {x: dx / length, y: dy / length} : {x: 1, y: 0}
    const local = rotatePoint(direction.x, direction.y, 0, 0, -target.angle)
    const limit = route === 'Straight' ? length : Infinity
    const distance = exitDistance(target, x, y, local, bindingGap(target), limit)
    if (distance === null) {
        return {...nearestEdge(target, x, y), onNearestEdge: true}
    }

    if (route === 'Straight' && distance > length + 1e-10) {
        return point
    }

    return {x: point.x + direction.x * distance, y: point.y + direction.y * distance, direction, target}
}

function tipOverlapsSource(source, target, tip) {
    if (source.w * source.h >= 2 * target.w * target.h) {
        return false
    }

    const point = localPoint(source, tip.x, tip.y)
    const x = point.x - source.x - source.w / 2
    const y = point.y - source.y - source.h / 2
    const gap = bindingGap(source)
    if (Math.abs(x) > source.w / 2 + gap || Math.abs(y) > source.h / 2 + gap) {
        return false
    }

    if (source instanceof GenDiamond && !source.rounded) {
        return insideDiamondGap(source, x, y, gap)
    }

    const edge = outlinePoint(source, x, y)
    return radiusAt(source, 2 * x / source.w, 2 * y / source.h, edge) <= 1 || Math.hypot(x - edge.x, y - edge.y) <= gap
}

function stableRatio(ratio) {
    if (Math.abs(ratio - 0.5) < 0.0001) {
        return 0.5001
    }

    return ratio
}

function straightFocus(binding, point) {
    if (!binding) {
        return point
    }

    const {target, x, y} = binding
    return focusPoint({target, x: stableRatio(x), y: stableRatio(y)})
}

function straightEndpoint(point, other, intersection) {
    if (intersection.onNearestEdge) {
        return {x: intersection.x, y: intersection.y}
    }

    const x = point.x === other.x ? point.x : intersection.x
    const y = point.y === other.y ? point.y : intersection.y
    return {x, y}
}

export function resolveEndpoints({fromBinding, toBinding, route}, from, to) {
    const sameTarget = fromBinding && fromBinding.target === toBinding?.target
    if (route !== 'Straight') {
        const loopbackOnRight = Math.abs(to.y - from.y) > Math.abs(to.x - from.x)
        const options = {route, loopbackOnRight, sameTarget}
        const start = outlineEndpoint(fromBinding, from, to, options)
        const end = outlineEndpoint(toBinding, to, from, options)
        if (start.target && end.target && !sameTarget) {
            return {
                start: fitRouteEndpoint(start, end, bindingGap(start.target)),
                end: fitRouteEndpoint(end, start, bindingGap(end.target)),
                loopbackOnRight,
            }
        }

        return {start, end, loopbackOnRight}
    }

    if (sameTarget || (from.x === to.x && from.y === to.y) || (!fromBinding && !toBinding)) {
        return {start: from, end: to}
    }

    const first = straightFocus(fromBinding, from)
    const last = straightFocus(toBinding, to)
    const tail = outlineEndpoint(fromBinding, first, last, {route})
    const tip = outlineEndpoint(toBinding, last, first, {route})
    const short = Math.hypot(tip.x - tail.x, tip.y - tail.y) <= shortArrowLength
    const pinTail = fromBinding?.mode === 'inside' || (!toBinding && short)
    const pinTip = toBinding?.mode === 'inside' || short
        || (fromBinding && toBinding && tipOverlapsSource(fromBinding.target, toBinding.target, tip))

    const start = pinTail ? from : straightEndpoint(from, to, tail)
    const end = pinTip ? to : straightEndpoint(to, from, tip)
    return {start, end}
}

export function drawTarget(context, candidate) {
    if (!candidate) {
        return
    }

    const {binding, x, y, route, constrained} = candidate
    const {target} = binding
    const {w, h} = target
    const pixel = 100 / config.zoom.value
    const path = target.outlinePath()
    context.save()
    context.lineJoin = 'round'
    context.setLineDash([])
    context.lineWidth = Math.min(4, Math.max(2.5, target.border)) * Math.min(4, pixel)
    context.strokeStyle = '#6abdfc'
    withRotation(context, target, () => context.stroke(path))

    const local = localPoint(target, x, y)
    const dx = local.x - target.x - w / 2, dy = local.y - target.y - h / 2
    const straight = route === 'Straight'
    const showMidpoints = straight ? radiusAt(target, 2 * dx / w, 2 * dy / h) > 1 : binding.mode !== 'inside'
    if (!constrained && showMidpoints) {
        let points = midpoints(target, straight)
        if (straight) {
            const previewRange = 2 * (bindingRange() + target.border / 2)
            const closest = closestMidpoint(points, dx, dy, previewRange)
            points = closest ? [closest] : []
        }

        for (const p of points) {
            const mid = offsetFromCenter(target, p)
            const snapped = binding.x === 0.5 + p.x / w && binding.y === 0.5 + p.y / h
            context.fillStyle = snapped ? '#6abdfc' : '#41414199'
            context.beginPath()
            context.arc(mid.x, mid.y, 4 * pixel, 0, Math.PI * 2)
            context.fill()
        }
    }

    context.restore()
}
