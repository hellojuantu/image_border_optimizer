import {config} from '../config/config'

export function strokeFields(closed = false) {
    return {
        'config.shapeColor': config.shapeColor,
        ...(closed && {'config.shapeFill': config.shapeFill}),
        'config.shapeBorder': config.shapeBorder,
        'config.pattern': config.pattern,
        'config.opacity': config.opacity,
    }
}

export function applyStroke(context, shape) {
    const {color, border, pattern, opacity} = shape
    context.strokeStyle = color
    context.lineWidth = border
    context.globalAlpha *= opacity / 100
    if (pattern === 'Dashed') {
        context.setLineDash([border * 4, border * 3])
    } else if (pattern === 'Dotted') {
        context.lineCap = 'round'
        context.setLineDash([0, border * 2.5])
    }
}
