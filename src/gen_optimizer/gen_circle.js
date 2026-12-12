import {innerLabelBox} from './shape_label'
import GenRect from './gen_rect'
import {config} from '../config/config'
import {strokeFields} from './stroke'

export default class GenCircle extends GenRect {
    static configAttribute() {
        return {
            ...strokeFields(true),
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

    labelBox() {
        return innerLabelBox(this, Math.SQRT1_2)
    }

    pointInFrame(x, y) {
        if (!this.w || !this.h) {
            return false
        }

        const dx = (x - this.x) * 2 / this.w - 1
        const dy = (y - this.y) * 2 / this.h - 1
        return dx * dx + dy * dy <= 1
    }

    outline(context, inset) {
        const {x, y, w, h} = this
        context.ellipse(x + w / 2, y + h / 2, w / 2 - inset, h / 2 - inset, 0, 0, Math.PI * 2)
    }
}
