import {innerLabelBox} from './shape_label'
import GenRect from './gen_rect'

export default class GenDiamond extends GenRect {
    labelBox() {
        return innerLabelBox(this, 0.5)
    }

    pointInFrame(x, y) {
        const dx = Math.abs((x - this.x) * 2 / this.w - 1)
        const dy = Math.abs((y - this.y) * 2 / this.h - 1)
        return dx + dy <= 1
    }

    outline(context, inset) {
        const {x, y, w, h} = this
        context.lineJoin = 'round'
        context.moveTo(x + w / 2, y + inset)
        context.lineTo(x + w - inset, y + h / 2)
        context.lineTo(x + w / 2, y + h - inset)
        context.lineTo(x + inset, y + h / 2)
        context.closePath()
    }
}
