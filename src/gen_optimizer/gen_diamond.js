import {innerLabelBox} from './shape_label'
import GenRect from './gen_rect'

export default class GenDiamond extends GenRect {
    labelBox() {
        return innerLabelBox(this, 0.5)
    }

    pointInFrame(x, y) {
        if (this.rounded) {
            return super.pointInFrame(x, y)
        }

        const dx = (x - this.x) * 2 / this.w - 1
        const dy = (y - this.y) * 2 / this.h - 1
        return Math.abs(dx) + Math.abs(dy) <= 1
    }

    outline(context, inset) {
        const {x, y, w, h} = this
        context.lineJoin = 'round'
        if (this.rounded) {
            const cx = x + w / 2, cy = y + h / 2
            const dx = (w / 2 - inset) / 4
            const dy = (h / 2 - inset) / 4
            const right = x + w - inset, bottom = y + h - inset
            const left = x + inset, top = y + inset
            context.moveTo(cx + dx, top + dy)
            context.lineTo(right - dx, cy - dy)
            context.bezierCurveTo(right, cy, right, cy, right - dx, cy + dy)
            context.lineTo(cx + dx, bottom - dy)
            context.bezierCurveTo(cx, bottom, cx, bottom, cx - dx, bottom - dy)
            context.lineTo(left + dx, cy + dy)
            context.bezierCurveTo(left, cy, left, cy, left + dx, cy - dy)
            context.lineTo(cx - dx, top + dy)
            context.bezierCurveTo(cx, top, cx, top, cx + dx, top + dy)
            context.closePath()
            return
        }

        context.moveTo(x + w / 2, y + inset)
        context.lineTo(x + w - inset, y + h / 2)
        context.lineTo(x + w / 2, y + h - inset)
        context.lineTo(x + inset, y + h / 2)
        context.closePath()
    }
}
