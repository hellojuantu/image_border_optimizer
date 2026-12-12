import GenLine from "./gen_line"

export default class GenArrow extends GenLine {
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
