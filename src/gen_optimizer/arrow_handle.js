import {config} from '../config/config'
import {focusPoint, radiusAt} from './connector'
import GenDragger from './gen_dragger'

export default class ArrowHandle extends GenDragger {
    constructor(arrow, end, focus) {
        const tip = () => ({x: arrow[end + 'X'], y: arrow[end + 'Y']})
        const position = () => {
            if (!focus) {
                return tip()
            }

            const binding = arrow[end + 'Binding']
            if (arrow.route !== 'Straight' || binding?.mode !== 'orbit'
                || radiusAt(binding.target, 2 * binding.x - 1, 2 * binding.y - 1) >= 1 - 1e-9
                || (arrow.dragHandle?.end === end && !arrow.dragHandle.focus)) {
                return null
            }

            const point = focusPoint(binding)
            const {x, y} = tip()
            const distance = Math.hypot(point.x - x, point.y - y)
            return distance >= this.radius ? point : null
        }

        const start = (px, py) => {
            const point = position()
            arrow.dragHandle = this
            let moved = false
            return (x, y, constrained, fixed, skip) => {
                if (!moved && x === px && y === py) {
                    return false
                }

                moved = true
                arrow.dragEndpoint(end, point.x + x - px, point.y + y - py, {skip, fixed, constrained, focus})
            }
        }

        super(position, start, 'pointer')
        this.arrow = arrow
        this.end = end
        this.focus = focus
        this.tip = tip
    }

    get radius() {
        return 1000 / config.zoom.value
    }

    draw(context) {
        const point = this.position()
        if (!point) {
            return
        }

        const {x, y} = point
        const pixel = 100 / config.zoom.value
        context.save()
        context.strokeStyle = this.focus ? '#8683e299' : '#8683e2'
        context.lineWidth = pixel
        if (this.focus) {
            const tip = this.tip()
            context.setLineDash([4 * pixel, 4 * pixel])
            context.beginPath()
            context.moveTo(x, y)
            context.lineTo(tip.x, tip.y)
            context.stroke()
            context.setLineDash([])
        }

        if (this.hovered) {
            context.fillStyle = '#8683e242'
            context.beginPath()
            context.arc(x, y, 10 * pixel, 0, 2 * Math.PI)
            context.fill()
        }

        const activeFocus = this.focus && (this.hovered || this.arrow.dragHandle === this)
        context.fillStyle = activeFocus ? '#8683e2' : '#ffffffe6'
        context.beginPath()
        context.arc(x, y, (this.focus ? 4.4 : 5) * pixel, 0, 2 * Math.PI)
        context.fill()
        context.stroke()
        context.restore()
    }
}
