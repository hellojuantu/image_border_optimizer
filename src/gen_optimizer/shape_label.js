import {worldPoint} from './rotation'
import {fontMetrics, textAlignment, textOffset} from './gen_text'

const graphemes = new Intl.Segmenter()
const measurements = new WeakMap()

export function innerLabelBox(shape, scale = 1) {
    const inset = Math.min(shape.border + 6, shape.w / 5, shape.h / 5)
    const w = (shape.w - 2 * inset) * scale
    const h = (shape.h - 2 * inset) * scale
    return {x: shape.x + (shape.w - w) / 2, y: shape.y + (shape.h - h) / 2, w, h}
}

function wrap(context, text, width) {
    const paragraphs = text.split(/\r?\n/)
    const lines = []
    let box
    for (const paragraph of paragraphs) {
        // Tab stops can force a browser line break even when Canvas fits the text.
        if (!paragraph.includes('\t') && context.measureText(paragraph).width <= width) {
            lines.push(paragraph)
            continue
        }

        if (!box) {
            box = document.createElement('div')
            box.className = 'label-measure'
            box.style.font = context.font
            box.style.width = width + 'px'
            box.style.lineHeight = '1.25'
            document.body.append(box)
        }

        box.textContent = paragraph
        const range = document.createRange()
        let start = 0
        let top
        for (const {index, segment} of graphemes.segment(paragraph)) {
            range.setStart(box.firstChild, index)
            range.setEnd(box.firstChild, index + segment.length)
            const y = range.getBoundingClientRect().top
            if (y > top) {
                lines.push(paragraph.slice(start, index).trimEnd())
                start = index
            }

            top = y
        }

        lines.push(paragraph.slice(start))
    }

    box?.remove()
    return lines
}

function measure(context, label, box) {
    context.save()
    context.font = '20px system-ui'
    context.font = label.font
    context.textAlign = 'left'
    context.textBaseline = 'alphabetic'
    const font = context.font
    const size = parseFloat(font.match(/[\d.]+px/)[0])
    let high = Math.min(size, box.h / 1.25)
    let low = 0
    let result
    let current = high
    do {
        context.font = font.replace(/[\d.]+px/, current + 'px')
        const lineHeight = current * 1.25
        const lines = wrap(context, label.text, box.w)
        const h = lines.length * lineHeight
        const ink = lines.map(line => context.measureText(line))
        const width = ink.reduce((max, line) => Math.max(max, line.width), 0)
        if ((h <= box.h && width <= box.w) || (!result && current <= 0.5)) {
            result = {font: context.font, lineHeight, lines, ink, h, width}
            low = current
        } else {
            high = current
        }

        current = (low + high) / 2
    } while (high - low > 0.5 || !result)

    const metrics = fontMetrics(context, result.font)
    result.baseline = metrics.ascent + (result.lineHeight - metrics.lineHeight) / 2
    context.restore()
    return result
}

export function labelLayout(shape, label) {
    if (shape.projectedLabel && label === shape.label) {
        return shape.projectedLabel
    }

    const box = shape.labelBox()
    const {x, y, w, h} = box
    let cached = measurements.get(shape)
    if (!cached || cached.w !== w || cached.h !== h || cached.text !== label.text || cached.font !== label.font) {
        cached = {w, h, text: label.text, font: label.font, layout: measure(shape.context, label, box)}
        measurements.set(shape, cached)
    }

    const top = y + textOffset(label.verticalAlign, h - cached.layout.h)
    const layout = {...cached.layout, x, y: top, w, textAlign: textAlignment(label)}
    return shape.positionLabel?.(layout) ?? layout
}

export function labelBackdrop({x, y, w, h, width, textAlign}) {
    return {x: x + textOffset(textAlign, w - width) - 6, y: y - 3, w: width + 12, h: h + 6}
}

export function labelInkBounds(shape) {
    if (!shape.label) {
        return null
    }

    const layout = labelLayout(shape, shape.label)
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    layout.ink.forEach((ink, index) => {
        if (!ink.actualBoundingBoxLeft && !ink.actualBoundingBoxRight) {
            return
        }

        const x = layout.x + textOffset(layout.textAlign, layout.w - ink.width)
        const y = layout.y + layout.baseline + index * layout.lineHeight
        for (const px of [x - ink.actualBoundingBoxLeft, x + ink.actualBoundingBoxRight]) {
            for (const py of [y - ink.actualBoundingBoxAscent, y + ink.actualBoundingBoxDescent]) {
                const point = worldPoint(shape, px, py)
                left = Math.min(left, point.x)
                top = Math.min(top, point.y)
                right = Math.max(right, point.x)
                bottom = Math.max(bottom, point.y)
            }
        }
    })

    return left === Infinity ? null : {x: left, y: top, w: right - left, h: bottom - top}
}

export function drawLabel(shape, context, layout) {
    if (!shape.label || shape.editingLayout) {
        return
    }

    drawLabelLayout(context, layout ?? labelLayout(shape, shape.label), shape.label.color, shape.opacity)
}

export function drawLabelLayout(context, layout, color, opacity = 100) {
    context.save()
    context.font = layout.font
    context.fillStyle = color
    context.globalAlpha *= opacity / 100
    context.textAlign = layout.textAlign
    const x = layout.x + textOffset(layout.textAlign, layout.w)
    context.textBaseline = 'alphabetic'
    layout.lines.forEach((line, index) => {
        context.fillText(line, x, layout.y + layout.baseline + index * layout.lineHeight)
    })

    context.restore()
}
