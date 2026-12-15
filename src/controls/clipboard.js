import {genRandomString, newId} from '../gen_optimizer/gen_utils'
import {cloneLayers} from '../scene/draft'
import {config} from '../config/config'
import {layerName} from '../scene/layers'
import {shapeBounds} from './selection'
import {copyStyle, pasteStyle} from './layer_style'
import GenText from '../gen_optimizer/gen_text'

const layerFormat = 'application/x-inktack'

async function readType(item, type) {
    try {
        return await item.getType(type)
    } catch (error) {
        if (error.name !== 'NotFoundError') {
            throw error
        }
    }
}

async function* imageFiles(item) {
    for (const type of item.types.filter(type => type.startsWith('image/'))) {
        const blob = await readType(item, type)
        if (blob) {
            yield new File([blob], `clipboard_${genRandomString(5)}.png`, {type})
        }
    }
}

export function bindClipboard(page) {
    const {shapeControl, scene} = page
    let copied
    let style
    const ignored = event => event.defaultPrevented || page.optimizer.drawing
        || event.target.closest('input, textarea, select, dialog, [contenteditable], [role=dialog], [role=listbox], [role=search]')

    function copySelectionStyle() {
        style = copyStyle(shapeControl.selectedLayers()[0])
        scene.message.success('Style copied')
    }

    function pasteSelectionStyle() {
        if (!style || shapeControl.selection.hasLocked) {
            return
        }

        for (const shape of shapeControl.selection.items) {
            pasteStyle(shape, style)
            shape.update()
        }

        shapeControl.showProperties()
    }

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
            copySelectionStyle()
        } else {
            pasteSelectionStyle()
        }
    })

    function copy(event) {
        if (!event.clipboardData || ignored(event) || page.textControl.inputOpen
            || !shapeControl.selection.items.size || !window.getSelection().isCollapsed) {
            return
        }

        const selected = shapeControl.selectedLayers()
        const text = selected.map(layerName)
        copied = {id: newId(), shapes: shapeControl.copySelection()}
        event.clipboardData.setData(layerFormat, copied.id)
        event.clipboardData.setData('text/plain', text.join('\n'))
        event.preventDefault()
        if (event.type === 'cut' && !shapeControl.selection.hasLocked) {
            scene.saveDraft()
            shapeControl.deleteSelection()
            scene.saveDraft({separate: true})
        }
    }

    function insert(shapes, position) {
        const select = page.prepareInsertion()
        const bounds = shapeBounds(shapes)
        const {x, y} = position ?? page.viewport.centerItem(bounds.w, bounds.h)
        if (select) {
            scene.saveDraft()
        }

        shapeControl.insertLayers(shapes, x - bounds.x, y - bounds.y, select)
        if (select) {
            scene.saveDraft({separate: true})
        }
    }

    function pasteLayers(position) {
        insert(cloneLayers(scene, copied.shapes), position)
    }

    function hasCopiedLayers(id) {
        return copied && id === copied.id
    }

    function paste({id, text}, position) {
        if (hasCopiedLayers(id)) {
            pasteLayers(position)
        } else if (text?.trim()) {
            const label = new GenText(scene, text.replace(/\r\n?/g, '\n'), 0, 0)
            label.font = config.textFont.default
            label.color = config.textColor.default
            label.idle()
            label.update()
            insert([label], position)
        } else {
            return false
        }

        return true
    }

    async function readClipboard({position, imagesOnly}) {
        const visit = page.canvasVisit
        let text
        let id
        try {
            const items = await navigator.clipboard.read()
            const images = items.filter(item => item.types.some(type => type.startsWith('image/')))
            if (images.length) {
                if (!page.canInsert(visit) || await page.importImageItems(images.map(imageFiles), position)) {
                    return
                }
            }

            if (!imagesOnly) {
                const layers = items.find(item => item.types.includes(layerFormat))
                const plain = items.find(item => item.types.includes('text/plain'))
                if (layers) {
                    id = await (await readType(layers, layerFormat))?.text()
                }

                if (plain && !hasCopiedLayers(id)) {
                    text = await (await readType(plain, 'text/plain'))?.text()
                }
            }
        } catch {
            scene.message.error('Could not read the clipboard. Check your browser permissions.')
            return
        }

        if (!page.canInsert(visit)) {
            return
        }

        if (!paste({id, text}, position)) {
            scene.message.warning(imagesOnly ? 'The clipboard contains no images.' : 'Nothing to paste.')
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
        if (images.length) {
            page.importImages(images)
            event.preventDefault()
        } else if (paste({id: data.getData(layerFormat), text: data.getData('text/plain')})) {
            event.preventDefault()
        }
    })

    return {
        get hasStyle() {
            return !!style
        },
        get hasLayers() {
            return !!copied
        },
        copyStyle: copySelectionStyle,
        pasteStyle: pasteSelectionStyle,
        pasteLayers,
        paste: position => readClipboard({position}),
        pasteImage: () => readClipboard({imagesOnly: true}),
    }
}
