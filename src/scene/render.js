import {visibleBounds} from '../controls/selection'

export function drawingBounds(panel) {
    const bounds = visibleBounds(panel.shapes)
    if (!bounds) {
        return {x: 0, y: 0, w: 1000, h: 800}
    }

    let pad = 20
    for (const shape of panel.shapes) {
        if (shape.isText && shape.opacity !== 0 && !shape.isDeleted()) {
            pad = Math.max(pad, Math.ceil(shape.overhang) + 1)
        }
    }

    return {x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + 2 * pad, h: bounds.h + 2 * pad}
}

export function exportSize(bounds, ratio) {
    const pixels = size => {
        const scaled = size * ratio
        return Math.ceil(scaled - scaled * Number.EPSILON)
    }

    const width = pixels(bounds.w)
    const height = pixels(bounds.h)
    return {width, height, tooLarge: width > 32767 || height > 32767 || width * height > 64000000}
}

export function renderPanel(panel, ratio, output = document.createElement('canvas')) {
    const bounds = drawingBounds(panel)
    const {width, height, tooLarge} = exportSize(bounds, ratio)
    if (tooLarge) {
        throw new Error('Drawing too large to export. Reduce the resolution or bring the objects closer together.')
    }

    output.width = width
    output.height = height
    const context = output.getContext('2d')
    if (panel.paper.color) {
        context.fillStyle = panel.paper.color
        context.fillRect(0, 0, width, height)
    }

    context.scale(ratio, ratio)
    context.translate(-bounds.x, -bounds.y)
    paintLayers(panel, shape => shape.render(context))
    return output
}

export function paintLayers(panel, draw) {
    for (let index = panel.shapes.length - 1; index >= 0; index--) {
        const shape = panel.shapes[index]
        if (!shape.isDeleted()) {
            draw(shape, index)
        }
    }
}
