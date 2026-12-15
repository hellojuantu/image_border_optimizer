import {textAlignment, textOffset} from '../gen_optimizer/gen_text'
import {labelLayout} from '../gen_optimizer/shape_label'
import {drawingBounds, exportSize, paintLayers, relativeShape} from './render'
import {svg} from './svg_element'
import {svgGeometry} from './svg_geometry'
import {svgImage} from './svg_image'

const invalidXml = /[^\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]+/gu

// Canvas resolves bidi before converting tabs to spaces. Keep the boundary
// and the surrounding direction for punctuation and numbers on either side.
function bidiSegments(line) {
    const parts = line.split(/([\t\v\r\u001c-\u001f]+)/u)
    if (parts.length === 1) {
        return line
    }

    const direction = document.createElement('bdi')
    const ltr = '\u200e'
    const rtl = '\u200f'
    for (let i = 1; i < parts.length; i += 2) {
        // Auto direction uses the first strong character. Look backwards for the last one.
        direction.textContent = [...parts[i - 1]].reverse().join('')
        if (!direction.matches(':dir(rtl)')) {
            continue
        }

        if (/[\r\u001c-\u001e]/.test(parts[i])) {
            parts[i] += ltr
            continue
        }

        direction.textContent = parts[i + 1].replace(/\p{Nd}/gu, rtl)
        if (direction.matches(':dir(rtl)')) {
            const before = parts[i - 1].trimEnd()
            parts[i - 1] = before + rtl + parts[i - 1].slice(before.length)
        }

        parts[i + 1] = ltr + rtl + parts[i + 1]
    }

    return parts.join('')
}

function appendLine(span, line, context) {
    const text = bidiSegments(line).replace(/[\t\v\f\r]/g, ' ')
    let start = 0
    for (const match of text.matchAll(invalidXml)) {
        const invalid = match[0]
        const metrics = context.measureText(invalid)
        span.append(text.slice(start, match.index))
        if (metrics.width) {
            // Nested textLength can displace the surrounding RTL run. Adjust only the replacement glyphs.
            const replacement = '\ufffd'.repeat(invalid.length)
            const spacing = (metrics.width - context.measureText(replacement).width) / invalid.length
            const hasInk = metrics.actualBoundingBoxAscent || metrics.actualBoundingBoxDescent
            const fill = hasInk ? null : 'none'
            span.append(svg('tspan', {'letter-spacing': spacing, fill}, replacement))
        } else {
            span.append('\u200b')
        }

        start = match.index + invalid.length
    }

    span.append(text.slice(start))
}

function textNode(context, style, layout) {
    const {lines, x, y, w, lineHeight, baseline, font} = layout
    const align = textAlignment(style)
    const anchor = {left: 'start', center: 'middle', right: 'end'}[align]
    const node = svg('text', {fill: style.color, 'text-anchor': anchor})
    context.save()
    context.font = font
    node.style.font = context.font.replace(invalidXml, '\ufffd')
    node.style.whiteSpace = 'pre'
    const left = x + textOffset(align, w)
    const top = y + baseline
    lines.forEach((line, index) => {
        const span = svg('tspan', {x: left, y: top + index * lineHeight})
        appendLine(span, line, context)
        node.append(span)
    })

    context.restore()
    return node
}

function vectorLayer(shape, id) {
    if (shape.isText) {
        const {x, y, w, lines, lineHeight, ascent, resolvedFont} = shape
        return textNode(shape.context, shape, {x, y, w, lines, lineHeight, baseline: ascent, font: resolvedFont})
    }

    const node = svgGeometry(shape, id)
    if (shape.label && shape.labelBox) {
        const layout = labelLayout(shape, shape.label)
        return svg('g', {}, node, textNode(shape.context, shape.label, layout))
    }

    return node
}

export function renderSvg(panel, images = new WeakMap()) {
    const bounds = drawingBounds(panel)
    // Preserve world coordinates until SVG float precision drops below 1/64 px.
    const local = Math.max(Math.abs(bounds.x), Math.abs(bounds.y)) >= 2 ** 18
    const x = local ? 0 : bounds.x
    const y = local ? 0 : bounds.y
    const {width, height} = exportSize(bounds, 1)
    const root = svg('svg', {width, height, viewBox: `${x} ${y} ${width} ${height}`})
    if (panel.paper.color) {
        root.append(svg('rect', {x, y, width, height, fill: panel.paper.color}))
    }

    paintLayers(panel, (source, index) => {
        const shape = local ? relativeShape(source, bounds) : source
        const id = 'layer-' + index
        const node = shape.image ? svgImage(source, shape, id, images) : vectorLayer(shape, id)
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
            const degrees = shape.angle * 180 / Math.PI
            const centerX = shape.x + shape.w / 2
            const centerY = shape.y + shape.h / 2
            const rotation = `rotate(${degrees} ${centerX} ${centerY})`
            root.append(svg('g', {transform: rotation}, node))
        } else {
            root.append(node)
        }
    })

    return new XMLSerializer().serializeToString(root)
}
