import {roundedEdge} from './rounded_outline'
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
        const side = Math.min(this.w, this.h) - 2 * this.outlineInset
        return Math.min(32, side / 4)
    }

    roundedSupport(nx, ny, gap) {
        const inset = this.outlineInset
        const radius = this.cornerRadius
        const t = Math.abs(nx) / (Math.abs(nx) + Math.abs(ny))
        const dx = this.w / 2 - inset - radius * (1 - t) ** 2
        const dy = this.h / 2 - inset - radius * t ** 2
        return {
            x: Math.sign(nx) * dx + (inset + gap) * nx,
            y: Math.sign(ny) * dy + (inset + gap) * ny,
        }
    }

    edgeAt(x, y) {
        const dx = x - this.x - this.w / 2, dy = y - this.y - this.h / 2
        return roundedEdge(this, dx, dy)
    }

    pointInFrame(x, y) {
        if (!this.rounded) {
            return super.pointInFrame(x, y)
        }

        return this.edgeAt(x, y).distance <= 0
    }

    outline(context, inset) {
        if (this.rounded) {
            const r = this.cornerRadius
            const left = this.x + inset
            const right = this.x + this.w - inset
            const top = this.y + inset
            const bottom = this.y + this.h - inset
            context.moveTo(left + r, top)
            context.lineTo(right - r, top)
            context.quadraticCurveTo(right, top, right, top + r)
            context.lineTo(right, bottom - r)
            context.quadraticCurveTo(right, bottom, right - r, bottom)
            context.lineTo(left + r, bottom)
            context.quadraticCurveTo(left, bottom, left, bottom - r)
            context.lineTo(left, top + r)
            context.quadraticCurveTo(left, top, left + r, top)
            context.closePath()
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
        const margin = this.hitRadius() - this.outlineInset
        return x >= this.x - margin && x <= this.x + this.w + margin
            && y >= this.y - margin && y <= this.y + this.h + margin
    }

    pointInShapeFrame(x, y, options = {}) {
        if (options.includeInterior) {
            return this.pointInFrame(x, y)
        }

        const radius = this.hitRadius(options)
        if (x < this.x - radius || x > this.x + this.w + radius || y < this.y - radius || y > this.y + this.h + radius) {
            return false
        }

        if (this.rounded) {
            const edge = this.edgeAt(x, y)
            const distance = edge.distance + this.outlineInset
            return distance <= radius && (!this.hollow || distance >= -radius)
        }

        const path = this.outlinePath()
        const {context} = this
        context.save()
        context.resetTransform()
        context.lineWidth = 2 * radius
        context.lineJoin = 'round'
        const hit = (!this.hollow && context.isPointInPath(path, x, y)) || context.isPointInStroke(path, x, y)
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
