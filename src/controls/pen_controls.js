import GenControls from "../gen_optimizer/gen_controls"
import {parseBoolean} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenPoint from "../gen_optimizer/gen_point"

export default class PenControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.optimizer.resgisterMouse((event, action) => {
            if (!parseBoolean(config.penEnabled.value)) {
                return
            }

            if (action === 'down' || action === 'move' || action === 'up') {
                this.panel.points.push(GenPoint.new(scene, event.offsetX, event.offsetY, action))
            }
        })
    }

    draw() {
        const {context} = this
        let previous
        context.save()
        context.lineCap = 'round'
        context.lineJoin = 'round'
        for (const point of this.panel.points) {
            if (point.status === 'down') {
                if (point.lineWidth <= 0) {
                    previous = null
                    continue
                }

                context.beginPath()
                context.arc(point.x, point.y, point.lineWidth / 2, 0, 2 * Math.PI)
                context.fillStyle = point.color
                context.fill()
                context.beginPath()
                context.moveTo(point.x, point.y)
                context.strokeStyle = point.color
                context.lineWidth = point.lineWidth
            } else if (!previous) {
                continue
            } else if (point.status === 'up') {
                context.quadraticCurveTo(previous.x, previous.y, point.x, point.y)
                context.stroke()
            } else {
                context.quadraticCurveTo(previous.x, previous.y, (previous.x + point.x) / 2, (previous.y + point.y) / 2)
            }

            previous = point
        }

        if (previous && previous.status !== 'up') {
            context.lineTo(previous.x, previous.y)
            context.stroke()
        }

        context.restore()
    }
}
