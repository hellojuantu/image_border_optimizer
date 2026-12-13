import {createRef} from '@inktack/gen-optimizer'
import {mountControls} from '../components/app'
import {decodeImage} from "../scene/images"
import GenControls from "../gen_optimizer/gen_controls"
import GenImage from "../gen_optimizer/gen_image"
import Attribute from "../components/attribute"
import LayerList from "../components/layer_list"
import PanelSelector from "../components/panel_selector"
import {config, persistedConfig, uploadConfig} from "../config/config"
import {e} from "../gen_optimizer/gen_utils"
import Viewport from './board'
import {bindBoardFiles} from './board_files'
import {bindClipboard} from './clipboard'
import {shapeBounds} from './selection'
import {renderPanel} from '../scene/render'
import {layers} from '../scene/layers'
import FileSaver from "file-saver"
import {exportBatch} from "./export_batch"

const temporaryTools = new Set(['hand', 'eraser'])

export default class PageConfigControls extends GenControls {
    pickers = {images: createRef(), board: createRef()}

    constructor(scene, textControl, shapeControl) {
        super(scene)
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
        this.optimizer.setCursor(tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair')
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

    importImages(files, position) {
        const panel = this.panel
        return this.scene.run('Importing images', async () => {
            const results = await Promise.all(Array.from(files, file => this.readImage(file)))
            const images = results.filter(Boolean)
            if (this.scene.lifetime.signal.aborted || !images.length) {
                return
            }

            if (this.panel !== panel) {
                this.scene.message.warning('Canvas changed. Try importing again.')
                return
            }

            this.prepareInsertion()
            const shapes = images.map((image, index) => {
                const offset = index * 20
                const shape = new GenImage(this.scene, offset, offset, image)
                shape.idle()
                return shape
            }).reverse()

            const {w, h} = shapeBounds(shapes)
            const {x, y} = position ?? this.viewport.centerItem(w, h)
            this.shapeControl.insertLayers(shapes, x, y)
            if (!position) {
                const {width, height} = this.viewport.visibleArea()
                const zoom = config.zoom.value / 100
                if (w * zoom > width || h * zoom > height) {
                    this.viewport.fit(true)
                }
            }

            if (shapes.length > 1) {
                this.shapeControl.select(shapes[0])
            }

            this.scene.saveDraft?.()
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        })
    }

    setupUploadImageEvent() {
        this.clipboard = bindClipboard(this)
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
                    const position = destination(event) === rail ? undefined : this.scene.coordinates(event)
                    this.importImages(files, position)
                }
            }, true)
        }
    }

    canvasBlob(panel = this.panel, scale = this.ratio) {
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

    copyImage(index) {
        return this.scene.run('Copying image', async () => {
            try {
                this.prepareExport()
                await this.copyDrawing(this.panels[index], this.ratio)
                this.scene.message.success('Image copied')
            } catch (error) {
                this.scene.message.error(error.message)
            }
        })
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

    exportName(index) {
        const panel = this.panels[index]
        return persistedConfig.EXPORT_IMAGE_RULE.value === 'original'
            ? panel.name.replace(/[\\/]/g, '_')
            : `${index + 1}.png`
    }

    saveSvg(blob) {
        const name = this.exportName(config.index.value).replace(/\.png$/i, '')
        FileSaver.saveAs(blob, name + '.svg')
    }

    async saveDrawing(drawing, scale, index = config.index.value) {
        const name = this.exportName(index)
        FileSaver.saveAs(await this.canvasBlob(drawing, scale), name)
    }

    async exportImage(index) {
        const name = this.exportName(index)
        return {blob: await this.canvasBlob(this.panels[index]), name}
    }

    async downloadImages(index) {
        if (this.exporting) {
            return
        }

        this.exporting = true
        try {
            await this.scene.run('Exporting images', progress => this.exportImages(index, progress))
        } catch (error) {
            this.scene.message.error(error.message || 'Export failed.')
        } finally {
            this.exporting = false
        }
    }

    async exportImages(index, progress) {
        this.prepareExport()
        if (index !== undefined) {
            await this.saveDrawing(this.panels[index], this.ratio, index)
        } else {
            let mode = persistedConfig.EXPORT_MODE.value
            if (mode === 'separate' && !window.showDirectoryPicker) {
                mode = 'zip'
                this.scene.message.warning('Folder access is unavailable. Saving a ZIP instead.')
            }

            const saved = await exportBatch(mode, this.panels.length, i => this.exportImage(i), progress)
            if (!saved) {
                return
            }
        }

        this.scene.message.success('Export complete')
    }

    setupCanvasGestures() {
        let gesture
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
                this.shapeControl.previewConnection(x, y, modified)
            }
        }

        for (const key of ['Control', 'Meta']) {
            this.optimizer.registerAction(key, (status, event) => {
                if (modifierPoint && !event.repeat) {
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

            if (action === 'down' || action === 'up' || (action === 'mouseleave' && !gesture)) {
                modifierPoint = null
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
        config.index.value = index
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
