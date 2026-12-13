import {textAlignment, textOffset} from '../gen_optimizer/gen_text'
import {labelLayout} from '../gen_optimizer/shape_label'
import {drawingBounds, exportSize, paintLayers} from './render'
import {svg} from './svg_element'
import {svgGeometry} from './svg_geometry'
import {svgImage} from './svg_image'

function appendLine(span, line, context, font) {
    const text = line.replace(/[\t\v\f\r]/g, ' ')
    let start = 0
    for (const match of text.matchAll(/[^\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]+/gu)) {
        const invalid = match[0]
        context.save()
        context.font = font
        const textLength = context.measureText(invalid).width
        context.restore()
        const replacement = textLength
            ? svg('tspan', {textLength, lengthAdjust: 'spacingAndGlyphs'}, '\ufffd'.repeat(invalid.length))
            : '\u200b'

        span.append(text.slice(start, match.index), replacement)
        start = match.index + invalid.length
    }

    span.append(text.slice(start))
}

function textNode(shape) {
    const {lines, x, y, w, lineHeight, baseline, font} = shape.isText ? shape : labelLayout(shape, shape.label)
    const style = shape.isText ? shape : shape.label
    const align = textAlignment(style)
    const anchor = {left: 'start', center: 'middle', right: 'end'}[align]
    const node = svg('text', {fill: style.color, 'text-anchor': anchor})
    node.style.font = font
    node.style.whiteSpace = 'pre'
    const left = x + textOffset(align, w)
    const top = y + (baseline ?? shape.ascent)
    lines.forEach((line, index) => {
        const span = svg('tspan', {x: left, y: top + index * lineHeight})
        appendLine(span, line, shape.context, font)
        node.append(span)
    })

    return node
}

function layer(shape, id) {
    if (shape.isText) {
        return textNode(shape)
    }

    if (shape.image) {
        return svgImage(shape, id)
    }

    const node = svgGeometry(shape, id)
    return shape.label && shape.labelBox ? svg('g', {}, node, textNode(shape)) : node
}

export function renderSvg(panel) {
    const bounds = drawingBounds(panel)
    const {x, y} = bounds
    const {width, height} = exportSize(bounds, 1)
    const root = svg('svg', {width, height, viewBox: `${x} ${y} ${width} ${height}`})
    if (panel.paper.color) {
        root.append(svg('rect', {x, y, width, height, fill: panel.paper.color}))
    }

    paintLayers(panel, (shape, index) => {
        if (shape.opacity === 0) {
            return
        }

        const node = layer(shape, 'layer-' + index)
        if (shape.opacity < 100) {
            const alpha = shape.opacity / 100
            if (shape.image) {
                node.setAttribute('opacity', alpha)
            } else {
                node.setAttribute('fill-opacity', alpha)
                node.setAttribute('stroke-opacity', alpha)
            }
        }

        if (shape.angle) {
            const rotation = `rotate(${shape.angle * 180 / Math.PI} ${shape.x + shape.w / 2} ${shape.y + shape.h / 2})`
            root.append(svg('g', {transform: rotation}, node))
        } else {
            root.append(node)
        }
    })

    return new XMLSerializer().serializeToString(root)
}
