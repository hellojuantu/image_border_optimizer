import {config} from '../config/config'
import {decodeImage} from './images'
import GenRect from '../gen_optimizer/gen_rect'
import GenCircle from '../gen_optimizer/gen_circle'
import GenText from '../gen_optimizer/gen_text'
import GenImage from '../gen_optimizer/gen_image'
import GenLine from '../gen_optimizer/gen_line'
import GenArrow from '../gen_optimizer/gen_arrow'

const types = {rect: GenRect, circle: GenCircle, text: GenText, image: GenImage, line: GenLine, arrow: GenArrow}
const keys = new Map(Object.entries(types).map(([key, type]) => [type, key]))

function read(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

function imageData(image) {
    return {name: image.dataset.name, file: image.file}
}

function layerData(shape) {
    const type = keys.get(shape.constructor)
    const {x, y, w, h, color, border, fill, text, font, fromX, fromY, toX, toY} = shape
    if (type === 'text') return {type, x, y, color, text, font}
    if (type === 'line' || type === 'arrow') return {type, fromX, fromY, toX, toY, color, border}
    const layer = {type, x, y, w, h, color, border, fill}
    if (shape.image) layer.source = imageData(shape.image)
    return layer
}

async function restoreLayer(scene, {type, source, ...data}) {
    const Shape = types[type]
    let shape
    if (type === 'image') {
        shape = new GenImage(scene, data.x, data.y, await decodeImage(source.file, source.name))
    } else if (type === 'text') {
        shape = new GenText(scene, data.text, data.x, data.y)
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

function snapshot(scene) {
    const panels = scene.panels.map(({image, width, height, frame, shapes, points}) => ({
        source: imageData(image),
        width,
        height,
        frame: Object.fromEntries(Object.entries(frame).map(([key, field]) => [key, field.value])),
        points: points.map(({x, y, status, color, lineWidth}) => ({x, y, status, color, lineWidth})),
        layers: shapes.filter(shape => !shape.isDeleted() && !shape.isCreating()).map(shape => ({...layerData(shape), groupId: shape.groupId})),
    }))
    const index = config.index.value
    const {textControl} = scene.page
    if (textControl.inputOpen) {
        const layers = panels[index].layers
        const input = document.getElementById(textControl.inputId)
        const {x, y, value, font} = input.dataset
        const layer = {type: 'text', groupId: textControl.editing?.groupId, text: value, x: Number(x), y: Number(y), font, color: config.textColor.value}
        const position = scene.panels[index].shapes.indexOf(textControl.editing)
        if (position >= 0) layers.splice(position, 1)
        if (value.trim()) layers.splice(Math.max(0, position), 0, layer)
    }
    return {panels, index, zoom: config.zoom.value}
}

async function restorePanel(scene, {source, width, height, frame, points, layers}) {
    const image = source.file ? await decodeImage(source.file, source.name) : undefined
    const panel = scene.optimizer.createPanel(image)
    panel.image.dataset.name = source.name
    panel.width = width
    panel.height = height
    panel.points = points
    for (const [key, value] of Object.entries(frame)) {
        if (panel.frame[key]) panel.frame[key].value = value
    }
    panel.shapes = await Promise.all(layers.map(layer => restoreLayer(scene, layer)))
    return panel
}

export async function restoreDraft(scene) {
    const request = indexedDB.open('image-border-optimizer', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    const db = await read(request)
    db.onversionchange = () => db.close()
    const draft = await read(db.transaction('workspace').objectStore('workspace').get('current'))
    if (draft) {
        const panels = await Promise.all(draft.panels.map(panel => restorePanel(scene, panel)))
        scene.panels.splice(0, scene.panels.length, ...panels)
        scene.page.setZoom(draft.zoom)
    }

    let last
    const save = () => {
        if (scene.page.exporting || scene.optimizer.drawing) return
        const data = snapshot(scene)
        const signature = JSON.stringify(data)
        if (signature === last) return
        const failed = () => {
            last = null
            scene.message.error('Could not save this draft in the browser. Export your images before leaving.')
        }
        try {
            const transaction = db.transaction('workspace', 'readwrite')
            transaction.onabort = failed
            transaction.objectStore('workspace').put(data, 'current')
            transaction.commit?.()
            last = signature
        } catch {
            failed()
        }
    }
    scene.saveDraft = save
    window.addEventListener('pagehide', save)
    for (const type of ['input', 'submit', 'click', 'pointerup', 'dragend', 'keyup']) {
        document.addEventListener(type, save)
    }
    return draft?.index ?? 0
}
