import {drawLabel, labelBackdrop, labelLayout} from './shape_label'
import GenLine from "./gen_line"

export default class GenArrow extends GenLine {
    labelBox() {
        const {fromX, fromY, toX, toY} = this
        const length = Math.hypot(toX - fromX, toY - fromY)
        const w = Math.max(100, Math.min(260, length * 0.7))
        const h = 100
        return {x: (fromX + toX - w) / 2, y: (fromY + toY - h) / 2, w, h}
    }

    labelBounds() {
        return this.label && labelBackdrop(labelLayout(this, this.label))
    }

    pointInShapeFrame(x, y) {
        const box = this.labelBounds()
        return (box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h)
            || super.pointInShapeFrame(x, y)
    }

    draw(context = this.context) {
        super.draw(context)
        drawLabel(this, context, true)
    }

    segments() {
        const {fromX, fromY, toX, toY} = this
        const angle = Math.atan2(fromY - toY, fromX - toX)
        const spread = 40 * Math.PI / 180
        const length = this.border * 3
        return [
            ...super.segments(),
            [toX + length * Math.cos(angle + spread), toY + length * Math.sin(angle + spread), toX, toY],
            [toX, toY, toX + length * Math.cos(angle - spread), toY + length * Math.sin(angle - spread)],
        ]
    }
}
