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
        const side = Math.min(this.w, this.h)
        return Math.min(32, side / 4, side / 2 - this.outlineInset)
    }

    get outerRadius() {
        return this.cornerRadius + this.outlineInset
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
        const patterned = this.pattern !== 'Solid' && this.color !== 'transparent'
        return Math.min(this.w, this.h) <= (patterned ? this.border : 2 * this.border)
    }

    get outlineInset() {
        return this.tiny ? 0 : this.border / 2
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
        this.outline(path, this.outlineInset)
        return path
    }

    inSelectionBox(x, y) {
        return super.pointInFrame(x, y)
    }

    pointInShapeFrame(x, y, {includeInterior = false} = {}) {
        if (includeInterior) {
            return this.pointInFrame(x, y)
        }

        const pixel = 100 / config.zoom.value
        const radius = Math.max(this.outlineInset + 0.1, 7.1 * pixel)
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
        const squareCorner = this.constructor === GenRect && !this.rounded && this.inSelectionBox(x, y)
        context.lineJoin = squareCorner ? 'miter' : 'round'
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
        this.outline(context, this.outlineInset)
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
