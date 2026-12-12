import GenComponent from "../gen_optimizer/gen_component"
import {
    appendHtml,
    e,
    es,
    log,
    removeClassAll,
    removeWithCondition,
    sel
} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import Sortable from "sortablejs"
import NormalPopTips from "./normal_pop_tips"
import SettingPopTips from "./setting_pop_tips"

export default class PanelSelector extends GenComponent {
    constructor(control, w, h) {
        super(control.scene)
        this.control = control
        this.w = w
        this.h = h
        this.ratio = this.scene.optimizer.ratio
        this.popTips = NormalPopTips.new(this.scene)
        this.inputPopTips = SettingPopTips.new(this.scene, 'File name', 'width:200px;')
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
            {
                eventName: 'dblclick',
                className: sc.pageClass.images,
                configToEvents: {
                    "action.edit": function (target) {
                        let imageBlock = sel(sc.pageClass.imageBlock)
                        let index = target.closest(imageBlock).dataset.index
                        control.savePanel()
                        let v = parseInt(index)
                        let img = control.switchPanel(v)
                        self.inputPopTips.buildWith(target, function (updatedVal) {
                            updatedVal = updatedVal.trim()
                            if (!updatedVal) return
                            if (!updatedVal.toLowerCase().endsWith('.png')) {
                                updatedVal += '.png'
                            }
                            img.dataset.name = updatedVal
                            target.innerText = updatedVal
                        })
                    },
                }
            }
        ])

        this.setupSortable()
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
        let self = this
        let sc = self.scene
        this.popTips.buildWith(target, () => {
            if (es(imageBlock).length <= 1) {
                sc.message.info('Keep at least one canvas open.')
            } else {
                removeWithCondition(imageBlock, (e) => {
                    return e.dataset.index == delId
                })
                let bs = es(imageBlock)
                if (delId === config.index.value) self.control.textControl.closeInput()
                self.control.panelControl.delete(delId)
                config.index.max = self.panels.length - 1
                for (let i = 0; i < bs.length; i++) {
                    bs[i].dataset.index = i
                }
                if (delId == config.index.value) {
                    self.control.switchPanel(delId - 1 <= 0 ? 0 : delId - 1)
                } else if (delId < config.index.value) {
                    config.index.value -= 1
                }
                sc.message.success('Canvas deleted')
            }
        }, () => {
        })
    }

    handleGlobalClickEvent(event) {
        let target = event.target
        if (target.dataset.value !== 'action.delete' && this.popTips.show === true) {
            this.popTips.close()
        }
        if (target.dataset.value !== 'action.edit' && this.inputPopTips.show === true) {
            this.inputPopTips.close()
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
        log("panelSnapshots", panelSnapshots)
        let list = e(".image-list")
        let max = config.index.max
        for (let i = 0; i < panelSnapshots.length; i++) {
            let image = panelSnapshots[i].image
            image.dataset.index = i + max + 1
            let html = this.template(image)
            appendHtml(list, html)
            list.lastElementChild.querySelector('.image-name').textContent = image.dataset.name
            let canvas = es('.panel-canvas')[image.dataset.index]
            canvas.width = Math.floor(this.w * this.ratio)
            canvas.height = Math.floor(this.h * this.ratio)
            canvas.style.width = this.w + 'px'
            canvas.style.height = this.h + 'px'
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
                <div class="image-name-wrap"><span data-value="action.edit" class="image-name" title="Double-click to rename"></span></div>
                <div class="image-single-action">                   
                    <button type="button" aria-label="Export PNG" title="Export PNG" data-value="action.download">
                        <i class="el-icon-download" data-value="action.download"></i>
                    </button>
                    <button type="button" aria-label="Copy image" title="Copy image" data-value="action.copyImage">
                        <i class="el-icon-document-copy" data-value="action.copyImage"></i>
                    </button>
                    <button type="button" aria-label="Delete canvas" title="Delete canvas" data-value="action.delete">
                        <i class="el-icon-delete" data-value="action.delete"></i>
                    </button>
                </div>
            </div>
        </div>
        `
    }
}