import {showExportImage} from '../components/export_image'
import FileSaver from 'file-saver'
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
    const busy = () => page.exporting || page.optimizer.drawing || page.viewport.pan || document.querySelector('dialog[open]')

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

    function save() {
        if (opening || busy()) {
            return
        }

        try {
            const name = page.panel.name.replace(/\.png$/i, '')
            FileSaver.saveAs(writeBoard(snapshot(scene)), name + '.board')
        } catch {
            scene.message.error('Could not save this board.')
        }
    }

    function exportImage() {
        if (opening || busy()) {
            return
        }

        page.prepareExport()
        showExportImage(page)
    }

    scene.listen(window, 'keydown', event => {
        const key = event.key.toLowerCase()
        const supported = event.shiftKey ? key === 'e' : key === 'o' || key === 's'
        if (!supported || event.defaultPrevented || event.isComposing || !(event.ctrlKey || event.metaKey) || event.altKey) {
            return
        }

        event.preventDefault()
        if (!event.repeat && !busy()) {
            if (key === 'e') {
                exportImage()
            } else if (key === 's') {
                save()
            } else {
                page.pickers.board.current.click()
            }
        }
    })

    return {open, save, exportImage}
}
