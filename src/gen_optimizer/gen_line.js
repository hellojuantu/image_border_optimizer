import {applyStroke, strokeFields} from './stroke'
import GenShape from "./gen_shape"
import {config} from "../config/config"
import GenDragger from "./gen_dragger"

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
        return {
            ...strokeFields(),
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    selected() {
        config.opacity.value = this.opacity
        config.pattern.value = this.pattern
        config.shapeBorder.value = this.border
        config.shapeColor.value = this.color
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        return this.constructor.configAttribute()
    }

    moveTo(x, y) {
        const dx = x - this.x
        const dy = y - this.y
        this.fromX += dx
        this.fromY += dy
        this.toX += dx
        this.toY += dy
        this.update()
    }

    creating(x, y, skipBinding) {
        this.setEndpoint('to', x, y, skipBinding)
    }

    setEndpoint(end, x, y) {
        this[end + 'X'] = x
        this[end + 'Y'] = y
    }

    setupDraggers() {
        for (const end of ['from', 'to']) {
            const position = () => ({x: this[end + 'X'], y: this[end + 'Y']})
            const start = () => (x, y, shift, alt, skipBinding) => this.setEndpoint(end, x, y, skipBinding)
            this.draggers.push(new GenDragger(position, start))
        }
    }

    checkStatus() {
        if (this.fromX === this.toX && this.fromY === this.toY) {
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

    path(segments = this.segments()) {
        const path = new Path2D()
        let endX, endY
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

    pointInShapeFrame(x, y) {
        const {context} = this
        context.save()
        context.resetTransform()
        context.lineWidth = Math.max(this.border, 800 / config.zoom.value)
        const hit = context.isPointInStroke(this.path(), x, y)
        context.restore()
        return hit
    }

    draw(context = this.context) {
        context.save()
        applyStroke(context, this)
        context.stroke(this.path())
        context.restore()
    }
}
