import {newId} from '../gen_optimizer/gen_utils'
import {cloneLayers} from '../scene/draft'
import {config} from '../config/config'
import {layerId, layers} from '../scene/layers'
import {shapeBounds} from './selection'
import GenText from '../gen_optimizer/gen_text'

const layerFormat = 'application/x-image-border-optimizer'

export function bindClipboard(page) {
    const {shapeControl, scene} = page
    let copied
    const ignored = event => event.defaultPrevented || !event.clipboardData || page.exporting || page.optimizer.drawing
        || event.target.closest('input, textarea, dialog, [contenteditable], [role=dialog], [role=listbox]')

    function copy(event) {
        if (ignored(event) || page.textControl.inputOpen || !shapeControl.selection.items.size || !window.getSelection().isCollapsed) {
            return
        }

        const selected = shapeControl.selectedLayers()
        const text = selected.map(shape => shape.text || shape.label?.text || shape.image?.dataset.name || layers[layerId(shape)].name)
        copied = {id: newId(), shapes: cloneLayers(scene, selected)}
        event.clipboardData.setData(layerFormat, copied.id)
        event.clipboardData.setData('text/plain', text.join('\n'))
        event.preventDefault()
        if (event.type === 'cut' && !shapeControl.selection.hasLocked) {
            shapeControl.deleteSelection()
        }
    }

    scene.listen(document, 'copy', copy)
    scene.listen(document, 'cut', copy)
    scene.listen(document, 'paste', event => {
        if (ignored(event)) {
            return
        }

        const data = event.clipboardData
        const images = Array.from(data.files).filter(file => file.type.startsWith('image/'))
        const text = data.getData('text/plain')
        let shapes
        if (images.length) {
            event.preventDefault()
            page.handleImageUpload(images, {center: true})
            return
        } else if (copied && data.getData(layerFormat) === copied.id) {
            shapes = cloneLayers(scene, copied.shapes)
        } else if (text.trim()) {
            const label = new GenText(scene, text.replace(/\r\n?/g, '\n'), 0, 0)
            label.font = config.textFont.default
            label.color = config.textColor.default
            label.idle()
            label.update()
            shapes = [label]
        } else {
            return
        }

        event.preventDefault()
        page.setTool('select')
        const bounds = shapeBounds(shapes)
        const {x, y} = page.viewport.centerItem(bounds.w, bounds.h)
        shapeControl.insertLayers(shapes, x - bounds.x, y - bounds.y)
    })
}
