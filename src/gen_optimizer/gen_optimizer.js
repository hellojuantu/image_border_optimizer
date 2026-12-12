import {createBoard} from '../controls/board'
import {e} from "./gen_utils"
import {config, createFrame, persistedConfig} from "../config/config"
import {loadSettings} from "../config/settings"

export default class GenOptimizer {
    constructor(runCallback) {
        this.runCallback = runCallback
        this.setup()
    }

    static instance(runCallback) {
        this.i = this.i || new this(runCallback)
        return this.i
    }

    updateCanvasHW(h, w) {
        const width = Math.floor(w * this.ratio)
        const height = Math.floor(h * this.ratio)
        if (this.canvas.width === width && this.canvas.height === height) {
            return
        }

        this.canvas.width = width
        this.canvas.height = height
        this.context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
        this.canvas.style.width = w + 'px'
        this.canvas.style.height = h + 'px'
        this.setupWrapper()
    }

    applyResolution() {
        const display = persistedConfig.HIDPI_CANVAS_ENABLED.value === 'true'
        const ratio = display ? window.devicePixelRatio || 1 : 1
        if (ratio === this.ratio) {
            return
        }

        this.ratio = ratio
        this.context.setTransform(ratio, 0, 0, ratio, 0, 0)
        if (this.scene) {
            this.scene.getComponent('panelSelector').resizePreviews()
            this.updateAndDraw()
        }
    }

    setCursor(cursor) {
        this.canvas.style.cursor = cursor
    }

    setupWrapper() {
        let self = this
        const zoom = this.panels[config.index.value]?.view ? 1 : config.zoom.value / 100
        this.canvas.style.transform = `scale(${zoom})`
        let wrapper = this.canvasWrapper
        wrapper.style.height = (self.canvas.height * zoom) / self.ratio + "px"
        wrapper.style.width = (self.canvas.width * zoom) / self.ratio + "px"
    }

    setup() {
        loadSettings()
        this.canvasArea = e("#id-canvas-area")
        this.canvasWrapper = e("#id-canvas-wrapper")
        this.canvas = e("#id-canvas")
        this.context = this.canvas.getContext('2d')
        this.applyResolution()
        window.addEventListener('resize', () => this.applyResolution())
        this.scene = null
        const board = createBoard(this.createPanel())
        board.image.dataset.name = 'Whiteboard.png'
        this.panels = [board]
        this.actions = new Map()
        for (const type of ['keydown', 'keyup']) {
            window.addEventListener(type, event => {
                const action = this.actions.get(event.key) || this.actions.get(event.key.toLowerCase())
                if (!action || event.target.closest('input, textarea, select, dialog, [contenteditable]')) {
                    return
                }

                action(type === 'keydown' ? 'down' : 'up', event)
                this.requestDraw()
            })
        }
        this.mouseActions = []
        this.setupMouse()
        this.setupWrapper()
        this.__start()
    }

    createPanel(image, preset) {
        if (!image) {
            image = new Image(config.canvasWidth.default, config.canvasHeight.default)
            image.dataset.type = 'default_blank'
            image.dataset.name = `Canvas ${(this.panels?.length || 0) + 1}.png`
        }

        return {image, width: image.width, height: image.height, frame: createFrame(preset), shapes: []}
    }

    coordinates(event) {
        const view = this.panels[config.index.value].view
        if (!view) {
            return {x: event.offsetX, y: event.offsetY}
        }

        const zoom = config.zoom.value / 100
        return {x: view.x + event.offsetX / zoom, y: view.y + event.offsetY / zoom}
    }

    setupMouse() {
        const dispatch = (event, action) => {
            const point = this.coordinates(event)
            for (const listener of this.mouseActions) {
                listener(event, action, point)
            }

            if (action !== 'overmove') {
                this.requestDraw()
            }
        }
        this.canvas.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0) {
                return
            }

            document.activeElement?.blur()
            this.canvas.setPointerCapture(event.pointerId)
            this.drawing = true
            dispatch(event, 'down')
        })
        this.canvas.addEventListener('pointermove', event => {
            if (event.isPrimary) {
                dispatch(event, this.drawing ? 'move' : 'overmove')
            }
        })
        const finish = event => {
            if (!this.drawing || !event.isPrimary) {
                return
            }

            this.drawing = false
            dispatch(event, 'up')
        }
        this.canvas.addEventListener('pointerup', finish)
        this.canvas.addEventListener('pointercancel', finish)
        this.canvas.addEventListener('lostpointercapture', finish)
        for (const action of ['dblclick', 'mouseenter', 'mouseleave']) {
            this.canvas.addEventListener(action, event => dispatch(event, action))
        }
    }

    registerAction(key, callback) {
        this.actions.set(key, callback)
    }

    resgisterMouse(callback) {
        this.mouseActions.push(callback)
    }

    async runWithScene(scene) {
        this.scene = scene
        const index = await scene.restore?.()
        scene.refreshConfig(this.panels, index)
        this.requestDraw()
        e('#id-loading-area').classList.add('hide')
    }

    draw() {
        this.scene.draw()
        this.context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
        this.scene.updateActivePanelSnapshot()
    }

    update() {
        this.scene.update()
    }

    requestDraw() {
        if (this.frame != null) {
            return
        }

        this.frame = requestAnimationFrame(() => {
            this.frame = null
            this.updateAndDraw()
            this.scene.saveDraft?.()
        })
    }

    updateAndDraw() {
        this.update()
        this.context.clearRect(0, 0, this.canvas.width / this.ratio, this.canvas.height / this.ratio)
        this.draw()
    }

    __start() {
        this.runCallback(this)
    }

}
