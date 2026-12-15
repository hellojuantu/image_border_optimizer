import {hasVisibleInk, visibleBounds} from '../controls/selection'
import {labelLayout} from '../gen_optimizer/shape_label'

export function drawingBounds(panel) {
    const bounds = visibleBounds(panel.shapes)
    if (!bounds) {
        return {x: 0, y: 0, w: 1000, h: 800}
    }

    let pad = 20
    for (const shape of panel.shapes) {
        if (shape.isText && hasVisibleInk(shape)) {
            pad = Math.max(pad, Math.ceil(shape.overhang) + 1)
        }
    }

    return {x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + 2 * pad, h: bounds.h + 2 * pad}
}

export function exportSize(bounds, ratio) {
    const pixels = (size, origin = 0) => {
        const scaled = size * ratio
        const precision = Math.max(size, Math.abs(origin), Math.abs(origin + size)) * Number.EPSILON * ratio
        const nearest = Math.round(scaled)
        if (nearest > 0 && Math.abs(scaled - nearest) <= precision) {
            return nearest
        }

        return Math.ceil(scaled)
    }

    const width = pixels(bounds.w, bounds.x)
    const height = pixels(bounds.h, bounds.y)
    return {width, height, tooLarge: width > 32767 || height > 32767 || width * height > 64000000}
}

// Canvas paths lose small offsets at large world coordinates, before transforms apply.
export function relativeShape(shape, {x, y}) {
    const local = Object.create(shape)
    local.x = shape.x - x
    local.y = shape.y - y
    if (shape.segments) {
        local.fromX = shape.fromX - x
        local.fromY = shape.fromY - y
        local.toX = shape.toX - x
        local.toY = shape.toY - y
        if (shape.routeSegments) {
            local.routeSegments = shape.routeSegments.map(([a, b, c, d]) => [a - x, b - y, c - x, d - y])
        }
    }

    if (shape.label && shape.labelBox) {
        const layout = labelLayout(shape, shape.label)
        local.projectedLabel = {...layout, x: layout.x - x, y: layout.y - y}
    }

    return local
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
    paintLayers(panel, shape => relativeShape(shape, bounds).render(context))
    return output
}

export function paintLayers(panel, draw) {
    for (let index = panel.shapes.length - 1; index >= 0; index--) {
        const shape = panel.shapes[index]
        if (hasVisibleInk(shape)) {
            draw(shape, index)
        }
    }
}
