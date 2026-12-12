import {config} from '../config/config'
import {legacyStrokes} from '../controls/pen_controls'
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

function layerData(shape) {
    const type = layerId(shape)
    const {x, y, w, h, color, border, fill, text, font, fromX, fromY, toX, toY} = shape
    if (type === 'text') {
        return {type, x, y, color, text, font}
    }

    if (type === 'line' || type === 'arrow') {
        return {type, fromX, fromY, toX, toY, color, border}
    }

    const layer = {type, x, y, w, h, color, border, fill, vertices: shape.vertices}
    if (shape.image) {
        layer.source = imageData(shape.image)
    }

    return layer
}

function restoreLayer(scene, {type, source, ...data}) {
    const Shape = layers[type].type
    let shape
    if (type === 'image') {
        shape = new Shape(scene, data.x, data.y, images.get(source))
    } else if (type === 'text') {
        shape = new Shape(scene, data.text, data.x, data.y)
    } else if (type === 'line' || type === 'arrow') {
        shape = new Shape(scene, data.fromX, data.fromY, data.toX, data.toY)
    } else {
        shape = new Shape(scene, data.x, data.y)
    }

    Object.assign(shape, data)
    shape.idle()
    shape.update()
    return shape
}

export function cloneLayer(scene, shape) {
    return restoreLayer(scene, layerData(shape))
}

function snapshot(scene) {
    const panels = scene.panels.map(({image, width, height, frame, shapes, view, paper}) => ({
        source: imageData(image),
        width,
        height,
        frame: Object.fromEntries(Object.entries(frame).map(([key, field]) => [key, field.value])),
        view: view && {...view},
        paper: paper && {...paper},
        layers: shapes.filter(shape => !shape.isDeleted() && !shape.isCreating()).map(shape => ({...layerData(shape), groupId: shape.groupId})),
    }))
    const index = config.index.value
    const {textControl} = scene.page
    if (textControl.inputOpen) {
        const layers = panels[index].layers
        const input = document.getElementById(textControl.inputId)
        const {x, y, value, font} = input.dataset
        const layer = {
            type: 'text', x: Number(x), y: Number(y), color: config.textColor.value,
            text: value, font, groupId: textControl.editing?.groupId,
        }
        const position = scene.panels[index].shapes.indexOf(textControl.editing)
        if (position >= 0) {
            layers.splice(position, 1)
        }

        if (value.trim()) {
            layers.splice(Math.max(0, position), 0, layer)
        }
    }

    return {panels, index, zoom: config.zoom.value}
}

function restorePanel(scene, {source, width, height, frame, points, layers, view, paper}) {
    const image = images.get(source)
    const panel = scene.optimizer.createPanel(image)
    panel.image.dataset.name = source.name
    panel.width = width
    panel.height = height
    if (view) {
        panel.view = {...view}
    }

    if (paper) {
        panel.paper = {...paper}
    }

    for (const [key, value] of Object.entries(frame)) {
        if (panel.frame[key]) {
            panel.frame[key].value = value
        }
    }
    panel.shapes = layers.map(layer => restoreLayer(scene, layer))
    panel.shapes.push(...legacyStrokes(scene, points))
    return panel
}

function restoreHistory(scene, data) {
    scene.page.textControl.closeInput()
    const {tool} = scene
    const active = scene.page.panel.image
    const views = new Map(scene.panels.map(panel => [panel.image, panel.view]))
    const panels = data.panels.map(panel => restorePanel(scene, panel))
    for (const panel of panels) {
        if (panel.view && views.has(panel.image)) {
            panel.view = views.get(panel.image) ?? panel.view
        }
    }
    const index = panels.findIndex(panel => panel.image === active)
    scene.panels.splice(0, scene.panels.length, ...panels)
    document.querySelector('.image-list').replaceChildren()
    config.index.max = -1
    scene.refreshConfig(scene.panels, index < 0 ? data.index : index)
    if (tool !== 'select') {
        scene.page.setTool(tool)
    }
}

async function openDraft(scene) {
    const request = indexedDB.open('image-border-optimizer', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    const db = await read(request)
    db.onversionchange = () => db.close()
    const draft = await read(db.transaction('workspace').objectStore('workspace').get('current'))
    if (draft) {
        const sources = draft.panels.flatMap(panel => [panel.source, ...panel.layers.map(layer => layer.source)])
        await Promise.all(sources.filter(source => source?.file).map(async source => {
            images.set(source, await decodeImage(source.file, source.name))
        }))
        const panels = draft.panels.map(panel => restorePanel(scene, panel))
        scene.panels.splice(0, scene.panels.length, ...panels)
        config.index.value = draft.index
        scene.page.setZoom(draft.zoom)
    }

    let warned = false
    const failed = () => {
        if (!warned) {
            warned = true
            scene.message.error('Could not save this draft in the browser. Export your images before leaving.')
        }
    }
    return data => {
        try {
            const transaction = db.transaction('workspace', 'readwrite')
            transaction.onabort = failed
            transaction.objectStore('workspace').put(data, 'current')
            transaction.commit?.()
        } catch {
            failed()
        }
    }
}

export async function restoreDraft(scene) {
    let persist
    try {
        persist = await openDraft(scene)
    } catch {
        scene.message.warning('Browser storage is unavailable. Export your work before leaving.')
    }

    setupHistory(scene, () => snapshot(scene), data => restoreHistory(scene, data), persist)
    return config.index.value
}
