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
    const lines = []
    const fits = line => context.measureText(line).width <= width
    for (const paragraph of text.split(/\r?\n/)) {
        let line = ''
        for (const word of paragraph.match(/\s*\S+/g) || []) {
            if (fits(line + word)) {
                line += word
                continue
            }

            if (line.trim()) {
                lines.push(line.trimEnd())
            }

            line = word.trimStart()
            if (fits(line)) {
                continue
            }

            line = ''
            for (const {segment} of graphemes.segment(word.trimStart())) {
                if (line && !fits(line + segment)) {
                    lines.push(line)
                    line = ''
                }

                line += segment
            }
        }

        lines.push(line.trimEnd())
    }

    return lines
}

function measure(context, label, box) {
    context.save()
    context.font = '20px system-ui'
    context.font = label.font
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
        const width = Math.max(...lines.map(line => context.measureText(line).width))
        if ((h <= box.h && width <= box.w) || (!result && current <= 0.5)) {
            result = {font: context.font, lineHeight, lines, h, width}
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

export function labelLayout(shape, label, context = shape.context) {
    const box = shape.labelBox()
    const {x, y, w, h} = box
    let cached = measurements.get(shape)
    if (!cached || cached.w !== w || cached.h !== h || cached.text !== label.text || cached.font !== label.font) {
        cached = {w, h, text: label.text, font: label.font, layout: measure(context, label, box)}
        measurements.set(shape, cached)
    }

    const top = y + textOffset(label.verticalAlign, h - cached.layout.h)
    const layout = {...cached.layout, x, y: top, w, textAlign: textAlignment(label)}
    return shape.positionLabel?.(layout) ?? layout
}

export function labelBackdrop({x, y, w, h, width, textAlign}) {
    return {x: x + textOffset(textAlign, w - width) - 6, y: y - 3, w: width + 12, h: h + 6}
}

export function drawLabel(shape, context, layout) {
    if (!shape.label || shape.editingLayout) {
        return
    }

    layout ??= labelLayout(shape, shape.label, context)
    context.save()
    context.font = layout.font
    context.fillStyle = shape.label.color
    context.globalAlpha *= shape.opacity / 100
    context.textAlign = layout.textAlign
    const x = layout.x + textOffset(layout.textAlign, layout.w)
    context.textBaseline = 'alphabetic'
    layout.lines.forEach((line, index) => {
        context.fillText(line, x, layout.y + layout.baseline + index * layout.lineHeight)
    })

    context.restore()
}
