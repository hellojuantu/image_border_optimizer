import GenRect from './gen_rect'

export default class GenDiamond extends GenRect {
    pointInFrame(x, y) {
        const dx = Math.abs((x - this.x) * 2 / this.w - 1)
        const dy = Math.abs((y - this.y) * 2 / this.h - 1)
        return dx + dy <= 1
    }

    draw(context = this.context) {
        const {x, y, w, h, border, color} = this
        const filled = this.fill || Math.min(w, h) <= 2 * border
        const inset = filled ? 0 : border / 2
        context.save()
        context.beginPath()
        context.moveTo(x + w / 2, y + inset)
        context.lineTo(x + w - inset, y + h / 2)
        context.lineTo(x + w / 2, y + h - inset)
        context.lineTo(x + inset, y + h / 2)
        context.closePath()
        if (filled) {
            context.fillStyle = color
            context.fill()
        } else if (border > 0) {
            context.strokeStyle = color
            context.lineWidth = border
            context.lineJoin = 'round'
            context.stroke()
        }

        context.restore()
    }
}
