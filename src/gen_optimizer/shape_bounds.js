import GenCircle from './gen_circle'
import GenDiamond from './gen_diamond'
import GenRect from './gen_rect'
import {roundedExtent} from './rounded_outline'

export function worldBounds(shape) {
    const {x, y, w, h, border, angle} = shape
    const cos = Math.abs(Math.cos(angle))
    const sin = Math.abs(Math.sin(angle))
    const stroke = shape.tiny ? 0 : border
    function extent(u, v) {
        if (shape instanceof GenCircle) {
            return Math.hypot((w - stroke) * u, (h - stroke) * v) + stroke
        }

        if (shape instanceof GenRect && shape.rounded) {
            return 2 * roundedExtent(shape, u, v)
        }

        if (shape instanceof GenDiamond) {
            return Math.max((w - stroke) * u, (h - stroke) * v) + stroke
        }

        return w * u + h * v
    }

    const width = extent(cos, sin)
    const height = extent(sin, cos)
    return {x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height}
}
