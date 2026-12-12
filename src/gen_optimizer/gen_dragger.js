export default class GenDragger {
    constructor(position, startDrag, cursor = 'crosshair') {
        this.position = position
        this.startDrag = startDrag
        this.cursor = cursor
        this.radius = 6
    }

    contains(x, y) {
        const center = this.position()
        return Math.hypot(x - center.x, y - center.y) <= this.radius
    }

    draw(context) {
        const {x, y} = this.position()
        context.save()
        context.beginPath()
        context.arc(x, y, this.radius, 0, 2 * Math.PI)
        context.fillStyle = '#3872c5'
        context.lineWidth = 2
        context.strokeStyle = 'white'
        context.fill()
        context.stroke()
        context.restore()
    }
}
