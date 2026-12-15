import {config, uploadConfig} from '../config/config'
import {anchorRadius} from '../gen_optimizer/anchor'
import {maxCoordinate, translationGuard} from '../gen_optimizer/geometry_limits'
import {parseImageLink} from './image_link'
import {copyImageAsset} from './images'

const format = 'inktack'
const version = 5
const headerLimit = 32 * 1024 * 1024
const nodeTypes = ['rect', 'circle', 'diamond']

export function isNodeType(type) {
    return nodeTypes.includes(type)
}

function check(valid) {
    if (!valid) {
        throw new Error('Invalid board')
    }
}

function assetType(type) {
    const mime = type.split(';', 1)[0].trim()
    return /^image\/[\w.+-]+$/.test(mime) ? mime : 'application/octet-stream'
}

export function writeBoard(panel) {
    const {name, paper, layers} = readPanel(panel, source => source)
    const assets = new Map()
    const data = JSON.stringify({format, version, name, paper, layers}, (key, value) => {
        if (key === 'file' && value) {
            if (!assets.has(value)) {
                assets.set(value, {id: assets.size, size: value.size, type: assetType(value.type)})
            }

            return assets.get(value)
        }

        return value
    })

    const header = new Blob([data])
    check(header.size <= headerLimit)
    const size = new DataView(new ArrayBuffer(4))
    size.setUint32(0, header.size)
    return new Blob([size, header, ...assets.keys()], {type: 'application/octet-stream'})
}

function number(value, min = -maxCoordinate, max = maxCoordinate) {
    check(Number.isFinite(value) && value >= min && value <= max)
    return value
}

export function checkBoardPositions(shapes, dx, dy) {
    check(!shapes.length || translationGuard(shapes)(dx, dy))
}

function string(value) {
    check(typeof value === 'string' && value.length > 0)
    return value
}

function color(value, allowTransparent = false) {
    if (allowTransparent && value === 'transparent') {
        return value
    }

    check(/^#[a-f0-9]{6}$/i.test(string(value)))
    return value
}

function textStyle({text, font, color: ink, textAlign, verticalAlign}, type) {
    const style = {text: string(text), font: string(font), color: color(ink, true)}
    if (textAlign !== undefined) {
        check(['left', 'center', 'right'].includes(textAlign))
        style.textAlign = textAlign
    }

    if (verticalAlign !== undefined) {
        check(isNodeType(type) && ['top', 'middle', 'bottom'].includes(verticalAlign))
        style.verticalAlign = verticalAlign
    }

    return style
}

export function checkBindings(layers) {
    const nodes = new Map()
    for (const {type, nodeId} of layers) {
        if (isNodeType(type)) {
            check(!nodes.has(string(nodeId)))
            nodes.set(nodeId, type)
        }
    }

    for (const layer of layers) {
        check(!('fromId' in layer || 'toId' in layer || 'inside' in layer))
        if (layer.type !== 'arrow') {
            check(!('fromBinding' in layer || 'toBinding' in layer))
            continue
        }

        for (const binding of [layer.fromBinding, layer.toBinding]) {
            if (binding == null) {
                continue
            }

            const {nodeId, mode, x, y} = binding
            check(Object.keys(binding).length === 4 && nodes.has(nodeId))
            check(['orbit', 'inside', 'auto'].includes(mode))
            number(x, -9, 10)
            number(y, -9, 10)
            const radius = anchorRadius(nodes.get(nodeId), 2 * x - 1, 2 * y - 1)
            check(mode !== 'inside' || radius <= 1 + 1e-8)
            check(mode !== 'auto' || radius === 0)
        }
    }
}

function readLayer(layer, source) {
    const {type, groupIds, locked, nodeId, vertices, fill, label, route, fromBinding, toBinding} = layer
    const record = {type, color: color(layer.color, true)}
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
    if (layer.rounded !== undefined && ['rect', 'diamond', 'image'].includes(type)) {
        check(typeof layer.rounded === 'boolean')
        record.rounded = layer.rounded
    }

    if (type === 'image') {
        record.source = source(layer.source)
        for (const key of ['flipX', 'flipY']) {
            if (layer[key] !== undefined) {
                check(typeof layer[key] === 'boolean')
                record[key] = layer[key]
            }
        }

        record.opacity = number(layer.opacity, config.opacity.min, config.opacity.max)

        if (layer.crop !== undefined) {
            const {x, y, w, h} = layer.crop
            record.crop = {
                x: number(x, 0, 1),
                y: number(y, 0, 1),
                w: number(w, Number.MIN_VALUE, 1),
                h: number(h, Number.MIN_VALUE, 1),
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
    record.opacity = number(layer.opacity, config.opacity.min, config.opacity.max)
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
            record.fromBinding = fromBinding
            record.toBinding = toBinding
        }

        return record
    }

    check(isNodeType(type))
    return {...record, nodeId: string(nodeId), fill: fill === 'none' ? fill : color(fill)}
}

function readPanel(panel, source) {
    checkBindings(panel.layers)
    const layers = panel.layers.map(layer => readLayer(layer, source))
    const groupLocks = new Map()
    for (const layer of layers) {
        const group = layer.groupIds.at(-1)
        if (group) {
            check(!groupLocks.has(group) || groupLocks.get(group) === !!layer.locked)
            groupLocks.set(group, !!layer.locked)
        }
    }

    check(typeof panel.paper.grid === 'boolean')
    return {
        name: string(panel.name),
        layers,
        view: {x: 0, y: 0, zoom: null},
        paper: {color: color(panel.paper.color), grid: panel.paper.grid},
    }
}

export async function readBoard(file) {
    const size = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0)
    let offset = 4 + size
    check(size <= headerLimit && offset <= file.size)
    const header = await file.slice(4, offset).arrayBuffer()
    const data = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(header))
    check(data.format === format && data.version === version && Array.isArray(data.layers))

    const assets = []
    function source({name, file: asset}) {
        string(name)
        const {id, size, type} = asset
        check(Number.isInteger(id) && id >= 0 && id <= assets.length)
        check(Number.isInteger(size) && size > 0 && size <= uploadConfig.max_size && assetType(string(type)) === type)
        if (id === assets.length) {
            check(offset + size <= file.size)
            assets.push(file.slice(offset, offset + size, type))
            offset += size
        }

        check(assets[id].size === size && assets[id].type === type)
        return {name, file: id}
    }

    const board = readPanel(data, source)
    check(offset === file.size)
    const copies = await Promise.all(assets.map(copyImageAsset))
    for (const layer of board.layers) {
        if (layer.type === 'image') {
            layer.source.file = copies[layer.source.file]
        }
    }

    return board
}
