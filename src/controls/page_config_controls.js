import GenControls from "../gen_optimizer/gen_controls"
import Attribute from "../components/attribute"
import LayerList from "../components/layer_list"
import PanelSelector from "../components/panel_selector"
import {API_SERVER, config, persistedConfig, uploadConfig} from "../config/config"
import {
    base64ToBlob,
    bind,
    e,
    es,
    genRandomString,
    log,
    parseBoolean,
    removeClassAllWithCallback,
    scrollToBottom,
    sel
} from "../gen_optimizer/gen_utils"
import GenPoint from "../gen_optimizer/gen_point"
import GenText from "../gen_optimizer/gen_text"
import FileSaver from "file-saver"
import {exportBatch} from "./export_batch"
import {showSettings} from "../components/setting_dialog"

export default class PageConfigControls extends GenControls {
    constructor(scene, panelControl, penControl, textControl, shapeControl) {
        super(scene)
        this.panelControl = panelControl
        this.penControl = penControl
        this.textControl = textControl
        this.shapeControl = shapeControl
        this.setup()
        this.setupCorsorEvent()
        this.setupMoveEvent()
        this.setupDraggerEvent()
        this.setupUploadImageEvent()
    }

    setup() {
        let self = this
        let sc = self.scene

        sc.registerPageClass({
            "button": 'gen-auto-button',
            "canvas": 'content',
            "drawer": 'gen-switch-drawer',
            "home": "home",
            'attribute': "gen-attribute",
            'input': 'gen-input',
            'images': 'image-list',
            'imageBlock': 'image-block',
            'shapeActive': 'shape-active',
            'zoom': 'canvas-zoom',
            'canvasHW': 'canvas-hw',
        })

        sc.bindComponent('attribute', Attribute.new(this))
        sc.bindComponent('layers', new LayerList(this))
        let panelWidth = 188
        let panelHeight = 100
        sc.bindComponent('panelSelector', PanelSelector.new(this, panelWidth, panelHeight))
        bind('[data-value="action.uploadImageButton"]', 'click', function () {
            e("#image-upload-input").click()
        })

        bind('#image-upload-input', 'change', function (event) {
            let files = event.target.files
            if (files.length > 0) {
                self.handleImageUpload(files)
            }
            event.target.value = '' // Reset input value to allow re-uploading the same file
        })

        sc.registerGlobalEvents([
            {
                eventName: "click",
                className: sc.pageClass.button,
                configToEvents: {
                    "action.fit": () => {
                        const {canvasArea, canvas, ratio} = this
                        const style = getComputedStyle(canvasArea)
                        const width = canvasArea.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
                        const height = canvasArea.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
                        this.setZoom(Math.max(1, Math.floor(100 * Math.min(1, width * ratio / canvas.width, height * ratio / canvas.height))))
                    },
                    "config.preButton": function () {
                        if (config.index.value > 0) {
                            self.savePanel()
                            let v = config.index.value - 1
                            self.switchPanel(v)
                        }
                    },
                    "config.nextButton": function () {
                        if (config.index.value < self.panels.length - 1) {
                            self.savePanel()
                            let v = config.index.value + 1
                            self.switchPanel(v)
                        }
                    },
                    "config.penClearButton": function () {
                        self.panel.points.length = 0
                        self.textControl.closeInput()
                        self.panel.shapes.length = 0
                        self.shapeControl.refreshLayers()
                        self.scene.message.success('Canvas cleared')
                    },
                    "action.newBlank": function () {
                        self.shapeControl.removeDraggers()
                        self.addPanels([self.optimizer.createPanel()])
                        self.scene.message.success('Canvas created')
                    },
                    "action.downloadImagesButton": async function () {
                        await self.downloadImages()
                    },
                    "action.loadFromClipboard": async function () {
                        const files = []
                        try {
                            for (const item of await navigator.clipboard.read()) {
                                const type = item.types.find(type => type.startsWith('image/'))
                                if (!type) continue
                                const blob = await item.getType(type)
                                files.push(new File([blob], `clipboard_${genRandomString(5)}.png`, {type}))
                            }
                        } catch {
                            sc.message.error('Could not read the clipboard. Check your browser permissions.')
                            return
                        }
                        if (!files.length) {
                            sc.message.warning('The clipboard contains no images.')
                            return
                        }
                        await self.handleImageUpload(files)
                    },
                    "action.showCompressApiSetting": function () {
                        showSettings(sc)
                    },
                },
            },
            {
                eventName: "click",
                className: sc.pageClass.drawer,
                before: function (bindVar, target) {
                    log("drawer", bindVar, target)
                    let shapeActive = sc.pageClass.shapeActive
                    removeClassAllWithCallback(shapeActive, (e) => {
                        e.setAttribute('aria-pressed', 'false')
                        let bindVar = e.dataset.value
                        config[bindVar.split('.')[1]].value = false
                    })
                    target.classList.add(shapeActive)
                    target.setAttribute('aria-pressed', 'true')
                    config[bindVar.split('.')[1]].value = parseBoolean(target.classList.contains(shapeActive))
                    self.shapeControl.removeDraggers()
                },
                configToEvents: {
                    "config.penEnabled": function (target) {
                        sc.getComponent('attribute').buildWith(GenPoint.defaultConfigAttribute())
                    },
                    "config.textInputEnabled": function (target) {
                        sc.getComponent('attribute').buildWith(GenText.defaultConfigAttribute())
                    },
                    "config.shapeEnabled": function (target) {
                        let shape = config.shapeSelect.value = target.dataset.shape
                        let att = self.shapeControl.shapeTypes[shape].defaultConfigAttribute()
                        sc.getComponent('attribute').buildWith(att)
                    },
                    "config.defaultPointerEnable": function (target) {
                        sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
                    }
                }
            },
            {
                eventName: 'input',
                className: sc.pageClass.zoom,
                configToEvents: {
                    "action-zoom": function (target) {
                        if (target.valueAsNumber >= 1) self.setZoom(target.valueAsNumber)
                    },
                },
            },
            {
                eventName: 'input',
                className: sc.pageClass.canvasHW,
                configToEvents: {
                    "action-canvasHW": function (target) {
                        if (target.valueAsNumber > 0) self.panel[target.dataset.prop] = target.valueAsNumber
                    },
                }
            }
        ])

        bind('.zoom-input', 'change', event => {
            event.target.value = config.zoom.value
        })
        for (const input of es('.canvas-hw-input')) {
            input.addEventListener('change', () => {
                input.value = this.panel[input.dataset.prop]
            })
        }

        sc.updateActivePanelSnapshot = () => {
            const snapshot = e('.image-active .panel-canvas')
            if (snapshot && this.canvas.width && this.canvas.height) {
                sc.getComponent('panelSelector').preview(snapshot.getContext('2d'), this.canvas)
            }
        }

        sc.refreshConfig = function (tempPanels) {
            log("refreshConfig")
            sc.getComponent('panelSelector').buildWith(tempPanels)
            let max = self.panels.length - 1
            config.index.max = max
            self.savePanel()
            self.switchPanel(max)
        }

        sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
    }

    setZoom(percentage) {
        config.zoom.value = percentage
        e('.zoom-input').value = percentage
        this.optimizer.setupWrapper()
        this.textControl.updateFloatTextPosition(percentage / 100)
    }

    addPanels(images) {
        this.panels.push(...images)
        this.scene.refreshConfig(images)
        scrollToBottom(e(sel(this.scene.pageClass.images)))
    }

    async readImage(file) {
        if (file.size > uploadConfig.max_size) {
            this.scene.message.warning(`${file.name} exceeds the ${uploadConfig.max_size_desc} limit.`)
            return null
        }
        const image = new Image()
        const url = URL.createObjectURL(file)
        try {
            image.src = url
            await image.decode()
            image.dataset.type = 'user_upload'
            image.dataset.name = file.name.replace(/\.[^.]+$/, '') + '.png'
            return image
        } catch {
            this.scene.message.warning(`Could not open ${file.name}.`)
            return null
        } finally {
            URL.revokeObjectURL(url)
        }
    }

    async handleImageUpload(files, {position, preset} = {}) {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            const results = await Promise.all(Array.from(files, file => this.readImage(file)))
            const images = results.filter(Boolean)
            if (!images.length) return
            if (position) {
                images.forEach((image, index) => {
                    const offset = index * 20
                    this.shapeControl.handleImageEvent(image, position.x + offset, position.y + offset)
                })
            } else {
                this.addPanels(images.map(image => this.optimizer.createPanel(image, preset)))
            }
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        } finally {
            loading.classList.add('hide')
        }
    }

    setupUploadImageEvent() {
        for (const target of [e('.left'), this.canvas]) {
            target.addEventListener('dragover', event => {
                if (!event.dataTransfer.types.includes('Files')) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                target.classList.add('file-drop')
            }, true)
            target.addEventListener('dragleave', event => {
                if (!target.contains(event.relatedTarget)) target.classList.remove('file-drop')
            })
            target.addEventListener('drop', event => {
                target.classList.remove('file-drop')
                if (!event.dataTransfer.types.includes('Files')) return
                event.preventDefault()
                const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith('image/'))
                if (!files.length) return
                const destination = target === this.canvas
                    ? {position: {x: event.offsetX, y: event.offsetY}}
                    : {preset: 'framed'}
                this.handleImageUpload(files, destination)
            }, true)
        }
    }

    canvasBlob() {
        return new Promise((resolve, reject) => {
            this.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a PNG.')))
        })
    }

    async copyImage() {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            this.shapeControl.removeDraggers()
            this.optimizer.updateAndDraw()
            const item = new ClipboardItem({'image/png': this.canvasBlob()})
            await navigator.clipboard.write([item])
            this.scene.message.success('Image copied')
        } catch {
            this.scene.message.error('Could not copy the image. Check your browser permissions.')
        } finally {
            loading.classList.add('hide')
        }
    }

    async exportImage(index) {
        this.shapeControl.removeDraggers()
        this.savePanel()
        const image = this.switchPanel(index)
        this.optimizer.updateAndDraw()
        const name = persistedConfig.EXPORT_IMAGE_RULE.value === 'original'
            ? image.dataset.name.replace(/[\\/]/g, '_')
            : `${index + 1}.png`
        const blob = await this.canvasBlob()
        const apiKey = persistedConfig.API_VALUE.value
        if (persistedConfig.API_TYPE.value !== 'tinyPng' || !apiKey) return {blob, name}

        const form = new FormData()
        form.append('file', blob, name)
        form.append('apiKey', apiKey)
        const response = await fetch(API_SERVER + '/compressImg', {method: 'POST', body: form})
        if (!response.ok) throw new Error('Compression failed.')
        const result = await response.json()
        if (result.fail || !result.data) throw new Error('Compression failed. Check your TinyPNG key.')
        return {blob: base64ToBlob(result.data), name}
    }

    async downloadImages(index) {
        const current = config.index.value
        const loading = e('#id-loading-area')
        const progress = e('.progress')
        loading.classList.remove('hide')
        try {
            if (index !== undefined) {
                const {blob, name} = await this.exportImage(index)
                FileSaver.saveAs(blob, name)
            } else {
                let mode = persistedConfig.EXPORT_MODE.value
                if (mode === 'separate' && !window.showDirectoryPicker) {
                    mode = 'zip'
                    this.scene.message.warning('Folder access is unavailable. Saving a ZIP instead.')
                }
                const saved = await exportBatch(
                    mode, this.panels.length, i => this.exportImage(i),
                    percent => { progress.style.width = percent + '%' }
                )
                if (!saved) return
            }
            this.scene.message.success('Export complete')
        } catch (error) {
            this.scene.message.error(error.message || 'Export failed.')
        } finally {
            if (config.index.value !== current) {
                this.savePanel()
                this.switchPanel(current)
            }
            loading.classList.add('hide')
            progress.style.width = '0%'
        }
    }

    setupMoveEvent() {
        let self = this
        let draggedShape = null
        let sc = self.scene
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let targetShape = self.pointInElement(x, y)
            if (action == 'down') {
                log("down", draggedShape)
                if (targetShape != null && !targetShape.isCreating()) {
                    self.shapeControl.removeDraggers()
                    draggedShape = targetShape
                    draggedShape.calculateOffset(x, y)
                    let attributeMap = draggedShape.selected()
                    log("attributeMap", attributeMap)
                    sc.getComponent('attribute').buildWith(attributeMap)

                }
            } else if (action == 'move') {
                if (draggedShape != null && draggedShape.isSelected()) {
                    log("moving", draggedShape)
                    draggedShape.moving(x, y)
                    self.shapeControl.removeDraggers()
                    draggedShape.activateDraggers()
                }
            } else if (action == 'up') {
                if (draggedShape != null) {
                    draggedShape = null
                }
            }
        })
    }

    setupDraggerEvent() {
        let self = this
        let sc = this.scene
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let element = self.pointInElement(x, y)

            self.shapeControl.handleShapeEvent(action, x, y, element)

            if (action == 'up') {
                if (element != null && element.isDeleted()) {
                    element = null
                }
                if (element == null && (self.textControl.inputOpen || self.shapeControl.allTextIdled())) {
                    sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
                    self.shapeControl.removeDraggers()
                    self.textControl.handleTextEvents(event, x, y)
                } else {
                    self.shapeControl.removeDraggers()
                    element?.activateDraggers()
                }
            }
        })
    }

    setupCorsorEvent() {
        let self = this
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let element = self.pointInElement(x, y)
            if (action == 'overmove') {
                if (element != null && !element.isCreating()) {
                    let cursor = element.cursor || 'move'
                    self.optimizer.setCursor(cursor)
                } else {
                    self.optimizer.setCursor('default')
                }
            }
        })
    }

    savePanel() {
        if (this.textControl.inputOpen) this.textControl.closeInputAndAddText()
        this.shapeControl.removeDraggers()
    }

    switchPanel(index) {
        config.index.value = index
        this.scene.getComponent('attribute').buildWith(this.panelControl.configAttribute())
        this.shapeControl.refreshLayers()
        for (const block of es('.image-block')) {
            block.classList.toggle('image-active', Number(block.dataset.index) === index)
        }
        for (const input of es('.canvas-hw-input')) {
            input.value = this.panel[input.dataset.prop]
        }
        return this.panel.image
    }

    movePanel(from, to) {
        const [panel] = this.panels.splice(from, 1)
        this.panels.splice(to, 0, panel)
    }

    pointInDraggers(x, y) {
        for (let dragger of this.shapeControl.allDraggers()) {
            if (dragger.pointInFrame(x, y) && dragger.active) {
                return dragger
            }
        }
        return null
    }

    pointInElement(x, y) {
        let dragger = this.pointInDraggers(x, y)
        if (dragger != null) {
            return dragger
        }
        let inShape = this.shapeControl.pointInShape(x, y)
        if (inShape != null) {
            return inShape
        }

        return null
    }
}
