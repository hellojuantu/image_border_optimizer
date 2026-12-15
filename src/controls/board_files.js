import FileSaver from 'file-saver'

import {showExportImage} from '../components/export_image'
import {confirmOpenBoard} from '../components/open_board'
import {shapeBounds} from './selection'
import {shortcutLabel} from './shortcuts'
import {cloneLayers, snapshot, decodeBoard} from '../scene/draft'
import {checkBoardPositions, readBoard, writeBoard} from '../scene/board_file'

export function bindBoardFiles(page) {
    const {scene} = page
    let opening = false
    const busy = () => !scene.saveDraft || page.optimizer.drawing
        || page.viewport.pan || document.querySelector('dialog[open]')

    async function open(file, {dropped = false, insertAt} = {}) {
        if (!file || opening || busy()) {
            return
        }

        const visit = page.canvasVisit
        opening = true
        try {
            const data = await readBoard(file)
            const board = await decodeBoard(scene, data)
            if (!page.isCurrentVisit(visit)) {
                return
            }

            if (busy()) {
                scene.message.warning('Finish the current action and open the board again.')
                return
            }

            const bounds = insertAt && shapeBounds(board.shapes)
            const dx = bounds ? insertAt.x - bounds.x - bounds.w / 2 : 0
            const dy = bounds ? insertAt.y - bounds.y - bounds.h / 2 : 0
            checkBoardPositions(board.shapes, dx, dy)

            page.finishEditing()
            scene.saveDraft()
            if (bounds) {
                const copies = cloneLayers(scene, board.shapes)
                page.shapeControl.insertLayers(copies, dx, dy, page.prepareInsertion())
            } else if (!insertAt) {
                page.showBoard(board)
                if (dropped) {
                    scene.message.success(`Board replaced. Press ${shortcutLabel('undo')} to undo.`, 8000)
                }
            }

            scene.saveDraft()
        } catch {
            scene.message.error('Could not open this board. Check the file and try again.')
        } finally {
            opening = false
        }
    }

    function save() {
        if (!opening && !busy()) {
            downloadBoard()
        }
    }

    function downloadBoard() {
        try {
            if (page.shapeControl.crop) {
                page.shapeControl.finishCrop(true)
            }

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

    function chooseBoard() {
        if (opening || busy()) {
            return
        }

        const chooseFile = () => page.pickers.board.current.click()
        if (page.panel.shapes.some(shape => !shape.isDeleted()) || page.textControl.inputOpen) {
            confirmOpenBoard(scene.lifetime.signal, chooseFile, downloadBoard)
        } else {
            chooseFile()
        }
    }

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

    return {chooseBoard, open, save, saveCopy: downloadBoard, exportImage, shortcut}
}
