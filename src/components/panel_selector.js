import {icon} from "./icons"
import GenList from '../gen_optimizer/gen_list'
import {bindView} from '../gen_optimizer/gen_view'
import GenComponent from "../gen_optimizer/gen_component"
import {e} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import Sortable from "sortablejs"
import {openDialog} from "./dialog"

export default class PanelSelector extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.list = e('.image-list')
        this.views = new WeakMap()
        this.rows = new GenList(this.list, {
            create: () => this.createRow(),
            update: (row, panel, index) => this.views.get(row)({
                index,
                active: index === config.index.value,
                name: panel.image.dataset.name,
            }),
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
                    const next = index(target)
                    if (next !== config.index.value) {
                        control.savePanel()
                        control.switchPanel(next)
                    }
                },
                'action.delete': target => this.deleteImageWithDialog(index(target)),
                'action.download': target => control.downloadImages(index(target)),
                'action.copyImage': target => control.copyImage(index(target)),
            },
        }], this.signal)

        this.onCleanup(() => this.rows.render([]))
        this.listen(list, 'click', event => {
            const button = event.target.closest('button[data-value]')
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
            this.buildWith()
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
            handle: '.image-handle',
            ghostClass: 'image-ghost',
            swapThreshold: 1,
            fallbackTolerance: 3,
            onStart: () => this.control.savePanel(),
            onEnd: ({oldIndex, newIndex}) => {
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

    builder() {
        this.rows.render(this.control.panels)
    }

    createRow() {
        const row = document.createElement('div')
        row.className = 'image-block'
        row.dataset.value = 'config.index'
        row.innerHTML = `
            <i class="image-handle" title="Drag to reorder canvases" aria-hidden="true">${icon("grip")}</i>
            <button type="button" class="image-name" aria-keyshortcuts="F2 Enter"></button>
            <button type="button" aria-label="Export PNG" title="Export PNG" data-value="action.download">${icon("download")}</button>
            <button type="button" aria-label="Copy image" title="Copy image" data-value="action.copyImage">${icon("copy")}</button>
            <button type="button" aria-label="Delete canvas" title="Delete canvas" data-value="action.delete">${icon("delete")}</button>
        `

        const label = row.querySelector('.image-name')
        this.views.set(row, bindView({
            index: index => row.dataset.index = index,
            active: active => {
                row.classList.toggle('image-active', active)
                label.setAttribute('aria-current', String(active))
            },
            name: name => {
                label.textContent = name
                label.title = name + ' · Double-click or press Enter to rename'
            },
        }))

        return row
    }
}
