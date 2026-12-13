import {mountControls} from '../components/app'
import {decodeImage} from "../scene/images"
import GenControls from "../gen_optimizer/gen_controls"
import Attribute from "../components/attribute"
import LayerList from "../components/layer_list"
import PanelSelector from "../components/panel_selector"
import {config, persistedConfig, uploadConfig} from "../config/config"
import {e, genRandomString} from "../gen_optimizer/gen_utils"
import Viewport from './board'
import {bindBoardFiles} from './board_files'
import {bindClipboard} from './clipboard'
import {renderPanel} from '../scene/render'
import {layers} from '../scene/layers'
import FileSaver from "file-saver"
import {exportBatch} from "./export_batch"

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
        const {scene} = this
        scene.tool = 'select'
        this.previousTool = 'select'
        this.toolLocked = false
        this.renderTools = mountControls(this)
        scene.bindComponent('layers', new LayerList(this)).mount()
        scene.bindComponent('panelSelector', new PanelSelector(this)).mount()
        scene.bindComponent('attribute', new Attribute(this)).mount(e('.attr-container'), this.panelControl.configAttribute())
    }

    upload(input, options) {
        if (input.files.length) {
            this.handleImageUpload(input.files, options)
        }

        input.value = ''
    }

    clearCanvas() {
        this.textControl.closeInput()
        this.shapeControl.selection.clear()
        this.panel.shapes.length = 0
        this.setTool('select')
        this.shapeControl.refreshLayers()
    }

    newCanvas() {
        this.shapeControl.selection.clear()
        this.addPanels([this.scene.createPanel()])
    }

    async pasteImage() {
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
            this.scene.message.error('Could not read the clipboard. Check your browser permissions.')
            return
        }

        if (!files.length) {
            this.scene.message.warning('The clipboard contains no images.')
            return
        }

        await this.handleImageUpload(files)
    }

    toggleFocus(button) {
        const app = e('#app')
        if (app.classList.contains('starting')) {
            this.scene.unbindComponent('welcome')
            return
        }

        button.setAttribute('aria-pressed', String(app.classList.toggle('focus-mode')))
    }

    chooseTool(tool) {
        if (temporaryTools.has(tool)) {
            if (tool === this.scene.tool) {
                this.exitTool()
                return
            }

            this.previousTool = this.scene.tool
        }

        this.setTool(tool)
    }

    toggleLock() {
        this.toolLocked = !this.toolLocked
        if (this.toolLocked) {
            this.renderTools()
        } else {
            this.setTool('select')
        }
    }

    exitTool() {
        this.setTool(temporaryTools.has(this.scene.tool) ? this.previousTool : 'select')
        this.previousTool = 'select'
    }

    setTool(tool) {
        this.savePanel()
        this.shapeControl.previewConnection()
        this.scene.tool = tool
        this.scene.syncWelcome()
        this.optimizer.setCursor(tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair')
        this.renderTools()
        this.scene.getComponent('layers').buildWith()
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

    prepareInsertion() {
        this.setTool('select')
        this.scene.unbindComponent('welcome')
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
                this.prepareInsertion()
                images.forEach((image, index) => {
                    const offset = index * 20
                    const {x, y} = position || this.viewport.centerItem(image.width, image.height)
                    this.shapeControl.handleImageEvent(image, x + offset, y + offset)
                })

                if (center && images.length === 1) {
                    const {width, height} = this.viewport.visibleArea()
                    const zoom = config.zoom.value / 100
                    if (images[0].width * zoom > width || images[0].height * zoom > height) {
                        this.viewport.fit(true)
                    }
                }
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

        return {blob: await this.canvasBlob(panel), name}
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
        this.scene.unbindComponent('welcome')
        this.shapeControl.selection.clear()
        config.index.value = index
        this.scene.renderBoardSettings(this.panel.image.file ? null : this.panel.paper)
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
