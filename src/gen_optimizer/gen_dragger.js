import {config} from '../config/config'

export function nearestHandle(handles, x, y) {
    let nearest
    let distance = Infinity
    for (const handle of handles) {
        const next = handle.distanceTo(x, y)
        if (next <= handle.radius && next < distance) {
            nearest = handle
            distance = next
        }
    }

    return nearest
}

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

    distanceTo(x, y) {
        const center = this.position()
        return center ? Math.hypot(x - center.x, y - center.y) : Infinity
    }

    contains(x, y) {
        return this.distanceTo(x, y) <= this.radius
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
