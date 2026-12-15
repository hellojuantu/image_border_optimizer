import {newId} from '../gen_optimizer/gen_utils'
import {config} from '../config/config'
import {checkBindings, isNodeType} from './board_file'
import {pruneGroups} from './groups'
import {setupHistory} from './history'
import {copyImageAsset, decodeImage} from './images'
import {layerId, layers} from './layers'

function read(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

const images = new WeakMap()

function imageData(image) {
    const source = {name: image.dataset.name, file: image.file}
    images.set(source, image)
    return source
}

function rotation(shape) {
    const angle = shape?.angle
    if (!angle || !Number.isFinite(angle)) {
        return {}
    }

    return {angle}
}

function bindingData(binding) {
    if (binding) {
        const {target, mode, x, y} = binding
        return {nodeId: target.nodeId, mode, x, y}
    }
}

function layerData(shape, textControl) {
    const type = layerId(shape)
    if (shape.fromBinding || shape.toBinding) {
        shape.update()
    }

    const {x, y, w, h, color, border, fill, text, font, fromX, fromY, toX, toY, pattern, opacity} = shape
    if (type === 'text') {
        return {type, x, y, color, text, font, textAlign: shape.textAlign ?? 'left', ...rotation(shape)}
    }

    const label = shape === textControl?.container ? textControl.pendingLabel() : shape.label
    const style = {color, border, pattern, opacity}
    if (label) {
        style.label = {text: label.text, font: label.font, color: label.color, textAlign: label.textAlign ?? 'center'}
        if (isNodeType(type)) {
            style.label.verticalAlign = label.verticalAlign ?? 'middle'
        }
    }

    if (type === 'line' || type === 'arrow') {
        const line = {type, fromX, fromY, toX, toY, ...style}
        if (type === 'arrow') {
            line.route = shape.route
            line.fromBinding = bindingData(shape.fromBinding)
            line.toBinding = bindingData(shape.toBinding)
        }

        return line
    }

    const layer = {type, x, y, w, h, ...rotation(shape), ...style, fill, vertices: shape.vertices, nodeId: shape.nodeId}
    if (shape.rounded) {
        layer.rounded = true
    }

    if (shape.image) {
        layer.source = imageData(shape.image)
        if (shape.crop) {
            layer.crop = {...shape.crop}
        }

        for (const key of ['flipX', 'flipY', 'link']) {
            if (shape[key]) {
                layer[key] = shape[key]
            }
        }
    }

    return layer
}

function restoreLayer(scene, {type, source, label, fromBinding, toBinding, ...data}) {
    const Shape = layers[type].type
    let shape
    if (type === 'image') {
        shape = new Shape(scene, data.x, data.y, images.get(source))
        if (data.crop) {
            data.crop = {...data.crop}
        }
    } else if (type === 'text') {
        shape = new Shape(scene, data.text, data.x, data.y)
    } else if (type === 'line' || type === 'arrow') {
        shape = new Shape(scene, data.fromX, data.fromY, data.toX, data.toY)
    } else {
        shape = new Shape(scene, data.x, data.y)
    }

    if (Shape.hasEdges) {
        shape.rounded = data.rounded === true
    }

    if (label) {
        shape.label = {...label}
    }

    Object.assign(shape, data)
    shape.idle()
    return shape
}

function restoreBinding(binding, nodes) {
    const target = binding && nodes.get(binding.nodeId)
    if (target) {
        const {mode, x, y} = binding
        return {target, mode, x, y}
    }
}

export function restoreLayers(scene, records) {
    const shapes = records.map(record => restoreLayer(scene, record))
    const nodes = new Map(shapes.filter(shape => shape.nodeId).map(shape => [shape.nodeId, shape]))
    records.forEach(({type, fromBinding, toBinding}, index) => {
        const shape = shapes[index]
        if (type === 'arrow') {
            shape.fromBinding = restoreBinding(fromBinding, nodes)
            shape.toBinding = restoreBinding(toBinding, nodes)
        }

        shape.update()
    })

    return shapes
}

export function assignNewLayerIds(shapes) {
    const groups = new Map()
    function copyGroup(id) {
        if (!groups.has(id)) {
            groups.set(id, newId())
        }

        return groups.get(id)
    }

    for (const shape of shapes) {
        shape.groupIds = shape.groupIds.map(copyGroup)
        if (shape.nodeId) {
            shape.nodeId = newId()
        }
    }
}

export function cloneLayers(scene, shapes) {
    const records = shapes.map(shape => ({...layerData(shape), groupIds: shape.groupIds}))
    const copies = restoreLayers(scene, records)
    assignNewLayerIds(copies)
    return copies
}

export function snapshot(scene) {
    const {textControl} = scene.page
    const {id, name, shapes, view, paper} = scene.panel
    const committed = shapes.filter(shape => !shape.isDeleted() && !shape.isCreating())
    const layers = committed.map(shape => ({
        ...layerData(shape, textControl),
        groupIds: shape.groupIds,
        locked: shape.locked || undefined,
    }))

    if (textControl.inputOpen && !textControl.container) {
        const input = document.getElementById(textControl.inputId)
        const {x, y, value, font} = input.dataset
        const layer = {
            type: 'text',
            x: Number(x),
            y: Number(y),
            color: config.textColor.value,
            text: value,
            font,
            ...textControl.alignment,
            ...rotation(textControl.editing),
            groupIds: textControl.editing?.groupIds ?? [],
        }

        const position = committed.indexOf(textControl.editing)
        if (position >= 0) {
            layers.splice(position, 1)
        }

        if (value.trim()) {
            layers.splice(Math.max(0, position), 0, layer)
        } else if (position >= 0) {
            pruneGroups(layers, [layer])
        }
    }

    return {id, name, layers, view: {...view}, paper: {...paper}}
}

function restoreBoard(scene, {id = newId(), name, layers, view, paper}) {
    return {id, name, shapes: restoreLayers(scene, layers), view: {...view}, paper: {...paper}}
}

function restoreHistory(scene, data) {
    scene.page.textControl.closeInput()
    const {tool, panel} = scene
    const board = restoreBoard(scene, data)
    if (panel.id === board.id) {
        board.view = panel.view
    }

    scene.page.showBoard(board)
    if (tool !== 'select') {
        scene.page.setTool(tool)
    }
}

export async function decodeBoard(scene, data, {recoverImages = false} = {}) {
    data.paper.color = data.paper.color.toLowerCase()
    const imageLayers = []
    for (const layer of data.layers) {
        layer.color = layer.color.toLowerCase()
        if (layer.fill) {
            layer.fill = layer.fill.toLowerCase()
        }

        if (layer.label) {
            layer.label.color = layer.label.color.toLowerCase()
        }

        if (layer.type === 'image') {
            imageLayers.push(layer)
        }
    }

    const assets = new Map()
    async function restoreImage({file, name}) {
        if (!assets.has(file)) {
            const copy = recoverImages ? copyImageAsset(file) : file
            assets.set(file, {copy, byName: new Map()})
        }

        const {copy, byName} = assets.get(file)
        const blob = await copy
        if (!byName.has(name)) {
            byName.set(name, decodeImage(blob, name))
        }

        return byName.get(name)
    }

    const missing = new Set()
    await Promise.all(imageLayers.map(async layer => {
        const {source} = layer
        try {
            images.set(source, await restoreImage(source))
        } catch (error) {
            if (!recoverImages) {
                throw error
            }

            missing.add(layer)
        }
    }))

    if (missing.size) {
        data.layers = data.layers.filter(layer => !missing.has(layer))
        pruneGroups(data.layers, [...missing])
        scene.pauseAutosave('Autosave paused. Some images could not load. Save a copy to keep the remaining layers.')
    }

    return restoreBoard(scene, data)
}

async function openDraft(scene, example) {
    const key = example ? 'demo/' + example.slug : 'current'
    const request = indexedDB.open('inktack', 1)
    request.onupgradeneeded = () => {
        const db = request.result
        const workspace = db.createObjectStore('workspace')
        workspace.createIndex('revisionOf', 'revisionOf', {unique: true})
    }

    const db = await read(request)
    if (scene.lifetime.signal.aborted) {
        db.close()
        return
    }

    scene.lifetime.signal.addEventListener('abort', () => db.close(), {once: true})
    db.onversionchange = () => db.close()
    const workspace = db.transaction('workspace').objectStore('workspace')
    const [saved, initialRevision] = await Promise.all([read(workspace.get(key)), read(workspace.index('revisionOf').getKey(key))])
    let revision = initialRevision ?? [key, 0]
    const emptyExample = example && saved?.layers.length === 0
    const draft = emptyExample ? undefined : saved
    if (draft) {
        checkBindings(draft.layers)
        scene.panel = await decodeBoard(scene, draft, {recoverImages: true})
    }

    const unavailable = 'Autosave paused. Browser storage is unavailable.'
    const persist = async (data, edited) => {
        if (scene.autosavePaused) {
            return
        }

        try {
            const transaction = db.transaction('workspace', 'readwrite')
            const result = new Promise(resolve => {
                transaction.oncomplete = () => resolve(true)
                transaction.onabort = () => resolve(false)
            })

            const store = transaction.objectStore('workspace')
            // Delete only our known revision. A newer one makes the unique index reject the entire write.
            // Queue every request before returning so an immediate reload can still commit the edit.
            store.delete(revision)
            if (edited) {
                revision = [key, newId()]
            }

            store.add({revisionOf: key}, revision)
            store.put(data, key)
            transaction.commit?.()
            if (await result) {
                return true
            }

            if (transaction.error?.name === 'ConstraintError') {
                if (edited) {
                    scene.pauseAutosave('Autosave paused. Another tab changed this draft.')
                }
            } else {
                scene.pauseAutosave(unavailable)
            }
        } catch {
            scene.pauseAutosave(unavailable)
        }
    }

    return {persist, draft}
}

export async function restoreDraft(scene, example) {
    let storage
    try {
        storage = await openDraft(scene, example)
    } catch {
        scene.pauseAutosave('Autosave paused. Browser storage is unavailable.')
    }

    if (scene.lifetime.signal.aborted) {
        return
    }

    if (example && !storage?.draft) {
        const {panel} = scene
        panel.shapes = restoreLayers(scene, example.layers)
        panel.name = example.title + '.png'
        panel.paper.grid = !!example.grid
        panel.view.zoom = null
        if (example.select) {
            scene.initialSelection = panel.shapes.find(shape => shape.nodeId === example.select)
        }
    }

    return setupHistory(scene, () => snapshot(scene), data => restoreHistory(scene, data), storage?.persist)
}
