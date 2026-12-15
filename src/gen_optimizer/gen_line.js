import {applyStroke, strokeFields} from './stroke'
import {withinBoardLimits} from './geometry_limits'
import GenShape from './gen_shape'
import {config} from '../config/config'
import GenDragger from './gen_dragger'

export function hasDistinctEndpoints({fromX, fromY, toX, toY}) {
    return fromX !== toX || fromY !== toY
}

export function snapAngle(x, y, nx, ny) {
    const dx = nx - x
    const dy = ny - y
    const increment = Math.PI / 12
    const steps = Math.round(Math.atan2(dy, dx) / increment)
    if (steps % 12 === 0) {
        return [nx, y]
    }

    if (steps % 6 === 0) {
        return [x, ny]
    }

    const cos = Math.cos(steps * increment)
    const sin = Math.sin(steps * increment)
    const projection = dx * cos + dy * sin
    return [x + projection * cos, y + projection * sin]
}

export default class GenLine extends GenShape {
    constructor(scene, fromX, fromY, toX = fromX, toY = fromY) {
        super(scene)
        this.fromX = fromX
        this.fromY = fromY
        this.toX = toX
        this.toY = toY
        this.color = config.shapeColor.value
        this.border = config.shapeBorder.value
        this.opacity = config.opacity.value
        this.pattern = config.pattern.value
        this.update()
    }

    static configAttribute() {
        return strokeFields()
    }

    selected() {
        config.opacity.value = this.opacity
        config.pattern.value = this.pattern
        config.shapeBorder.value = this.border
        config.shapeColor.value = this.color
        return this.constructor.configAttribute()
    }

    moveTo(x, y, moving) {
        this.translate(x - this.x, y - this.y, this, moving)
    }

    translate(dx, dy, original) {
        this.fromX = original.fromX + dx
        this.fromY = original.fromY + dy
        this.toX = original.toX + dx
        this.toY = original.toY + dy
        this.update()
    }

    creating(x, y, modifiers) {
        if (!withinBoardLimits(this.fromX, this.fromY) || !withinBoardLimits(x, y)) {
            return false
        }

        this.setEndpoint('to', x, y, modifiers)
    }

    setEndpoint(end, x, y) {
        this[end + 'X'] = x
        this[end + 'Y'] = y
    }

    anchorPoint(end) {
        return {x: this[end + 'X'], y: this[end + 'Y']}
    }

    dragEndpoint(end, x, y, modifiers) {
        if (modifiers.constrained && !modifiers.focus) {
            const opposite = end === 'to' ? 'from' : 'to'
            const anchor = this.anchorPoint(opposite)
            const point = snapAngle(anchor.x, anchor.y, x, y)
            x = point[0]
            y = point[1]
        }

        if (!withinBoardLimits(x, y)) {
            return false
        }

        this.setEndpoint(end, x, y, modifiers)
    }

    setupDraggers() {
        for (const end of ['from', 'to']) {
            const position = () => this.anchorPoint(end)
            const start = (px, py) => {
                const point = position()
                return (x, y, shift) => this.dragEndpoint(end, point.x + (x - px), point.y + (y - py), {constrained: shift})
            }

            this.draggers.push(new GenDragger(position, start))
        }
    }

    get hasPreview() {
        return hasDistinctEndpoints(this)
    }

    checkStatus() {
        if (!this.hasPreview) {
            this.deleted()
        }
    }

    update() {
        this.x = this.fromX - this.border / 2
        this.y = this.fromY - this.border / 2
    }

    segments() {
        return [[this.fromX, this.fromY, this.toX, this.toY]]
    }

    path(segments = this.segments(), path = new Path2D()) {
        let endX
        let endY
        for (const [x1, y1, x2, y2] of segments) {
            if (x1 !== endX || y1 !== endY) {
                path.moveTo(x1, y1)
            }

            path.lineTo(x2, y2)
            endX = x2
            endY = y2
        }

        return path
    }

    applyLineStroke(context) {
        applyStroke(context, this)
        context.lineCap = 'round'
        context.lineJoin = 'round'
    }

    pointInShapeFrame(x, y, options) {
        const {context} = this
        const segments = this.segments()
        context.save()
        context.resetTransform()
        this.applyLineStroke(context, segments)
        context.setLineDash([])
        context.lineWidth = 2 * this.hitRadius(options)
        const hit = context.isPointInStroke(this.path(segments), x, y)
        context.restore()
        return hit
    }

    draw(context = this.context) {
        context.save()
        this.applyLineStroke(context)
        context.stroke(this.path())
        context.restore()
    }
}
