import GenLine from "./gen_line"

export default class GenArrow extends GenLine {
    path() {
        const path = super.path()
        const {fromX, fromY, toX, toY} = this
        const angle = Math.atan2(fromY - toY, fromX - toX)
        const spread = 40 * Math.PI / 180
        const length = this.border * 3
        path.moveTo(toX + length * Math.cos(angle + spread), toY + length * Math.sin(angle + spread))
        path.lineTo(toX, toY)
        path.lineTo(toX + length * Math.cos(angle - spread), toY + length * Math.sin(angle - spread))
        return path
    }
}
