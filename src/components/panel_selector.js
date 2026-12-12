import {renderPanel} from '../scene/render'
import {icon} from "./icons"
import GenList from '../gen_optimizer/gen_list'
import GenComponent from "../gen_optimizer/gen_component"
import {
    e,
    es,
    removeClassAll,
} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import Sortable from "sortablejs"
import {openDialog} from "./dialog"

export default class PanelSelector extends GenComponent {
    constructor(control, w, h) {
        super(control.scene)
        this.control = control
        this.w = w
        this.h = h
        this.list = e('.image-list')
        this.rows = new GenList(this.list, {
            create: panel => this.createRow(panel),
            update: (row, panel, index) => {
                row.dataset.index = index
                row.classList.toggle('image-active', index === config.index.value)
                const name = row.querySelector('.image-name')
                if (name.textContent !== panel.image.dataset.name) {
                    name.textContent = panel.image.dataset.name
                }
            },
        })
    }

    setupEvents() {
        const {scene, control, list} = this
        const index = target => Number(target.closest('.image-block').dataset.index)
        scene.registerGlobalEvents([{
            eventName: 'click',
            className: scene.pageClass.images,
            configToEvents: {
                'config.index': target => {
                    control.savePanel()
                    control.switchPanel(index(target))
                },
                'action.delete': target => this.deleteImageWithDialog(index(target)),
                'action.download': target => control.downloadImages(index(target)),
                'action.copyImage': target => control.copyImage(index(target)),
            },
        }], this.signal)
        this.onCleanup(() => this.rows.render([]))
        this.listen(list, 'click', event => {
            const button = event.target.closest('.image-single-action button')
            if (event.detail && button === document.activeElement) {
                button.blur()
            }
        })
        this.listen(list, 'dblclick', ({target}) => {
            if (target.matches('.image-name')) {
                this.renameCanvas(target)
            }
        })
        this.listen(list, 'keydown', event => {
            if (event.target.matches('.image-name') && ['Enter', 'F2'].includes(event.key)) {
                event.preventDefault()
                this.renameCanvas(event.target)
            }
        })
        this.setupSortable()
    }

    renameCanvas(target) {
        const index = Number(target.closest('.image-block').dataset.index)
        const image = this.control.panels[index].image
        const dialog = openDialog('Rename canvas', 'Rename', () => {
            const value = input.value.trim()
            const name = /\.png$/i.test(value) ? value : value + '.png'
            image.dataset.name = name
            target.textContent = name
        }, {compact: true})
        dialog.fields.innerHTML = '<input class="gen-input" id="pop-tips-input" aria-label="File name" autocomplete="off" required autofocus>'
        dialog.submit.dataset.value = 'action.updateConfig'
        const input = dialog.fields.firstElementChild
        input.value = image.dataset.name
        input.oninput = () => {
            dialog.submit.disabled = !input.value.trim().replace(/\.png$/i, '').trim()
        }
        dialog.show()
        input.setSelectionRange(0, input.value.replace(/\.png$/i, '').length)
    }

    setupSortable() {
        const sortable = Sortable.create(this.list, {
            draggable: '.image-block',
            handle: '.el-image',
            ghostClass: 'image-ghost',
            dragClass: 'image-dragger',
            swapThreshold: 1,
            fallbackTolerance: 3,
            onStart: () => {
                this.control.savePanel()
                removeClassAll('image-active')
                for (let div of es('.image-single-action')) {
                    div.classList.add('image-single-action-disable')
                }
            },
            onEnd: ({oldIndex, newIndex}) => {
                setTimeout(() => {
                    for (let div of es('.image-single-action')) {
                        div.classList.remove('image-single-action-disable')
                    }
                }, 300)
                if (oldIndex !== newIndex) {
                    this.control.movePanel(oldIndex, newIndex)
                }

                this.control.switchPanel(newIndex)
            },
        })
        this.onCleanup(() => sortable.destroy())
    }

    deleteImageWithDialog(delId) {
        if (this.control.panels.length === 1) {
            this.scene.message.info('Keep at least one canvas open.')
            return
        }

        const dialog = openDialog('Delete this canvas?', 'Delete', () => {
            const active = config.index.value
            if (delId === active) {
                this.control.textControl.closeInput()
            }

            this.control.panelControl.delete(delId)
            if (delId === active) {
                this.control.switchPanel(Math.max(0, active - 1))
            } else {
                if (delId < active) {
                    config.index.value--
                }

                this.buildWith()
            }

            this.control.optimizer.requestDraw()
            this.scene.message.success('Canvas deleted')
        }, {compact: true, destructive: true})
        const name = document.createElement('p')
        name.textContent = this.control.panels[delId].image.dataset.name
        dialog.fields.append(name)
        dialog.show()
    }

    sizePreview(canvas) {
        canvas.width = Math.floor(this.w * this.control.ratio)
        canvas.height = Math.floor(this.h * this.control.ratio)
        canvas.style.width = this.w + 'px'
        canvas.style.height = this.h + 'px'
    }

    resizePreviews() {
        es('.panel-canvas').forEach((canvas, index) => {
            this.sizePreview(canvas)
            renderPanel(this.control.panels[index], this.control.ratio, canvas)
        })
    }

    builder() {
        this.rows.render(this.control.panels)
    }

    createRow(panel) {
        const row = document.createElement('div')
        row.className = 'block image-block'
        row.dataset.value = 'config.index'
        row.dataset.type = panel.image.dataset.type
        row.innerHTML = `
            <div class="el-image" data-value="config.index" style="width: ${this.w}px; height: ${this.h}px; display: block; margin: auto;">
                <canvas data-value="config.index" class="el-image__inner editor edit canvas-area panel-canvas"></canvas>
            </div>
            <div class="image-action-wrap">
                <div class="image-name-wrap"><span data-value="action.edit" class="image-name" tabindex="0" title="Double-click or press Enter to rename"></span></div>
                <div class="image-single-action">
                    <button type="button" aria-label="Export PNG" title="Export PNG" data-value="action.download">
                        <i data-value="action.download">${icon("download")}</i>
                    </button>
                    <button type="button" aria-label="Copy image" title="Copy image" data-value="action.copyImage">
                        <i data-value="action.copyImage">${icon("copy")}</i>
                    </button>
                    <button type="button" aria-label="Delete canvas" title="Delete canvas" data-value="action.delete">
                        <i data-value="action.delete">${icon("delete")}</i>
                    </button>
                </div>
            </div>
        `
        const canvas = row.querySelector('.panel-canvas')
        this.sizePreview(canvas)
        renderPanel(panel, this.control.ratio, canvas)
        return row
    }
}
