import {config} from '../config/config'

export function strokeFields(closed = false, edges = false) {
    return {
        'config.shapeColor': config.shapeColor,
        ...(closed && {'config.shapeFill': config.shapeFill}),
        'config.shapeBorder': config.shapeBorder,
        'config.pattern': config.pattern,
        ...(edges && {'config.rounded': config.rounded}),
        'config.opacity': config.opacity,
    }
}

export function strokeDash({pattern, border}) {
    if (pattern === 'Dashed') {
        return [border * 4, border * 3]
    }

    return pattern === 'Dotted' ? [0, border * 2.5] : null
}

export function applyStroke(context, shape) {
    const {color, border, pattern, opacity} = shape
    context.strokeStyle = color
    context.lineWidth = border
    context.globalAlpha *= opacity / 100
    const dash = strokeDash(shape)
    if (dash) {
        context.setLineDash(dash)
    }

    if (pattern === 'Dotted') {
        context.lineCap = 'round'
    }
}
