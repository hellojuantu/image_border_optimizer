import {newId} from './gen_utils'
import {drawLabel, innerLabelBox} from './shape_label'
import GenBox from './gen_box'
import {config} from '../config/config'
import {applyStroke, strokeFields} from './stroke'

export default class GenRect extends GenBox {
    static hasEdges = true

    constructor(scene, x, y) {
        super(scene, x, y)
        if (this.constructor.hasEdges) {
            this.rounded = config.rounded.value
        }

        this.nodeId = newId()
        this.fill = config.shapeFill.value
        this.pattern = config.pattern.value
        this.opacity = config.opacity.value
    }

    static configAttribute() {
        return strokeFields(true, this.hasEdges)
    }

    selected() {
        if (this.constructor.hasEdges) {
            config.rounded.value = this.rounded
        }

        config.pattern.value = this.pattern
        config.opacity.value = this.opacity
        return super.selected()
    }

    labelBox() {
        return innerLabelBox(this)
    }

    get cornerRadius() {
        return Math.min(32, this.w / 4, this.h / 4)
    }

    get outerRadius() {
        return this.cornerRadius + (this.tiny ? 0 : this.border / 2)
    }

    pointInFrame(x, y) {
        if (!this.rounded) {
            return super.pointInFrame(x, y)
        }

        const radius = this.outerRadius
        const dx = Math.max(0, this.x + radius - x, x - this.x - this.w + radius)
        const dy = Math.max(0, this.y + radius - y, y - this.y - this.h + radius)
        return Math.hypot(dx, dy) <= radius
    }

    outline(context, inset) {
        if (this.rounded) {
            context.roundRect(this.x + inset, this.y + inset, this.w - inset * 2, this.h - inset * 2, this.cornerRadius)
            return
        }

        context.rect(this.x + inset, this.y + inset, this.w - inset * 2, this.h - inset * 2)
    }

    get tiny() {
        return Math.min(this.w, this.h) <= 2 * this.border
    }

    get paintFill() {
        const coveredByStroke = this.tiny && this.color !== 'transparent'
        return coveredByStroke ? this.color : this.fill
    }

    get hollow() {
        return this.fill === 'none' && !this.label && !this.tiny
    }

    outlinePath() {
        const path = new Path2D()
        this.outline(path, this.tiny ? 0 : this.border / 2)
        return path
    }

    inSelectionBox(x, y) {
        return super.pointInFrame(x, y)
    }

    pointInShapeFrame(x, y, {includeInterior = false} = {}) {
        if (includeInterior || this.tiny) {
            return this.pointInFrame(x, y)
        }

        const radius = Math.max(this.border / 2 + 0.1, 6.8 / (config.zoom.value / 100))
        if (x < this.x - radius || x > this.x + this.w + radius || y < this.y - radius || y > this.y + this.h + radius) {
            return false
        }

        if (!this.hollow && this.pointInFrame(x, y)) {
            return true
        }

        const {context} = this
        context.save()
        context.resetTransform()
        context.lineWidth = 2 * radius
        context.lineJoin = 'round'
        const hit = context.isPointInStroke(this.outlinePath(), x, y)
        context.restore()
        return hit
    }

    draw(context = this.context) {
        if (this.w <= 0 || this.h <= 0) {
            return
        }

        const {tiny, paintFill} = this
        context.save()
        applyStroke(context, this)
        context.beginPath()
        this.outline(context, tiny ? 0 : this.border / 2)
        if (paintFill !== 'none') {
            context.fillStyle = paintFill
            context.fill()
        }

        if (!tiny && this.border > 0) {
            context.stroke()
        }

        context.restore()
        drawLabel(this, context)
    }
}
