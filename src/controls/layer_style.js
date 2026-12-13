import {textAlignment} from '../gen_optimizer/gen_text'

export const styleProperties = {shapeColor: 'color', shapeFill: 'fill', shapeBorder: 'border', pattern: 'pattern', opacity: 'opacity'}
const properties = [...Object.values(styleProperties), 'rounded']

export function copyStyle(shape) {
    const style = {}
    for (const key of properties) {
        if (shape[key] != null) {
            style[key] = shape[key]
        }
    }

    const text = shape.isText ? shape : shape.label
    if (text) {
        style.text = {font: text.font, color: text.color, textAlign: textAlignment(text)}
        if (shape.label && !shape.segments) {
            style.text.verticalAlign = text.verticalAlign ?? 'middle'
        }
    }

    return style
}

export function pasteStyle(shape, style) {
    for (const key of properties) {
        if (style[key] == null || shape[key] == null) {
            continue
        }

        if (key === 'border' || key === 'opacity') {
            const field = key === 'border' ? 'config.shapeBorder' : 'config.opacity'
            if (style[key] < shape.constructor.configAttribute()[field].min) {
                continue
            }
        }

        shape[key] = style[key]
    }

    const text = shape.isText ? shape : shape.label
    if (text && style.text) {
        const {font, color, textAlign, verticalAlign} = style.text
        text.font = font
        text.color = color
        if (textAlignment(text) !== textAlign) {
            text.textAlign = textAlign
        }

        if (shape.label && !shape.segments && verticalAlign && (text.verticalAlign ?? 'middle') !== verticalAlign) {
            text.verticalAlign = verticalAlign
        }
    }
}
