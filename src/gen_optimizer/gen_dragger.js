import {config} from '../config/config'

export default class GenDragger {
    constructor(position, startDrag, cursor = 'crosshair') {
        this.position = position
        this.startDrag = startDrag
        this.getCursor = typeof cursor === 'function' ? cursor : () => cursor
    }

    get cursor() {
        return this.getCursor()
    }

    get radius() {
        return 600 / config.zoom.value
    }

    contains(x, y) {
        const center = this.position()
        return Math.hypot(x - center.x, y - center.y) <= this.radius
    }

    draw(context) {
        const {x, y} = this.position()
        context.save()
        context.beginPath()
        const side = 800 / config.zoom.value
        context.roundRect(x - side / 2, y - side / 2, side, side, side / 5)
        context.fillStyle = 'white'
        context.lineWidth = 120 / config.zoom.value
        context.strokeStyle = '#245dd1'
        context.fill()
        context.stroke()
        context.restore()
    }
}
