import {icon} from '../components/icons'
import {decodeImage} from "../scene/images"
import GenControls from "../gen_optimizer/gen_controls"
import Attribute from "../components/attribute"
import BoardSettings from '../components/board_settings'
import LayerList from "../components/layer_list"
import PanelSelector from "../components/panel_selector"
import {API_SERVER, config, persistedConfig, uploadConfig} from "../config/config"
import {
    base64ToBlob,
    e,
    es,
    genRandomString,
} from "../gen_optimizer/gen_utils"
import Viewport from './board'
import {bindBoardFiles} from './board_files'
import {bindClipboard} from './clipboard'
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
            'zoom': 'canvas-zoom',
            'canvasHW': 'canvas-hw',
        })

        sc.bindComponent('attribute', new Attribute(this))
        sc.bindComponent('layers', new LayerList(this)).buildWith()
        sc.bindComponent('panelSelector', new PanelSelector(this))
        sc.listen(e('[data-value="action.uploadImageButton"]'), 'click', function () {
            e("#image-upload-input").click()
        })

        sc.listen(e('#image-upload-input'), 'change', function (event) {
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
                        self.addPanels([self.scene.createPanel()])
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
            this.scene.listen(button, 'click', () => {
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
        sc.listen(lock, 'click', () => {
            this.toolLocked = !this.toolLocked
            lock.setAttribute('aria-pressed', String(this.toolLocked))
            lock.dataset.icon = this.toolLocked ? 'lock' : 'unlock'
            lock.innerHTML = icon(lock.dataset.icon)
            if (!this.toolLocked) {
                this.setTool('select')
            }
        })

        const picker = e('#layer-upload')
        sc.listen(e('[data-insert]'), 'click', () => picker.click())
        sc.listen(picker, 'change', () => {
            if (picker.files.length) {
                this.handleImageUpload(picker.files, {center: true})
            }

            picker.value = ''
        })

        sc.listen(e('.zoom-input'), 'change', event => {
            event.target.value = config.zoom.value
        })

        for (const input of es('.canvas-hw-input')) {
            this.scene.listen(input, 'change', () => {
                input.value = this.panel[input.dataset.prop]
            })
        }

        sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
    }

    exitTool() {
        this.setTool(temporaryTools.has(this.scene.tool) ? this.previousTool : 'select')
        this.previousTool = 'select'
    }

    setTool(tool) {
        this.scene.unbindComponent('welcome')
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
        e('[data-zoom-menu]').textContent = Math.round(percentage) + '%'
        this.panel.view.zoom = percentage
        this.textControl.updateFloatTextPosition(percentage / 100)
        this.optimizer.requestDraw()
    }

    addPanels(images, active) {
        this.savePanel()
        this.panels.push(...images)
        this.switchPanel(active ?? this.panels.length - 1)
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
            if (this.scene.lifetime.signal.aborted || !images.length) {
                return
            }

            if (center || position) {
                this.setTool('select')
                images.forEach((image, index) => {
                    const offset = index * 20
                    const {x, y} = position || this.viewport.centerItem(image.width, image.height)
                    this.shapeControl.handleImageEvent(image, x + offset, y + offset)
                })
            } else {
                this.addPanels(images.map(image => this.scene.createPanel(image, preset)))
            }

            this.scene.saveDraft?.()
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        } finally {
            loading.classList.add('hide')
        }
    }

    setupUploadImageEvent() {
        bindClipboard(this)
        this.boardFiles = bindBoardFiles(this)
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
            this.scene.listen(target, 'dragover', event => {
                if (!event.dataTransfer.types.includes('Files')) {
                    return
                }

                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                const active = destination(event)
                rail.classList.toggle('file-drop', active === rail)
                this.canvas.classList.toggle('file-drop', active === this.canvas)
            }, true)

            this.scene.listen(target, 'dragleave', event => {
                if (!target.contains(event.relatedTarget)) {
                    clear()
                }
            })

            this.scene.listen(target, 'drop', event => {
                clear()
                if (!event.dataTransfer.types.includes('Files')) {
                    return
                }

                event.preventDefault()
                const dropped = Array.from(event.dataTransfer.files)
                if (dropped.length === 1 && /\.board$/i.test(dropped[0].name)) {
                    this.boardFiles.open(dropped[0])
                    return
                }

                const files = dropped.filter(file => file.type.startsWith('image/'))
                if (files.length) {
                    const options = destination(event) === rail ? {preset: 'framed'} : {position: this.scene.coordinates(event)}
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
        let arrowPoint
        const move = (point, event) => {
            const {x, y} = point
            const skipBinding = event.ctrlKey || event.metaKey
            if (gesture) {
                if (gesture.shape?.beginConnection) {
                    arrowPoint = point
                }

                gesture.move?.(x, y, event.shiftKey, event.altKey, skipBinding)
            } else if (this.scene.tool === 'arrow') {
                arrowPoint = point
                this.shapeControl.previewConnection(x, y, skipBinding)
            }
        }

        for (const key of ['Control', 'Meta']) {
            this.optimizer.registerAction(key, (status, event) => {
                if (arrowPoint && !event.repeat) {
                    move(arrowPoint, event)
                }
            })
        }

        this.cancelGesture = () => {
            arrowPoint = null
            if (gesture) {
                this.shapeControl.finishGesture(gesture, 'pointercancel')
                gesture = null
                this.optimizer.drawing = false
                this.optimizer.requestDraw()
            }
        }

        this.scene.listen(window, 'blur', this.cancelGesture)
        this.optimizer.registerPointer((event, action, point) => {
            const {x, y} = point
            const tool = this.scene.tool
            if (tool === 'hand') {
                return
            }

            if (action === 'down' || action === 'up' || (action === 'mouseleave' && !gesture)) {
                arrowPoint = null
                this.shapeControl.previewConnection()
            }

            if (action === 'overmove') {
                if (tool === 'arrow') {
                    move(point, event)
                }

                const hit = this.shapeControl.hitTest(x, y)
                const cursor = tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair'
                this.optimizer.setCursor(hit?.target.cursor || cursor)
            } else if (action === 'down') {
                gesture = this.textControl.inputOpen ? null
                    : this.shapeControl.startGesture(x, y, event.shiftKey, event.altKey, event.ctrlKey || event.metaKey)
            } else if (action === 'move') {
                move(point, event)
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
        this.scene.unbindComponent('boardSettings')
        config.index.value = index
        if (!this.panel.image.file) {
            this.scene.bindComponent('boardSettings', new BoardSettings(this.scene)).buildWith()
        }

        this.setTool('select')
        this.viewport.sync()
        this.shapeControl.refreshLayers()
        this.scene.getComponent('panelSelector').buildWith()
        return this.panel.image
    }

    movePanel(from, to) {
        const [panel] = this.panels.splice(from, 1)
        this.panels.splice(to, 0, panel)
    }
}
