import FileSaver from 'file-saver'

import {showExportImage} from '../components/export_image'
import {snapshot, decodeBoard} from '../scene/draft'
import {readBoard, writeBoard} from '../scene/board_file'

export function bindBoardFiles(page) {
    const {scene} = page
    let opening = false
    const busy = () => !scene.saveDraft || page.optimizer.drawing
        || page.viewport.pan || document.querySelector('dialog[open]')

    async function open(file) {
        if (!file || opening || busy()) {
            return
        }

        opening = true
        try {
            const data = await readBoard(file)
            const board = await decodeBoard(scene, data)
            if (scene.lifetime.signal.aborted) {
                return
            }

            if (busy()) {
                scene.message.warning('Finish the current action and open the board again.')
                return
            }

            page.finishEditing()
            scene.saveDraft()
            page.showBoard(board)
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

    function exportImage(event) {
        if (opening || busy()) {
            return
        }

        page.finishEditing()
        if (event?.detail) {
            page.canvas.focus({preventScroll: true})
        }

        showExportImage(page)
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
