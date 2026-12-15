import {innerLabelBox} from './shape_label'
import GenRect from './gen_rect'

const tipFraction = 1 / 4

export default class GenDiamond extends GenRect {
    labelBox() {
        return innerLabelBox(this, 0.5)
    }

    roundedSupport(nx, ny, gap) {
        const inset = this.outlineInset
        const rx = this.w / 2 - inset, ry = this.h / 2 - inset
        const u = Math.abs(rx * nx)
        const v = Math.abs(ry * ny)
        const sum = Math.sqrt(u + v)
        const difference = Math.sqrt(Math.abs(u - v))
        const t = sum / (sum + difference)
        const major = 1 - tipFraction * (t ** 3 + (1 - t) ** 3)
        const minor = tipFraction * (t ** 3 - (1 - t) ** 3)
        const x = Math.sign(nx) * rx * (u >= v ? major : minor)
        const y = Math.sign(ny) * ry * (u >= v ? minor : major)
        return {x: x + (inset + gap) * nx, y: y + (inset + gap) * ny}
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
            const dx = (w / 2 - inset) * tipFraction
            const dy = (h / 2 - inset) * tipFraction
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
