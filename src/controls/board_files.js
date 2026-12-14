import FileSaver from 'file-saver'

import {showExportImage} from '../components/export_image'
import {snapshot, decodePanels} from '../scene/draft'
import {readBoard, writeBoard} from '../scene/board_file'

function isStarter(page) {
    const {name, shapes, paper} = page.panel
    return page.panels.length === 1 && name === 'Whiteboard.png'
        && !shapes.length && !paper.grid && paper.color === '#ffffff'
}

export function bindBoardFiles(page) {
    const {scene} = page
    let opening = false
    const busy = () => !page.canvasVisit || page.exporting || page.optimizer.drawing
        || page.viewport.pan || document.querySelector('dialog[open]')

    async function open(file) {
        if (!file || opening || busy()) {
            return
        }

        opening = true
        try {
            const data = await readBoard(file)
            const panels = await decodePanels(scene, data.panels)
            if (scene.lifetime.signal.aborted) {
                return
            }

            if (busy()) {
                scene.message.warning('Finish the current action and open the board again.')
                return
            }

            scene.getComponent('attribute').commitEdit()
            page.savePanel()
            scene.saveDraft()
            if (isStarter(page)) {
                page.panels.length = 0
            }

            page.addPanels(panels, page.panels.length + data.index)
            scene.saveDraft()
        } catch {
            scene.message.error('Could not open this board. Check the file and try again.')
        } finally {
            opening = false
        }
    }

    function prepareOutput() {
        if (opening || busy()) {
            return false
        }

        scene.getComponent('attribute').commitEdit()
        return true
    }

    function save() {
        if (!prepareOutput()) {
            return
        }

        try {
            const name = page.panel.name.replace(/\.png$/i, '')
            FileSaver.saveAs(writeBoard(snapshot(scene)), name + '.board')
        } catch {
            scene.message.error('Could not save this board.')
        }
    }

    function exportImage(event, target) {
        if (!prepareOutput()) {
            return
        }

        page.prepareExport()
        if (event?.detail) {
            page.canvas.focus({preventScroll: true})
        }

        showExportImage(page, target)
    }

    const chooseBoard = () => page.pickers.board.current.click()

    function shortcut(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || !(event.ctrlKey || event.metaKey) || event.altKey) {
            return null
        }

        const key = event.key.toLowerCase()
        if (event.shiftKey) {
            return key === 'e' ? exportImage : null
        }

        if (key === 's') {
            return save
        }

        return key === 'o' ? chooseBoard : null
    }

    scene.listen(window, 'keydown', event => {
        const action = shortcut(event)
        if (!action) {
            return
        }

        event.preventDefault()
        if (!event.repeat && !busy()) {
            action()
        }
    })

    return {open, save, exportImage, shortcut}
}
