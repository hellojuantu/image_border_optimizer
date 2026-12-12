import GenRect from '../gen_optimizer/gen_rect'
import GenCircle from '../gen_optimizer/gen_circle'
import GenText from '../gen_optimizer/gen_text'
import GenImage from '../gen_optimizer/gen_image'
import GenLine from '../gen_optimizer/gen_line'
import GenArrow from '../gen_optimizer/gen_arrow'

export const layers = {
    rect: {name: 'Rectangle', type: GenRect},
    circle: {name: 'Ellipse', type: GenCircle},
    text: {name: 'Text', type: GenText},
    image: {name: 'Image', type: GenImage},
    line: {name: 'Line', type: GenLine},
    arrow: {name: 'Arrow', type: GenArrow},
}

const ids = new Map(Object.entries(layers).map(([id, layer]) => [layer.type, id]))

export function layerId(shape) {
    return ids.get(shape.constructor)
}
