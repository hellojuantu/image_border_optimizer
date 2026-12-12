import GenBox from "./gen_box"
import {config} from "../config/config"
import {parseBoolean} from "./gen_utils"

export default class GenCircle extends GenBox {
    constructor(scene, x, y) {
        super(scene, x, y)
        this.fill = parseBoolean(config.shapeFill.value)
    }

    static configAttribute() {
        return {
            "config.shapeBorder": config.shapeBorder,
            "config.shapeColor": config.shapeColor,
            "config.shapeFill": config.shapeFill,
            "config.shapeRadiusX": config.shapeRadiusX,
            "config.shapeRadiusY": config.shapeRadiusY,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    selected() {
        config.shapeRadiusX.value = this.w / 2
        config.shapeRadiusY.value = this.h / 2
        return super.selected()
    }

    pointInFrame(x, y) {
        if (!this.w || !this.h) {
            return false
        }

        const dx = (x - this.x) * 2 / this.w - 1
        const dy = (y - this.y) * 2 / this.h - 1
        return dx * dx + dy * dy <= 1
    }

    draw(context = this.context) {
        const {x, y, w, h, border} = this
        if (w <= 0 || h <= 0) {
            return
        }

        const filled = this.fill || w <= 2 * border || h <= 2 * border
        const inset = filled ? 0 : border / 2
        context.save()
        context.beginPath()
        context.ellipse(x + w / 2, y + h / 2, w / 2 - inset, h / 2 - inset, 0, 0, Math.PI * 2)
        if (filled) {
            context.fillStyle = this.color
            context.fill()
        } else {
            context.strokeStyle = this.color
            context.lineWidth = border
            context.stroke()
        }

        context.restore()
    }
}
