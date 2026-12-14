import GenDiamond from '../gen_optimizer/gen_diamond'
import GenStroke from '../gen_optimizer/gen_stroke'
import GenRect from '../gen_optimizer/gen_rect'
import GenCircle from '../gen_optimizer/gen_circle'
import GenText from '../gen_optimizer/gen_text'
import GenImage from '../gen_optimizer/gen_image'
import GenLine from '../gen_optimizer/gen_line'
import GenArrow from '../gen_optimizer/gen_arrow'

export const layers = {
    diamond: {name: 'Diamond', type: GenDiamond},
    pen: {name: 'Pen stroke', type: GenStroke},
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

export function layerText(shape) {
    return shape.isText ? shape.text : shape.label?.text
}

export function layerName(shape) {
    const content = shape instanceof GenImage ? shape.image.dataset.name : layerText(shape)
    return content || layers[layerId(shape)].name
}
