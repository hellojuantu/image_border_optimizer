import {createRef} from '@inktack/gen-optimizer'
import FileSaver from 'file-saver'

import {mountControls} from '../components/app'
import {decodeImage} from '../scene/images'
import GenControls from '../gen_optimizer/gen_controls'
import GenImage from '../gen_optimizer/gen_image'
import Attribute from '../components/attribute'
import LayerList from '../components/layer_list'
import PanelSelector from '../components/panel_selector'
import {config, persistedConfig, uploadConfig} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import Viewport from './board'
import {bindBoardFiles} from './board_files'
import {bindClipboard} from './clipboard'
import {shapeBounds} from './selection'
import {renderPanel} from '../scene/render'
import {layers} from '../scene/layers'
import {exportBatch} from './export_batch'

const temporaryTools = new Set(['hand', 'eraser'])

function toolCursor(tool) {
    if (tool === 'select') {
        return 'default'
    }

    return tool === 'text' ? 'text' : 'crosshair'
}

export default class PageConfigControls extends GenControls {
    canvasVisit = null
    pickers = {images: createRef(), board: createRef()}

    constructor(scene, textControl, shapeControl) {
        super(scene)
        this.textControl = textControl
        this.shapeControl = shapeControl
        this.boardFiles = bindBoardFiles(this)
        this.setup()
        this.viewport = new Viewport(this)
        this.setupCanvasGestures()
    }

    setup() {
        const {scene} = this
        scene.tool = 'select'
        this.previousTool = 'select'
        this.toolLocked = false
        this.views = mountControls(this)
        scene.bindComponent('layers', new LayerList(this)).mount()
        scene.bindComponent('panelSelector', new PanelSelector(this)).mount()
        scene.bindComponent('attribute', new Attribute(this)).mount(e('#properties'), {})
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

    setPaper(name, value) {
        this.panel.paper[name] = value
        this.scene.getComponent('welcome')?.forceUpdate()
        this.optimizer.requestDraw()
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
            this.views.toolbar()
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
        this.optimizer.setCursor(toolCursor(tool))
        this.views.toolbar()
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
        return layers[this.scene.tool]?.type.defaultConfigAttribute() ?? {}
    }

    setZoom(percentage) {
        percentage = Math.min(1600, Math.max(1, percentage))
        config.zoom.value = percentage
        this.views.footer()
        this.panel.view.zoom = percentage
        this.textControl.updateFloatTextPosition(percentage / 100)
        this.optimizer.requestDraw()
    }

    addPanels(panels, active) {
        this.savePanel()
        this.panels.push(...panels)
        this.switchPanel(active ?? this.panels.length - 1)
        e('.image-active').scrollIntoView({block: 'nearest'})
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

    canInsert(visit) {
        if (this.scene.lifetime.signal.aborted) {
            return false
        }

        if (visit !== this.canvasVisit) {
            this.scene.message.warning('Canvas changed. Try importing again.')
            return false
        }

        if (this.exporting || this.optimizer.drawing || this.viewport.pan) {
            this.scene.message.warning('Finish the current action and try again.')
            return false
        }

        return true
    }

    prepareInsertion() {
        e('#canvas-find:popover-open')?.hidePopover()
        if (this.textControl.inputOpen || this.shapeControl.crop
            || document.activeElement.closest('#properties input, .stroke-options:has(input:not([hidden])), .color-picker, [role=menu]')) {
            return false
        }

        this.setTool('select')
        this.scene.unbindComponent('welcome')
        return true
    }

    importImages(files, position) {
        const visit = this.canvasVisit
        return this.scene.run('Importing images', async () => {
            const results = await Promise.all(Array.from(files, file => this.readImage(file)))
            const images = results.filter(Boolean)
            if (!images.length || !this.canInsert(visit)) {
                return
            }

            const select = this.prepareInsertion()
            const shapes = images.map((image, index) => {
                const offset = index * 20
                const shape = new GenImage(this.scene, offset, offset, image)
                shape.idle()
                return shape
            }).reverse()

            const {w, h} = shapeBounds(shapes)
            const {x, y} = position ?? this.viewport.centerItem(w, h)
            this.shapeControl.insertLayers(shapes, x, y, select)
            if (select && !position) {
                const {width, height} = this.viewport.visibleArea()
                const zoom = config.zoom.value / 100
                if (w * zoom > width || h * zoom > height) {
                    this.viewport.fit(true)
                }
            }

            if (select && shapes.length > 1) {
                this.shapeControl.select(shapes[0])
            }

            this.scene.saveDraft()
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        })
    }

    bindFileInput() {
        this.clipboard = bindClipboard(this)
        const rail = e('.left')
        const destination = event => {
            const rect = rail.getBoundingClientRect()
            const {clientX, clientY} = event
            const overRail = clientX >= rect.left && clientX < rect.right && clientY >= rect.top && clientY < rect.bottom
            const onRail = rail.contains(event.target) || overRail
            return onRail ? rail : this.canvas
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
            }, {capture: true})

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
                    const position = destination(event) === rail ? undefined : this.scene.coordinates(event)
                    this.importImages(files, position)
                }
            }, {capture: true})
        }
    }

    canvasBlob(panel, scale) {
        const canvas = renderPanel(panel, scale)
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a PNG.')))
        })
    }

    prepareExport() {
        if (this.shapeControl.crop) {
            this.shapeControl.finishCrop(true)
        }

        if (this.textControl.inputOpen) {
            this.textControl.submit(true)
        }

        this.optimizer.updateAndDraw()
    }

    async copyDrawing(drawing, scale) {
        const png = this.canvasBlob(drawing, scale)
        try {
            const item = new ClipboardItem({'image/png': png})
            await Promise.all([png, navigator.clipboard.write([item])])
        } catch {
            await png
            throw new Error('Could not copy the image. Check your browser permissions.')
        }
    }

    exportName(panel, index, format) {
        let base = index + 1
        if (persistedConfig.EXPORT_IMAGE_RULE.value === 'original') {
            base = panel.name.replace(/\.png$/i, '').replace(/[\\/]/g, '_')
        }

        return base + '.' + format.toLowerCase()
    }

    saveDrawing(blob, name) {
        FileSaver.saveAs(blob, name)
    }

    get separateFiles() {
        return persistedConfig.EXPORT_MODE.value === 'separate' && !!window.showDirectoryPicker
    }

    async saveAll(panels, format, encode) {
        const mode = this.separateFiles ? 'separate' : 'zip'
        const render = async index => ({
            name: this.exportName(panels[index], index, format),
            blob: await encode(panels[index]),
        })

        this.exporting = true
        try {
            const saved = await this.scene.run('Exporting images', progress => exportBatch(mode, panels.length, render, progress))
            if (saved) {
                if (mode !== persistedConfig.EXPORT_MODE.value) {
                    this.scene.message.warning('Folder access is unavailable. Saved a ZIP instead.')
                } else {
                    this.scene.message.success('Export complete')
                }
            }

            return saved
        } finally {
            this.exporting = false
        }
    }

    setupCanvasGestures() {
        let gesture
        let lastPoint
        let modifierPoint
        const move = (point, event) => {
            const {x, y} = point
            const modified = event.ctrlKey || event.metaKey
            if (gesture) {
                if (gesture.moving || gesture.shape?.beginConnection) {
                    modifierPoint = point
                }

                gesture.move?.(x, y, event.shiftKey, event.altKey, modified)
            } else if (this.scene.tool === 'arrow') {
                modifierPoint = point
                this.shapeControl.previewConnection(x, y, {skip: modified, fixed: event.altKey, constrained: event.shiftKey})
            }
        }

        for (const key of ['Control', 'Meta', 'Alt']) {
            this.optimizer.registerAction(key, (_status, event) => {
                if (modifierPoint && !event.repeat && (key !== 'Alt' || !gesture?.moving)) {
                    move(modifierPoint, event)
                }
            })
        }

        this.cancelGesture = () => {
            modifierPoint = null
            if (gesture) {
                this.shapeControl.finishGesture(gesture, 'pointercancel')
                gesture = null
                this.optimizer.requestDraw()
            }

            this.optimizer.drawing = false
        }

        this.scene.listen(window, 'blur', this.cancelGesture)
        this.optimizer.registerPointer((event, action, point) => {
            const {x, y} = point
            const tool = this.scene.tool
            if (tool === 'hand') {
                return
            }

            const type = event.type === 'mouseup' ? 'pointerup' : event.type
            if (type === 'pointerup' && (gesture?.shape?.isCreating() || gesture?.endpoint) && (x !== lastPoint.x || y !== lastPoint.y)) {
                move(point, event)
            }

            if (action === 'down' || action === 'up' || (action === 'mouseleave' && !gesture)) {
                modifierPoint = null
                this.shapeControl.previewConnection()
                this.shapeControl.hoverArrowHandle(null)
            }

            if (action === 'overmove') {
                if (tool === 'arrow') {
                    move(point, event)
                }

                const hit = this.shapeControl.hitTest(x, y)
                this.shapeControl.hoverArrowHandle(hit)
                const cursor = toolCursor(tool)
                this.optimizer.setCursor(hit?.target.cursor || cursor)
            } else if (action === 'down') {
                lastPoint = point
                gesture = null
                if (!this.textControl.inputOpen) {
                    gesture = this.shapeControl.startGesture(x, y, event)
                }
            } else if (action === 'move') {
                lastPoint = point
                move(point, event)
            } else if (action === 'up') {
                if (gesture) {
                    this.shapeControl.finishGesture(gesture, type)
                    if (gesture.endpoint && type === 'pointerup') {
                        this.shapeControl.hoverArrowHandle(this.shapeControl.hitTest(x, y))
                    }

                    gesture = null
                } else {
                    this.shapeControl.selection.clear()
                    if (type === 'pointerup') {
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
        config.index.value = index
        if (this.canvasVisit?.id !== this.panel.id) {
            this.canvasVisit = {id: this.panel.id}
            e('#canvas-find:popover-open')?.hidePopover()
        }

        this.scene.unbindComponent('welcome')
        this.shapeControl.selection.clear()
        this.setTool('select')
        this.viewport.sync()
        this.shapeControl.refreshLayers()
        this.scene.getComponent('panelSelector').buildWith()
    }

    movePanel(from, to) {
        const [panel] = this.panels.splice(from, 1)
        this.panels.splice(to, 0, panel)
    }
}
