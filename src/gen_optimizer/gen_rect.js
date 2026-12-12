import {newId} from './gen_utils'
import {drawLabel, innerLabelBox} from './shape_label'
import GenBox from './gen_box'
import {config} from '../config/config'
import {applyStroke, strokeFields} from './stroke'

export default class GenRect extends GenBox {
    constructor(scene, x, y) {
        super(scene, x, y)
        this.nodeId = newId()
        this.fill = config.shapeFill.value
        this.pattern = config.pattern.value
        this.opacity = config.opacity.value
    }

    static configAttribute() {
        return {
            ...strokeFields(true),
            'config.shapeWidth': config.shapeWidth,
            'config.shapeHeight': config.shapeHeight,
            'config.shapeX': config.shapeX,
            'config.shapeY': config.shapeY,
        }
    }

    selected() {
        config.pattern.value = this.pattern
        config.opacity.value = this.opacity
        return super.selected()
    }

    labelBox() {
        return innerLabelBox(this)
    }

    outline(context, inset) {
        context.rect(this.x + inset, this.y + inset, this.w - inset * 2, this.h - inset * 2)
    }

    draw(context = this.context) {
        if (this.w <= 0 || this.h <= 0) {
            return
        }

        const tiny = Math.min(this.w, this.h) <= 2 * this.border
        context.save()
        applyStroke(context, this)
        context.beginPath()
        this.outline(context, tiny ? 0 : this.border / 2)
        if (this.fill !== 'none' || tiny) {
            context.fillStyle = tiny ? this.color : this.fill
            context.fill()
        }

        if (!tiny && this.border > 0) {
            context.stroke()
        }

        context.restore()
        drawLabel(this, context)
    }
}
