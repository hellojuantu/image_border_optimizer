import {config, createFrame, uploadConfig} from '../config/config'
import {parseImageLink} from './image_link'

const format = 'image-border-optimizer'
const version = 2
const headerLimit = 32 * 1024 * 1024

function check(valid) {
    if (!valid) {
        throw new Error('Invalid board')
    }
}

export function writeBoard({panels, index}) {
    const assets = new Map()
    const data = JSON.stringify({format, version, index, panels}, (key, value) => {
        if (key === 'file' && value) {
            if (!assets.has(value)) {
                assets.set(value, {id: assets.size, size: value.size, type: value.type.startsWith('image/') ? value.type : 'application/octet-stream'})
            }

            return assets.get(value)
        }

        return key === 'view' ? undefined : value
    })

    const header = new Blob([data])
    check(header.size <= headerLimit)
    const size = new DataView(new ArrayBuffer(4))
    size.setUint32(0, header.size)
    return new Blob([size, header, ...assets.keys()], {type: 'application/octet-stream'})
}

function number(value, min = -1e9, max = 1e9) {
    check(Number.isFinite(value) && value >= min && value <= max)
    return value
}

function string(value) {
    check(typeof value === 'string' && value.length > 0)
    return value
}

function color(value) {
    check(/^#[a-f0-9]{6}$/i.test(string(value)))
    return value
}

function textStyle({text, font, color: ink, textAlign, verticalAlign}, type) {
    const style = {text: string(text), font: string(font), color: color(ink)}
    if (textAlign !== undefined) {
        check(['left', 'center', 'right'].includes(textAlign))
        style.textAlign = textAlign
    }

    if (verticalAlign !== undefined) {
        check(['rect', 'circle', 'diamond'].includes(type) && ['top', 'middle', 'bottom'].includes(verticalAlign))
        style.verticalAlign = verticalAlign
    }

    return style
}

function readLayer(layer, source) {
    const {type, groupIds, locked, nodeId, vertices, fill, label, route, fromId, toId, inside} = layer
    const record = {type, color: color(layer.color)}
    check(Array.isArray(groupIds) && new Set(groupIds).size === groupIds.length)
    record.groupIds = groupIds.map(string)

    if (locked != null) {
        check(typeof locked === 'boolean')
        record.locked = locked
    }

    if (type !== 'arrow' && type !== 'line') {
        record.x = number(layer.x)
        record.y = number(layer.y)
        if (layer.angle !== undefined) {
            check(Number.isFinite(layer.angle))
            record.angle = layer.angle
        }

        if (type === 'text') {
            return {...record, ...textStyle(layer, type)}
        }

        record.w = number(layer.w, Number.MIN_VALUE)
        record.h = number(layer.h, Number.MIN_VALUE)
    }

    record.border = number(layer.border, type === 'image' ? 0 : 1, config.shapeBorder.max)
    if (type === 'image') {
        record.source = source(layer.source)
        check(record.source.file)
        for (const key of ['flipX', 'flipY', 'rounded']) {
            if (layer[key] !== undefined) {
                check(typeof layer[key] === 'boolean')
                record[key] = layer[key]
            }
        }

        if (layer.opacity !== undefined) {
            record.opacity = number(layer.opacity, 0, 100)
        }

        if (layer.crop !== undefined) {
            const {x, y, w, h} = layer.crop
            record.crop = {
                x: number(x, 0, 1), y: number(y, 0, 1),
                w: number(w, Number.MIN_VALUE, 1), h: number(h, Number.MIN_VALUE, 1),
            }

            check(x + w <= 1 && y + h <= 1)
        }

        if (layer.link !== undefined) {
            record.link = parseImageLink(layer.link)
            check(record.link)
        }

        return record
    }

    if (type === 'pen') {
        check(Array.isArray(vertices) && vertices.length > 0)
        record.vertices = vertices.map(([x, y]) => [number(x), number(y)])
        return record
    }

    check(['Solid', 'Dashed', 'Dotted'].includes(layer.pattern))
    record.pattern = layer.pattern
    record.opacity = number(layer.opacity, 1, 100)
    if (label) {
        record.label = textStyle(label, type)
    }

    if (type === 'arrow' || type === 'line') {
        for (const key of ['fromX', 'fromY', 'toX', 'toY']) {
            record[key] = number(layer[key])
        }

        if (type === 'arrow') {
            check(config.route.options.includes(route))
            record.route = route
            if (fromId != null) {
                record.fromId = string(fromId)
            }

            if (toId != null) {
                record.toId = string(toId)
            }

            if (inside) {
                check(fromId && fromId === toId)
                record.inside = {x1: number(inside.x1), y1: number(inside.y1), x2: number(inside.x2), y2: number(inside.y2)}
            }
        }

        return record
    }

    check(['rect', 'circle', 'diamond'].includes(type))
    return {...record, nodeId: string(nodeId), fill: fill === 'none' ? fill : color(fill)}
}

function readPanel(panel, source) {
    const background = source(panel.source)
    const frame = {}
    for (const [key, field] of Object.entries(createFrame())) {
        const value = panel.frame[key]
        frame[key] = field.type === 'color' ? color(value) : number(value, field.min, field.max)
    }

    const layers = panel.layers.map(layer => readLayer(layer, source))
    const groupLocks = new Map()
    for (const layer of layers) {
        const group = layer.groupIds.at(-1)
        if (group) {
            check(!groupLocks.has(group) || groupLocks.get(group) === !!layer.locked)
            groupLocks.set(group, !!layer.locked)
        }
    }

    const ids = layers.filter(layer => layer.nodeId).map(layer => layer.nodeId)
    const nodes = new Set(ids)
    check(nodes.size === ids.length && layers.every(({fromId, toId}) => (!fromId || nodes.has(fromId)) && (!toId || nodes.has(toId))))
    check(typeof panel.paper.grid === 'boolean')
    return {
        source: background, frame, layers,
        width: number(panel.width, 1), height: number(panel.height, 1),
        view: {x: 0, y: 0, zoom: null},
        paper: {color: color(panel.paper.color), grid: panel.paper.grid},
    }
}

export async function readBoard(file) {
    const size = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0)
    let offset = 4 + size
    check(size <= headerLimit && offset <= file.size)
    const data = JSON.parse(await file.slice(4, offset).text())
    check(data.format === format && data.version === version && Array.isArray(data.panels))
    check(Number.isInteger(data.index) && data.index >= 0 && data.index < data.panels.length)

    const assets = []
    function source({name, file: asset}) {
        string(name)
        if (!asset) {
            return {name}
        }

        const {id, size, type} = asset
        check(Number.isInteger(id) && id >= 0 && id <= assets.length)
        check(Number.isInteger(size) && size > 0 && size <= uploadConfig.max_size && (type === 'application/octet-stream' || /^image\/[\w.+-]+$/.test(string(type))))
        if (id === assets.length) {
            check(offset + size <= file.size)
            assets.push(file.slice(offset, offset + size, type))
            offset += size
        }

        check(assets[id].size === size && assets[id].type === type)
        return {name, file: assets[id]}
    }

    const panels = data.panels.map(panel => readPanel(panel, source))
    check(offset === file.size)
    return {index: data.index, panels}
}
