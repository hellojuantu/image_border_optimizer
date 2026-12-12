import FileSaver from 'file-saver'
import {snapshot, decodePanels} from '../scene/draft'
import {readBoard, writeBoard} from '../scene/board_file'
import {config} from '../config/config'

function isStarter(page) {
    const {image, shapes, paper} = page.panel
    return page.panels.length === 1 && !image.file && image.dataset.name === 'Whiteboard.png'
        && !shapes.length && !paper.grid && paper.color === '#ffffff'
}

export function bindBoardFiles(page) {
    const {scene} = page
    const input = document.getElementById('board-upload')
    let opening = false
    const busy = () => opening || page.exporting || page.optimizer.drawing || page.viewport.pan || document.querySelector('dialog[open]')

    async function open(file) {
        if (!file || busy()) {
            return
        }

        opening = true
        try {
            const data = await readBoard(file)
            const panels = await decodePanels(scene, data.panels)
            if (page.optimizer.drawing || page.viewport.pan || page.exporting || document.querySelector('dialog[open]')) {
                scene.message.warning('Finish the current action and open the board again.')
                return
            }

            page.savePanel()
            scene.saveDraft()
            if (isStarter(page)) {
                page.panels.length = 0
                document.querySelector('.image-list').replaceChildren()
                config.index.max = -1
            }

            page.addPanels(panels, page.panels.length + data.index)
            scene.saveDraft()
        } catch {
            scene.message.error('Could not open this board. Check the file and try again.')
        } finally {
            opening = false
        }
    }

    async function save() {
        if (busy()) {
            return
        }

        try {
            const name = page.panel.image.dataset.name.replace(/\.png$/i, '')
            FileSaver.saveAs(await writeBoard(snapshot(scene)), name + '.board')
        } catch {
            scene.message.error('Could not save this board.')
        }
    }

    input.onchange = () => {
        open(input.files[0])
        input.value = ''
    }
    document.querySelector('[data-open-board]').onclick = () => input.click()
    document.querySelector('[data-save-board]').onclick = save
    window.addEventListener('keydown', event => {
        const key = event.key.toLowerCase()
        if (event.defaultPrevented || event.isComposing || !(event.ctrlKey || event.metaKey)
            || event.altKey || event.shiftKey || !['o', 's'].includes(key)) {
            return
        }

        event.preventDefault()
        if (!event.repeat && !busy()) {
            if (key === 's') {
                save()
            } else {
                input.click()
            }
        }
    })
    return open
}
