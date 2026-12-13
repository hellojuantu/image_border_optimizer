import {newId} from '../gen_optimizer/gen_utils'
import {cloneLayers} from '../scene/draft'
import {config} from '../config/config'
import {layerId, layers} from '../scene/layers'
import {shapeBounds} from './selection'
import {copyStyle, pasteStyle} from './layer_style'
import GenText from '../gen_optimizer/gen_text'

const layerFormat = 'application/x-image-border-optimizer'

export function bindClipboard(page) {
    const {shapeControl, scene} = page
    let copied
    let style
    const ignored = event => event.defaultPrevented || page.exporting || page.optimizer.drawing
        || event.target.closest('input, textarea, select, dialog, [contenteditable], [role=dialog], [role=listbox]')

    scene.listen(document, 'keydown', event => {
        if (!(event.ctrlKey || event.metaKey) || !event.altKey || !['KeyC', 'KeyV'].includes(event.code)
            || event.isComposing || ignored(event) || page.textControl.inputOpen || !shapeControl.selection.items.size) {
            return
        }

        event.preventDefault()
        if (event.repeat) {
            return
        }

        if (event.code === 'KeyC') {
            style = copyStyle(shapeControl.selectedLayers()[0])
            scene.message.success('Style copied')
        } else if (style && !shapeControl.selection.hasLocked) {
            for (const shape of shapeControl.selection.items) {
                pasteStyle(shape, style)
                shape.update()
            }

            shapeControl.showProperties()
        }
    })

    function copy(event) {
        if (!event.clipboardData || ignored(event) || page.textControl.inputOpen
            || !shapeControl.selection.items.size || !window.getSelection().isCollapsed) {
            return
        }

        const selected = shapeControl.selectedLayers()
        const text = selected.map(shape => shape.text || shape.label?.text || shape.image?.dataset.name || layers[layerId(shape)].name)
        copied = {id: newId(), shapes: shapeControl.copySelection()}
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
        if (!event.clipboardData || ignored(event)) {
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
        page.prepareInsertion()
        const bounds = shapeBounds(shapes)
        const {x, y} = page.viewport.centerItem(bounds.w, bounds.h)
        shapeControl.insertLayers(shapes, x - bounds.x, y - bounds.y)
    })
}
