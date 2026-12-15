import {createRef} from '@inktack/gen-optimizer'

import {mountControls} from '../components/app'
import {importImage, imageGrid} from '../scene/images'
import GenControls from '../gen_optimizer/gen_controls'
import GenImage from '../gen_optimizer/gen_image'
import Attribute from '../components/attribute'
import CanvasObjects from '../components/canvas_objects'
import {config, uploadConfig} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import Viewport from './board'
import {belowDragThreshold} from './shape_controls'
import {bindBoardFiles} from './board_files'
import {bindClipboard} from './clipboard'
import {renderPanel} from '../scene/render'
import {layers} from '../scene/layers'

const temporaryTools = new Set(['hand', 'eraser'])

function retreatsOnRelease(start, last, end, {marquee, shape}, shift) {
    const dx = last.x - start.x
    const dy = last.y - start.y
    const horizontal = dx * (end.x - last.x)
    const vertical = dy * (end.y - last.y)
    if (marquee) {
        return horizontal < 0 || vertical < 0
    }

    const width = end.x - start.x
    const height = end.y - start.y
    const startsDrag = belowDragThreshold(start, last) && !belowDragThreshold(start, end)
    if (shift && !shape.segments) {
        const flipped = (dx < 0) !== (width < 0) || (dy < 0) !== (height < 0)
        return (flipped && !startsDrag) || Math.max(Math.abs(width), Math.abs(height)) < Math.max(shape.w, shape.h)
    }

    const shrinking = !shape.segments && Math.abs(width * height) < shape.w * shape.h
    return !startsDrag && (shrinking || horizontal + vertical < 0)
}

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
        scene.bindComponent('layers', new CanvasObjects(this)).mount()
        scene.bindComponent('attribute', new Attribute(this)).mount(e('#properties'), {})
    }

    clearCanvas() {
        this.textControl.closeInput()
        this.shapeControl.selection.clear()
        this.panel.shapes.length = 0
        this.setTool('select')
        this.shapeControl.refreshLayers()
    }

    setPaper(name, value) {
        this.panel.paper[name] = value
        this.scene.getComponent('welcome')?.forceUpdate()
        this.optimizer.requestDraw()
    }

    chooseTool(tool) {
        if (this.optimizer.drawing) {
            return
        }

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
        if (this.optimizer.drawing) {
            return
        }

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
        this.finishSelection()
        this.clearHover()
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

    setZoom(percentage, frame) {
        percentage = Math.min(1600, Math.max(1, percentage))
        config.zoom.value = percentage
        this.views.footer()
        this.panel.view.zoom = percentage
        this.textControl.updateFloatTextPosition(percentage / 100)
        this.optimizer.requestDraw(frame)
    }

    async readImage(files) {
        let warning
        for await (const file of files) {
            if (file.size > uploadConfig.max_size) {
                warning = `${file.name} exceeds the ${uploadConfig.max_size_desc} limit.`
                continue
            }

            try {
                return {image: await importImage(file)}
            } catch {
                warning = `Could not open ${file.name}.`
            }
        }

        return {warning}
    }

    isCurrentVisit(visit) {
        if (this.scene.lifetime.signal.aborted) {
            return false
        }

        if (visit !== this.canvasVisit) {
            this.scene.message.warning('Canvas changed. Try importing again.')
            return false
        }

        return true
    }

    canInsert(visit) {
        if (!this.isCurrentVisit(visit)) {
            return false
        }

        if (this.optimizer.drawing || this.viewport.pan) {
            this.scene.message.warning('Finish the current action and try again.')
            return false
        }

        return true
    }

    prepareInsertion() {
        e('#canvas-find:popover-open')?.hidePopover()
        if (this.textControl.inputOpen || this.shapeControl.crop
            || document.activeElement.closest('#properties input, .color-picker, [role=menu]')) {
            return false
        }

        this.setTool('select')
        this.scene.unbindComponent('welcome')
        return true
    }

    importImages(files, position) {
        return this.importImageItems(Array.from(files, file => [file]), position)
    }

    importImageItems(items, position) {
        const visit = this.canvasVisit
        return this.scene.run('Importing images', async () => {
            const results = await Promise.all(items.map(files => this.readImage(files)))
            const available = results.filter(({image, warning}) => image || warning)
            const images = []
            for (const {image, warning} of available) {
                if (image) {
                    images.push(image)
                } else if (warning) {
                    this.scene.message.warning(warning)
                }
            }

            if (!images.length || !this.canInsert(visit)) {
                return available.length > 0
            }

            const select = this.prepareInsertion()
            const zoom = config.zoom.value / 100
            const grid = imageGrid(images, 50 / zoom)
            const shapes = grid.cells.map(({image, x, y}) => {
                const shape = new GenImage(this.scene, x, y, image)
                shape.idle()
                return shape
            }).reverse()

            let target = position ?? this.viewport.centerItem(grid.width, grid.height)
            if (position && images.length > 1) {
                target = {x: position.x - grid.width / 2, y: position.y - grid.height / 2}
            }

            if (select) {
                this.scene.saveDraft()
            }

            this.shapeControl.insertLayers(shapes, target.x, target.y, select)
            if (select && !position) {
                const center = this.viewport.centerItem(grid.width, grid.height)
                for (const shape of shapes) {
                    shape.moveTo(shape.x + center.x - target.x, shape.y + center.y - target.y)
                }

                const {width, height} = this.viewport.visibleArea()
                if (grid.width * zoom > width || grid.height * zoom > height) {
                    this.viewport.fit(true)
                }
            }

            if (select) {
                this.scene.saveDraft({separate: true})
            }

            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
            return true
        })
    }

    bindFileInput() {
        this.clipboard = bindClipboard(this)
        const {canvas, scene} = this
        const clearDrop = () => {
            canvas.classList.remove('file-drop')
            delete canvas.dataset.boardDrop
        }

        scene.listen(canvas, 'dragover', event => {
            if (event.dataTransfer.types.includes('Files')) {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                canvas.classList.add('file-drop')
                const files = Array.from(event.dataTransfer.items).filter(item => item.kind === 'file')
                if (files.length === 1 && !files[0].type.startsWith('image/')) {
                    canvas.dataset.boardDrop = event.shiftKey ? 'insert' : 'replace'
                } else {
                    delete canvas.dataset.boardDrop
                }
            }
        })

        scene.listen(canvas, 'dragleave', clearDrop)
        scene.listen(canvas, 'drop', event => {
            clearDrop()
            if (!event.dataTransfer.types.includes('Files')) {
                return
            }

            event.preventDefault()
            const dropped = Array.from(event.dataTransfer.files)
            if (dropped.length === 1 && /\.board$/i.test(dropped[0].name)) {
                this.boardFiles.open(dropped[0], {dropped: true, insertAt: event.shiftKey ? scene.coordinates(event) : null})
                return
            }

            const files = dropped.filter(file => file.type.startsWith('image/'))
            if (files.length) {
                this.importImages(files, scene.coordinates(event))
            }
        })
    }

    canvasBlob(panel, scale) {
        const canvas = renderPanel(panel, scale)
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a PNG.')))
        })
    }

    finishEditing() {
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

    clearHover() {
        this.hover = null
        this.shapeControl.previewConnection()
        this.shapeControl.hoverArrowHandle(null)
    }

    refreshHover(event = this.hover, point) {
        if (point) {
            this.hover = {clientX: point.clientX, clientY: point.clientY}
        } else if (!this.hover) {
            return
        }

        const {x, y} = point ?? this.scene.coordinates(this.hover)
        const {tool} = this.scene
        if (tool === 'arrow') {
            const {ctrlKey, metaKey, altKey, shiftKey} = event
            Object.assign(this.hover, {ctrlKey, metaKey, altKey, shiftKey})
            this.shapeControl.previewConnection(x, y, {skip: ctrlKey || metaKey, fixed: altKey, constrained: shiftKey})
        }

        const hit = this.shapeControl.hitTest(x, y)
        this.shapeControl.hoverArrowHandle(hit)
        this.optimizer.setCursor(hit?.target.cursor || toolCursor(tool))
    }

    setupCanvasGestures() {
        let gesture
        let startPoint
        let lastPoint
        let modifierPoint
        let previewConstrained = false
        const move = (point, event) => {
            const {x, y} = point
            const modified = event.ctrlKey || event.metaKey
            if (gesture) {
                const stationary = gesture.moving && modifierPoint
                    && point.clientX === modifierPoint.clientX && point.clientY === modifierPoint.clientY

                if (stationary && lastPoint === startPoint) {
                    return
                }

                modifierPoint = point
                const constrain = event.shiftKey || (stationary && previewConstrained)
                const alt = event.altKey && !stationary
                if (gesture.move?.(x, y, constrain, alt, modified, point) !== false) {
                    previewConstrained = constrain
                    lastPoint = point
                }
            }
        }

        for (const key of ['Shift', 'Control', 'Meta', 'Alt']) {
            this.optimizer.registerAction(key, (status, event) => {
                if (event.repeat) {
                    return
                }

                if (!gesture) {
                    if (this.scene.tool === 'arrow') {
                        this.refreshHover(event)
                    }

                    return
                }

                if (!modifierPoint) {
                    return
                }

                if (key === 'Shift') {
                    const constrain = gesture.resizing || (gesture.shape && this.scene.tool !== 'pen')
                        || (gesture.moving && (event.ctrlKey || event.metaKey))

                    if (constrain && status === 'down') {
                        move(modifierPoint, event)
                    }

                    return
                }

                const connecting = gesture.shape?.beginConnection
                const snapping = gesture.moving && key !== 'Alt'
                const centering = key === 'Alt' && status === 'down' && !this.shapeControl.rotation
                    && (gesture.resizing || (gesture.shape && !gesture.shape.segments && !gesture.shape.isCreating()))

                if (connecting || snapping || centering) {
                    move(modifierPoint, event)
                }
            })
        }

        const resolveRelease = (event, point) => {
            const type = event.type === 'mouseup' ? 'pointerup' : event.type
            if (!gesture?.move) {
                return type
            }

            const creating = gesture.marquee || gesture.shape?.isCreating()
            const mouse = event.pointerType === 'mouse' || event.type === 'mouseup'
            if (type === 'lostpointercapture' && mouse && !event.buttons && !this.canvas.hasPointerCapture(event.pointerId)
                && creating && lastPoint !== startPoint) {
                return 'pointerup'
            }

            if (type !== 'pointerup' || (point.x === lastPoint.x && point.y === lastPoint.y)) {
                return type
            }

            if (gesture.endpoint && lastPoint === startPoint
                && belowDragThreshold(startPoint, point, {threshold: 3})) {
                return type
            }

            const {shape, marquee} = gesture
            const resizing = gesture.resizing || (shape && !creating)
            if (resizing && lastPoint !== startPoint && modifierPoint !== lastPoint) {
                return type
            }

            const preview = marquee || (creating && shape.hasPreview)
            const releasedShift = mouse && lastPoint !== startPoint && previewConstrained && !event.shiftKey
            if (releasedShift && (gesture.moving || resizing || (preview && shape?.segments))
                && belowDragThreshold(lastPoint, point, {axisLocked: event.shiftKey, threshold: 3})) {
                return type
            }

            if (!mouse || !preview || !retreatsOnRelease(startPoint, lastPoint, point, gesture, event.shiftKey)) {
                move(point, event)
            }

            return type
        }

        this.cancelGesture = reason => {
            this.clearHover()
            modifierPoint = null
            if (gesture) {
                const keepStroke = reason === 'pinch' && gesture.shape?.samples?.length >= 10
                this.shapeControl.finishGesture(gesture, keepStroke ? 'pointerup' : 'pointercancel')
                gesture = null
                this.optimizer.requestDraw()
            }

            this.viewport.cancelSingleTouch()
            this.optimizer.drawing = false
        }

        this.scene.listen(window, 'blur', this.cancelGesture)
        this.optimizer.registerPointer((event, action, {x, y}) => {
            const tool = this.scene.tool
            if (tool === 'hand') {
                return
            }

            const point = {x, y, clientX: event.clientX, clientY: event.clientY}
            const type = action === 'up' ? resolveRelease(event, point) : event.type
            if (action === 'down' || action === 'up' || (action === 'mouseleave' && !gesture)) {
                modifierPoint = null
                this.clearHover()
            }

            if (action === 'overmove') {
                this.refreshHover(event, point)
            } else if (action === 'down') {
                startPoint = point
                previewConstrained = false
                lastPoint = point
                gesture = null
                if (!this.textControl.inputOpen) {
                    gesture = this.shapeControl.startGesture(x, y, event)
                } else {
                    event.preventDefault()
                    this.textControl.focusInput()
                    const {editor} = this.textControl
                    const canDrag = tool === 'select' || !this.toolLocked
                    gesture = {
                        moving: canDrag,
                        move: (nx, ny, shift, alt, snap, pointer) => {
                            if (!canDrag || this.textControl.editor !== editor
                                || belowDragThreshold(event, pointer, {axisLocked: shift})) {
                                return false
                            }

                            gesture = this.textControl.startDrag(x, y, event)
                            return gesture.move?.(nx, ny, shift, alt, snap, pointer)
                        },
                        finish: type => {
                            if (type === 'pointerup' && this.textControl.editor === editor) {
                                this.textControl.submit(false)
                            }
                        },
                    }
                }
            } else if (action === 'move') {
                if (gesture?.shape?.samples) {
                    for (const sample of event.getCoalescedEvents?.() ?? []) {
                        move(this.scene.coordinates(sample), sample)
                    }
                }

                move(point, event)
            } else if (action === 'up') {
                if (gesture) {
                    this.shapeControl.finishGesture(gesture, type)
                    if (gesture.endpoint && type === 'pointerup') {
                        this.refreshHover(event, point)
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

    finishSelection() {
        if (this.textControl.inputOpen) {
            this.textControl.closeInputAndAddText()
        }

        this.shapeControl.selection.clear()
    }

    showBoard(board, selection) {
        if (this.canvasVisit?.id !== board.id) {
            this.canvasVisit = {id: board.id}
            e('#canvas-find:popover-open')?.hidePopover()
        }

        this.scene.panel = board
        this.scene.unbindComponent('welcome')
        this.setTool('select')
        if (selection) {
            this.shapeControl.select(selection)
        }

        this.viewport.sync()
        this.shapeControl.refreshLayers()
    }
}
