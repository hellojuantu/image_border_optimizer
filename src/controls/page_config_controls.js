import {icon} from '../components/icons'
import {decodeImage} from "../scene/images"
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
} from "../gen_optimizer/gen_utils"
import Viewport from './board'
import {renderPanel} from '../scene/render'
import {layers} from '../scene/layers'
import FileSaver from "file-saver"
import {exportBatch} from "./export_batch"
import {showSettings} from "../components/setting_dialog"

const temporaryTools = new Set(['hand', 'eraser'])

export default class PageConfigControls extends GenControls {
    constructor(scene, panelControl, textControl, shapeControl) {
        super(scene)
        this.panelControl = panelControl
        this.textControl = textControl
        this.shapeControl = shapeControl
        this.setup()
        this.viewport = new Viewport(this)
        this.setupCanvasGestures()
        this.setupUploadImageEvent()
    }

    setup() {
        let self = this
        let sc = self.scene

        sc.registerPageClass({
            "button": 'gen-auto-button',
            'images': 'image-list',
            'imageBlock': 'image-block',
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
                    "action.fit": () => this.viewport.fit(),
                    "config.penClearButton": function () {
                        self.textControl.closeInput()
                        self.shapeControl.selection.clear()
                        self.panel.shapes.length = 0
                        self.setTool('select')
                        self.shapeControl.refreshLayers()
                    },
                    "action.newBlank": function () {
                        self.shapeControl.selection.clear()
                        self.addPanels([self.optimizer.createPanel()])
                    },
                    "action.downloadImagesButton": async function () {
                        await self.downloadImages()
                    },
                    "action.loadFromClipboard": async function () {
                        const files = []
                        try {
                            for (const item of await navigator.clipboard.read()) {
                                const type = item.types.find(type => type.startsWith('image/'))
                                if (!type) {
                                    continue
                                }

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
                eventName: 'input',
                className: sc.pageClass.zoom,
                configToEvents: {
                    "action-zoom": function (target) {
                        if (target.valueAsNumber >= 1) {
                            self.viewport.zoomAt(target.valueAsNumber)
                        }
                    },
                },
            },
            {
                eventName: 'input',
                className: sc.pageClass.canvasHW,
                configToEvents: {
                    "action-canvasHW": function (target) {
                        if (Number.isFinite(target.valueAsNumber) && target.validity.valid) {
                            self.panel[target.dataset.prop] = target.valueAsNumber
                        }
                    },
                }
            }
        ])

        sc.tool = 'select'
        this.previousTool = 'select'
        for (const button of es('.gen-switch-drawer')) {
            button.addEventListener('click', () => {
                const tool = button.dataset.icon
                if (temporaryTools.has(tool)) {
                    if (tool === sc.tool) {
                        this.exitTool()
                        return
                    }

                    this.previousTool = sc.tool
                }

                this.setTool(tool)
            })
        }
        this.toolLocked = false
        const lock = e('[data-lock]')
        lock.onclick = () => {
            this.toolLocked = !this.toolLocked
            lock.setAttribute('aria-pressed', String(this.toolLocked))
            lock.dataset.icon = this.toolLocked ? 'lock' : 'unlock'
            lock.innerHTML = icon(lock.dataset.icon)
            if (!this.toolLocked) {
                this.setTool('select')
            }
        }
        const picker = e('#layer-upload')
        e('[data-insert]').onclick = () => picker.click()
        picker.onchange = () => {
            if (picker.files.length) {
                this.handleImageUpload(picker.files, {center: true})
            }

            picker.value = ''
        }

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
            if (snapshot && !this.optimizer.drawing && !this.viewport.pan) {
                renderPanel(this.panel, this.ratio, snapshot)
            }
        }

        sc.refreshConfig = function (tempPanels, active) {
            sc.getComponent('panelSelector').buildWith(tempPanels)
            let max = self.panels.length - 1
            config.index.max = max
            self.savePanel()
            self.switchPanel(active ?? max)
        }

        sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
    }

    exitTool() {
        this.setTool(temporaryTools.has(this.scene.tool) ? this.previousTool : 'select')
        this.previousTool = 'select'
    }

    setTool(tool) {
        this.savePanel()
        this.shapeControl.previewConnection()
        this.scene.tool = tool
        this.optimizer.setCursor(tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair')
        for (const button of es('.gen-switch-drawer')) {
            const active = button.dataset.icon === tool
            button.classList.toggle('shape-active', active)
            button.setAttribute('aria-pressed', String(active))
        }
        this.scene.getComponent('layers').highlight(this.shapeControl.selection.items)
        if (tool === 'pen') {
            config.penColor.value = config.penColor.default
            config.penWeight.value = config.penWeight.default
        }

        this.viewport.updateCursor()
        this.scene.getComponent('attribute').buildWith(this.toolFields())
        this.optimizer.requestDraw()
    }

    toolFields() {
        return layers[this.scene.tool]?.type.defaultConfigAttribute() ?? this.panelControl.configAttribute()
    }

    setZoom(percentage) {
        percentage = Math.min(1600, Math.max(1, percentage))
        config.zoom.value = percentage
        e('.zoom-input').value = percentage
        this.panel.view.zoom = percentage
        this.textControl.updateFloatTextPosition(percentage / 100)
        this.optimizer.requestDraw()
    }

    addPanels(images) {
        this.panels.push(...images)
        this.scene.refreshConfig(images)
        e('.image-active')?.scrollIntoView({block: 'nearest'})
    }

    async readImage(file) {
        if (file.size > uploadConfig.max_size) {
            this.scene.message.warning(`${file.name} exceeds the ${uploadConfig.max_size_desc} limit.`)
            return null
        }

        try {
            return await decodeImage(file)
        } catch {
            this.scene.message.warning(`Could not open ${file.name}.`)
            return null
        }
    }

    async handleImageUpload(files, {position, preset, center} = {}) {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            const results = await Promise.all(Array.from(files, file => this.readImage(file)))
            const images = results.filter(Boolean)
            if (!images.length) {
                return
            }

            if (center || position) {
                this.setTool('select')
                images.forEach((image, index) => {
                    const offset = index * 20
                    const {x, y} = position || this.viewport.centerImage(image)
                    this.shapeControl.handleImageEvent(image, x + offset, y + offset)
                })
            } else {
                this.addPanels(images.map(image => this.optimizer.createPanel(image, preset)))
            }

            this.scene.saveDraft?.()
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        } finally {
            loading.classList.add('hide')
        }
    }

    setupUploadImageEvent() {
        document.addEventListener('paste', event => {
            if (event.defaultPrevented || event.target.closest('input, select, textarea, dialog, [contenteditable]')) {
                return
            }

            const images = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'))
            if (images.length) {
                event.preventDefault()
                this.handleImageUpload(images, {center: true})
            }
        })
        const rail = e('.left')
        const destination = event => {
            const rect = rail.getBoundingClientRect()
            const {clientX, clientY} = event
            const overRail = clientX >= rect.left && clientX < rect.right && clientY >= rect.top && clientY < rect.bottom
            return rail.contains(event.target) || overRail ? rail : this.canvas
        }
        const clear = () => {
            rail.classList.remove('file-drop')
            this.canvas.classList.remove('file-drop')
        }
        for (const target of [rail, this.canvas]) {
            target.addEventListener('dragover', event => {
                if (!event.dataTransfer.types.includes('Files')) {
                    return
                }

                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                const active = destination(event)
                rail.classList.toggle('file-drop', active === rail)
                this.canvas.classList.toggle('file-drop', active === this.canvas)
            }, true)
            target.addEventListener('dragleave', event => {
                if (!target.contains(event.relatedTarget)) {
                    clear()
                }
            })
            target.addEventListener('drop', event => {
                clear()
                if (!event.dataTransfer.types.includes('Files')) {
                    return
                }

                event.preventDefault()
                const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith('image/'))
                if (files.length) {
                    const options = destination(event) === rail ? {preset: 'framed'} : {position: this.optimizer.coordinates(event)}
                    this.handleImageUpload(files, options)
                }
            }, true)
        }
    }

    canvasBlob(panel = this.panel) {
        const canvas = renderPanel(panel, this.ratio)
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a PNG.')))
        })
    }

    prepareExport() {
        if (this.textControl.inputOpen) {
            this.textControl.submit(true)
        }

        this.optimizer.updateAndDraw()
    }

    async copyImage(index) {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            this.prepareExport()
            const item = new ClipboardItem({'image/png': this.canvasBlob(this.panels[index])})
            await navigator.clipboard.write([item])
            this.scene.message.success('Image copied')
        } catch {
            this.scene.message.error('Could not copy the image. Check your browser permissions.')
        } finally {
            loading.classList.add('hide')
        }
    }

    async exportImage(index) {
        const panel = this.panels[index]
        const {image} = panel
        const name = persistedConfig.EXPORT_IMAGE_RULE.value === 'original'
            ? image.dataset.name.replace(/[\\/]/g, '_')
            : `${index + 1}.png`
        const blob = await this.canvasBlob(panel)
        const apiKey = persistedConfig.API_VALUE.value
        if (persistedConfig.API_TYPE.value !== 'tinyPng' || !apiKey) {
            return {blob, name}
        }

        const form = new FormData()
        form.append('file', blob, name)
        form.append('apiKey', apiKey)
        const response = await fetch(API_SERVER + '/compressImg', {method: 'POST', body: form})
        if (!response.ok) {
            throw new Error('Compression failed.')
        }

        const result = await response.json()
        if (result.fail || !result.data) {
            throw new Error('Compression failed. Check your TinyPNG key.')
        }

        return {blob: base64ToBlob(result.data), name}
    }

    async downloadImages(index) {
        this.exporting = true
        const loading = e('#id-loading-area')
        const progress = e('.progress')
        loading.classList.remove('hide')
        try {
            this.prepareExport()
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
                    percent => {
                        progress.style.width = percent + '%'
                    }
                )
                if (!saved) {
                    return
                }
            }

            this.scene.message.success('Export complete')
        } catch (error) {
            this.scene.message.error(error.message || 'Export failed.')
        } finally {
            loading.classList.add('hide')
            this.exporting = false
            progress.style.width = '0%'
        }
    }

    setupCanvasGestures() {
        let gesture
        this.cancelGesture = () => {
            if (gesture) {
                this.shapeControl.finishGesture(gesture, 'pointercancel')
                gesture = null
                this.optimizer.drawing = false
                this.optimizer.requestDraw()
            }
        }
        window.addEventListener('blur', this.cancelGesture)
        this.optimizer.resgisterMouse((event, action, {x, y}) => {
            const tool = this.scene.tool
            if (tool === 'hand') {
                return
            }

            if (tool === 'arrow') {
                if (action === 'overmove') {
                    this.shapeControl.previewConnection(x, y)
                } else if (action === 'down' || action === 'mouseleave') {
                    this.shapeControl.previewConnection()
                }
            }

            if (action === 'overmove') {
                const hit = this.shapeControl.hitTest(x, y)
                const cursor = tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair'
                this.optimizer.setCursor(hit?.target.cursor || cursor)
            } else if (action === 'down') {
                gesture = this.textControl.inputOpen ? null : this.shapeControl.startGesture(x, y, event.shiftKey, event.altKey)
            } else if (action === 'move') {
                gesture?.move?.(x, y, event.shiftKey, event.altKey)
            } else if (action === 'up') {
                if (gesture) {
                    this.shapeControl.finishGesture(gesture, event.type)
                    gesture = null
                } else {
                    this.shapeControl.selection.clear()
                    if (event.type === 'pointerup') {
                        this.textControl.handleTextEvents(event, x, y)
                    }
                }
            }
        })
    }

    savePanel() {
        if (this.textControl.inputOpen) {
            this.textControl.closeInputAndAddText()
        }

        this.shapeControl.selection.clear()
    }

    switchPanel(index) {
        this.shapeControl.selection.clear()
        config.index.value = index
        this.viewport.sync()
        this.setTool('select')
        this.shapeControl.refreshLayers()
        for (const block of es('.image-block')) {
            block.classList.toggle('image-active', Number(block.dataset.index) === index)
        }

        return this.panel.image
    }

    movePanel(from, to) {
        const [panel] = this.panels.splice(from, 1)
        this.panels.splice(to, 0, panel)
    }
}
