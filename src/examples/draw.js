import {outlineBinding} from '../gen_optimizer/anchor'

export const palette = {
    gray: {color: '#343942', fill: '#f0f2f5'},
    blue: {color: '#245dd1', fill: '#dceaff'},
    green: {color: '#16835b', fill: '#d6f4e4'},
    purple: {color: '#8050bc', fill: '#ebe2ff'},
    red: {color: '#d73739', fill: '#ffe2e1'},
    orange: {color: '#bd6218', fill: '#ffedc1'},
    teal: {color: '#087d89', fill: '#d2f2f2'},
    pink: {color: '#b83e75', fill: '#fce0ef'},
}

function font(size, weight = 400) {
    return (weight === 400 ? '' : weight + ' ') + size + 'px system-ui'
}

function style({tone = 'gray', color, border = 2, opacity = 100, pattern = 'Solid', group, angle = 0}) {
    return {
        color: color ?? palette[tone].color,
        border,
        opacity,
        pattern,
        angle: angle * Math.PI / 180,
        groupIds: group ? [group] : [],
    }
}

function label(text, {ink = '#202124', size = 19, weight}) {
    return text ? {text, color: ink, font: font(size, weight)} : undefined
}

function node(type) {
    return (x, y, w, h, title = '', options = {}) => ({
        type,
        x,
        y,
        w,
        h,
        ...style(options),
        nodeId: options.id,
        fill: options.fill ?? palette[options.tone ?? 'gray'].fill,
        label: label(title, options),
    })
}

export const rect = node('rect')
export const oval = node('circle')
export const diamond = node('diamond')

export function text(x, y, content, size = 20, options = {}) {
    const {angle, groupIds, color} = style(options)
    return {type: 'text', x, y, angle, groupIds, text: content, font: font(size, options.weight), color: options.ink ?? color}
}

export function line(fromX, fromY, toX, toY, options = {}) {
    return {type: 'line', fromX, fromY, toX, toY, ...style(options)}
}

export function arrow(x1, y1, x2, y2, title = '', options = {}) {
    return {
        ...line(x1, y1, x2, y2, options),
        type: 'arrow',
        route: options.route ?? 'Straight',
        label: label(title, {size: 16, ...options}),
    }
}

export function link(from, to, title = '', options = {}) {
    return nodes => {
        const a = nodes.get(from)
        const b = nodes.get(to)
        return {
            ...arrow(0, 0, 0, 0, title, options),
            fromBinding: outlineBinding(a, b, options.route),
            toBinding: outlineBinding(b, a, options.route),
        }
    }
}

export function pen(points, options = {}) {
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    const w = Math.max(1, Math.max(...xs) - x)
    const h = Math.max(1, Math.max(...ys) - y)
    const {angle, groupIds, color, border} = style(options)
    const vertices = points.map(([px, py]) => [(px - x) / w, (py - y) / h])
    return {type: 'pen', x, y, w, h, vertices, angle, groupIds, color, border}
}

export function example(slug, title, records) {
    const layers = records.flat(Infinity).reverse()
    layers.forEach((layer, index) => {
        if (Object.hasOwn(layer, 'nodeId') && !layer.nodeId) {
            layer.nodeId = slug + '-' + index
        }
    })

    const nodes = new Map(layers.filter(layer => layer.nodeId).map(layer => [layer.nodeId, layer]))
    return {slug, title, layers: layers.map(layer => typeof layer === 'function' ? layer(nodes) : layer)}
}
