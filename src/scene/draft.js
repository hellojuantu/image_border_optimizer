import {newId} from '../gen_optimizer/gen_utils'
import {config} from '../config/config'
import {checkBindings, isNodeType} from './board_file'
import {pruneGroups} from './groups'
import {setupHistory} from './history'
import {decodeImage} from './images'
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

export function cloneLayers(scene, shapes) {
    const groups = new Map()
    function copyGroup(id) {
        if (!groups.has(id)) {
            groups.set(id, newId())
        }

        return groups.get(id)
    }

    const copies = restoreLayers(scene, shapes.map(shape => layerData(shape)))
    copies.forEach((copy, index) => {
        copy.groupIds = shapes[index].groupIds.map(copyGroup)
        if (copy.nodeId) {
            copy.nodeId = newId()
        }
    })

    return copies
}

export function snapshot(scene) {
    const {textControl} = scene.page
    const panels = scene.panels.map(({id, name, shapes, view, paper}) => ({
        id,
        name,
        view: {...view},
        paper: {...paper},
        layers: shapes.filter(shape => !shape.isDeleted() && !shape.isCreating()).map(shape => ({
            ...layerData(shape, textControl),
            groupIds: shape.groupIds,
            locked: shape.locked || undefined,
        })),
    }))

    const index = config.index.value
    if (textControl.inputOpen && !textControl.container) {
        const layers = panels[index].layers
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

        const position = scene.panels[index].shapes.indexOf(textControl.editing)
        if (position >= 0) {
            layers.splice(position, 1)
        }

        if (value.trim()) {
            layers.splice(Math.max(0, position), 0, layer)
        } else if (position >= 0) {
            pruneGroups(layers, [layer])
        }
    }

    return {panels, index}
}

function restorePanel(scene, {id, name, layers, view, paper}) {
    const panel = scene.createPanel(name, id)
    panel.view = {...view}
    panel.paper = {...paper}
    panel.shapes = restoreLayers(scene, layers)
    return panel
}

function restoreHistory(scene, data) {
    scene.page.textControl.closeInput()
    const {tool} = scene
    const active = scene.page.panel.id
    const views = new Map(scene.panels.map(panel => [panel.id, panel.view]))
    const panels = data.panels.map(panel => restorePanel(scene, panel))
    for (const panel of panels) {
        panel.view = views.get(panel.id) ?? panel.view
    }

    const index = panels.findIndex(panel => panel.id === active)
    scene.panels.splice(0, scene.panels.length, ...panels)
    scene.page.switchPanel(index < 0 ? data.index : index)
    if (tool !== 'select') {
        scene.page.setTool(tool)
    }
}

export async function decodePanels(scene, panels) {
    const sources = panels.flatMap(panel => panel.layers.filter(layer => layer.type === 'image').map(layer => layer.source))
    await Promise.all(sources.map(async source => {
        images.set(source, await decodeImage(source.file, source.name))
    }))

    return panels.map(panel => restorePanel(scene, panel))
}

async function openDraft(scene, example) {
    const key = example ? 'demo/' + example.slug : 'current'
    const request = indexedDB.open('image-border-optimizer', 6)
    request.onupgradeneeded = () => {
        const db = request.result
        if (db.objectStoreNames.contains('workspace')) {
            db.deleteObjectStore('workspace')
        }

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
    const emptyDemo = example && saved?.panels.length === 1 && saved.panels[0].layers.length === 0
    const draft = emptyDemo ? undefined : saved
    if (draft) {
        for (const panel of draft.panels) {
            checkBindings(panel.layers)
        }

        const panels = await decodePanels(scene, draft.panels)
        scene.panels.splice(0, scene.panels.length, ...panels)
        config.index.value = draft.index
    }

    let failed = false
    const fail = message => {
        if (!failed) {
            failed = true
            scene.autosavePaused(message)
        }
    }

    const unavailable = 'Autosave paused. Browser storage is unavailable.'
    const persist = (data, edited) => {
        if (failed) {
            return
        }

        try {
            const transaction = db.transaction('workspace', 'readwrite')
            transaction.onabort = () => {
                if (transaction.error?.name === 'ConstraintError') {
                    if (edited) {
                        fail('Autosave paused. Another tab changed this draft.')
                    }
                } else {
                    fail(unavailable)
                }
            }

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
        } catch {
            fail(unavailable)
        }
    }

    return {persist, draft}
}

export async function restoreDraft(scene, example) {
    let storage
    try {
        storage = await openDraft(scene, example)
    } catch {
        scene.autosavePaused('Autosave paused. Browser storage is unavailable.')
    }

    if (scene.lifetime.signal.aborted) {
        return
    }

    if (example && !storage?.draft) {
        const panel = scene.panels[0]
        panel.shapes = restoreLayers(scene, example.layers)
        panel.name = example.title + '.png'
        panel.paper.grid = !!example.grid
        panel.view.zoom = null
        if (example.select) {
            scene.initialSelection = panel.shapes.find(shape => shape.nodeId === example.select)
        }
    }

    const saveDraft = setupHistory(scene, () => snapshot(scene), data => restoreHistory(scene, data), storage?.persist)
    return {index: config.index.value, saveDraft}
}
