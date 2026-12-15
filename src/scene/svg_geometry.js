import {shapeBounds} from '../controls/selection'
import {strokeDash} from '../gen_optimizer/stroke'
import {layerId} from './layers'
import {svg} from './svg_element'

class SvgPath {
    d = ''

    closePath() {
        this.d += 'Z'
    }

    moveTo(x, y) {
        this.d += `M${x} ${y}`
    }

    lineTo(x, y) {
        this.d += `L${x} ${y}`
    }

    bezierCurveTo(x1, y1, x2, y2, x, y) {
        this.d += `C${x1} ${y1} ${x2} ${y2} ${x} ${y}`
    }

    quadraticCurveTo(cx, cy, x, y) {
        this.d += `Q${cx} ${cy} ${x} ${y}`
    }
}

const round = {'stroke-linecap': 'round', 'stroke-linejoin': 'round'}

function stroke(shape) {
    const attrs = {fill: 'none', stroke: shape.color, 'stroke-width': shape.border}
    const dash = strokeDash(shape)
    if (dash) {
        attrs['stroke-dasharray'] = dash.join(' ')
    }

    if (shape.pattern === 'Dotted') {
        attrs['stroke-linecap'] = 'round'
    }

    return attrs
}

function closedShape(shape, type) {
    const {x, y, w, h, tiny} = shape
    const inset = tiny ? 0 : shape.border / 2
    const attrs = tiny ? {} : stroke(shape)
    attrs.fill = shape.paintFill
    const cx = x + w / 2, cy = y + h / 2
    if (type === 'circle') {
        return svg('ellipse', {...attrs, cx, cy, rx: w / 2 - inset, ry: h / 2 - inset})
    }

    if (shape.rounded) {
        const path = new SvgPath()
        shape.outline(path, inset)
        return svg('path', {...attrs, d: path.d})
    }

    if (type === 'diamond') {
        const points = `${cx},${y + inset} ${x + w - inset},${cy} ${cx},${y + h - inset} ${x + inset},${cy}`
        return svg('polygon', {...attrs, points, 'stroke-linejoin': 'round'})
    }

    return svg('rect', {...attrs, x: x + inset, y: y + inset, width: w - 2 * inset, height: h - 2 * inset})
}

function pen(shape) {
    const points = shape.points()
    if (points.length === 1) {
        const [[cx, cy]] = points
        return svg('circle', {cx, cy, r: shape.border / 2, fill: shape.color})
    }

    // SVG draws a round cap on a zero-length path, while canvas leaves it empty.
    if (points.every(([x, y]) => x === points[0][0] && y === points[0][1])) {
        return svg('path')
    }

    const {d} = shape.trace(new SvgPath(), points)
    return svg('path', {...stroke(shape), ...round, d})
}

function arrow(shape, id) {
    const segments = shape.segments()
    const attrs = {...stroke(shape), ...round, 'stroke-width': shape.strokeWidth(segments)}
    const path = parts => shape.path(parts, new SvgPath()).d
    let body
    if (shape.pattern === 'Solid') {
        body = svg('path', {...attrs, d: path(segments)})
    } else {
        const shaft = svg('path', {d: path(segments.slice(0, -2))})
        const head = svg('path', {d: path(segments.slice(-2)), 'stroke-dasharray': 'none'})
        body = svg('g', attrs, shaft, head)
    }

    const gap = shape.labelBounds()
    if (!gap) {
        return body
    }

    const {x, y, w, h} = shapeBounds([shape])
    const pad = shape.border
    const d = `M${x - pad} ${y - pad}h${w + 2 * pad}v${h + 2 * pad}h-${w + 2 * pad}Z`
        + `M${gap.x} ${gap.y}h${gap.w}v${gap.h}h-${gap.w}Z`

    const clip = svg('clipPath', {id: id + '-gap'}, svg('path', {d, 'clip-rule': 'evenodd'}))
    body.setAttribute('clip-path', `url(#${id}-gap)`)
    return svg('g', {}, clip, body)
}

export function svgGeometry(shape, id) {
    const type = layerId(shape)
    switch (type) {
        case 'pen':
            return pen(shape)
        case 'line':
            return svg('line', {
                ...stroke(shape),
                ...round,
                x1: shape.fromX,
                y1: shape.fromY,
                x2: shape.toX,
                y2: shape.toY,
            })
        case 'arrow':
            return arrow(shape, id)
        case 'rect':
        case 'diamond':
        case 'circle':
            return closedShape(shape, type)
        default:
            throw new Error('Unsupported SVG geometry')
    }
}
