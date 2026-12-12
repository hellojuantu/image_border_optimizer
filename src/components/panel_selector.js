import {icon} from "./icons"
import GenComponent from "../gen_optimizer/gen_component"
import {
    appendHtml,
    e,
    es,
    removeClassAll,
    sel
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
    }

    static new(...args) {
        return new this(...args)
    }

    setupEvents() {
        super.setupEvents()
        let control = this.control
        let self = this
        let sc = self.scene
        sc.registerGlobalEvents([
            {
                eventName: 'click',
                className: sc.pageClass.images,
                configToEvents: {
                    "config.index": function (target) {
                        let imageBlock = sel(sc.pageClass.imageBlock)
                        let index = target.closest(imageBlock).dataset.index
                        control.savePanel()
                        let v = parseInt(index)
                        control.switchPanel(v)
                    },
                    "action.delete": function (target) {
                        let imageBlock = sel(sc.pageClass.imageBlock)
                        let outer = target.closest(imageBlock)
                        let delId = parseInt(outer.dataset.index)
                        self.deleteImageWithDialog(target, imageBlock, delId)
                    },
                    "action.download": function (target) {
                        const block = target.closest(sel(sc.pageClass.imageBlock))
                        return control.downloadImages(Number(block.dataset.index))
                    },
                    "action.copyImage": async function (target) {
                        let imageBlock = sel(sc.pageClass.imageBlock)
                        let index = target.closest(imageBlock).dataset.index
                        control.savePanel()
                        let v = parseInt(index)
                        control.switchPanel(v)
                        await self.control.copyImage()
                    }
                }
            },
        ])

        const list = e(sel(sc.pageClass.images))
        list.addEventListener('dblclick', ({target}) => {
            if (target.matches('.image-name')) {
                this.renameCanvas(target)
            }
        })
        list.addEventListener('keydown', event => {
            if (event.target.matches('.image-name') && ['Enter', 'F2'].includes(event.key)) {
                event.preventDefault()
                this.renameCanvas(event.target)
            }
        })
        this.setupSortable()
    }

    renameCanvas(target) {
        const index = Number(target.closest('.image-block').dataset.index)
        const image = this.panels[index].image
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
        let self = this
        let sc = self.scene
        let el = e(sel(sc.pageClass.images))
        Sortable.create(el, {
            draggable: '.image-block',
            handle: '.el-image',
            ghostClass: 'image-ghost',
            dragClass: 'image-dragger',
            swapThreshold: 1,
            fallbackTolerance: 3,
            onStart: function (evt) {
                self.control.savePanel()
                removeClassAll('image-active')
                for (let div of es('.image-single-action')) {
                    div.classList.add('image-single-action-disable')
                }
            },
            onEnd: function (evt) {
                let oldIndex = evt.oldIndex
                let newIndex = evt.newIndex
                setTimeout(() => {
                    for (let div of es('.image-single-action')) {
                        div.classList.remove('image-single-action-disable')
                    }
                }, 300)
                if (oldIndex === newIndex) {
                    self.control.switchPanel(newIndex)
                    return
                }

                self.control.movePanel(oldIndex, newIndex)
                let bs = es(sel(sc.pageClass.imageBlock))
                for (let i = 0; i < bs.length; i++) {
                    bs[i].dataset.index = i
                }
                self.control.switchPanel(newIndex)
            },
        })
    }

    deleteImageWithDialog(target, imageBlock, delId) {
        if (this.panels.length === 1) {
            this.scene.message.info('Keep at least one canvas open.')
            return
        }

        const dialog = openDialog('Delete this canvas?', 'Delete', () => {
            target.closest(imageBlock).remove()
            const active = config.index.value
            if (delId === active) {
                this.control.textControl.closeInput()
            }

            this.control.panelControl.delete(delId)
            config.index.max = this.panels.length - 1
            es(imageBlock).forEach((block, i) => {
                block.dataset.index = i
            })
            if (delId === active) {
                this.control.switchPanel(Math.max(0, active - 1))
            } else if (delId < active) {
                config.index.value--
            }

            this.optimizer.requestDraw()
            this.scene.message.success('Canvas deleted')
        }, {compact: true, destructive: true})
        const name = document.createElement('p')
        name.textContent = this.panels[delId].image.dataset.name
        dialog.fields.append(name)
        dialog.show()
    }

    sizePreview(canvas) {
        canvas.width = Math.floor(this.w * this.ratio)
        canvas.height = Math.floor(this.h * this.ratio)
        canvas.style.width = this.w + 'px'
        canvas.style.height = this.h + 'px'
    }

    resizePreviews() {
        for (const canvas of es('.panel-canvas')) {
            const old = document.createElement('canvas')
            old.width = canvas.width
            old.height = canvas.height
            old.getContext('2d').drawImage(canvas, 0, 0)
            this.sizePreview(canvas)
            this.preview(canvas.getContext('2d'), old)
        }
    }

    preview(context, image) {
        const {width, height} = context.canvas
        const scale = Math.min(width / image.width, height / image.height)
        const w = image.width * scale
        const h = image.height * scale
        context.clearRect(0, 0, width, height)
        context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
    }

    builder(panelSnapshots) {
        let list = e(".image-list")
        let max = config.index.max
        for (let i = 0; i < panelSnapshots.length; i++) {
            let image = panelSnapshots[i].image
            image.dataset.index = i + max + 1
            let html = this.template(image)
            appendHtml(list, html)
            list.lastElementChild.querySelector('.image-name').textContent = image.dataset.name
            let canvas = es('.panel-canvas')[image.dataset.index]
            this.sizePreview(canvas)
            const ctx = canvas.getContext('2d')
            if (image.dataset.type !== 'default_blank') {
                this.preview(ctx, image)
            }
        }
        removeClassAll('image-active')
        for (let block of es('.image-block')) {
            let v = config.index.value
            if (block.dataset.index == v) {
                block.classList.add('image-active')
            }
        }
    }

    template(image) {
        let index = image.dataset.index
        let type = image.dataset.type
        return `
        <div class="block image-block" data-value="config.index" data-index="${index}" data-type="${type}">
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
        </div>
        `
    }
}
