import {e, genRandomString} from "./gen_utils"
import {config, persistedConfig} from "../config/config"
import GenPersistConfigManager from "./gen_persisit_config_manager";
import {canvasRenderToHiDpi, htmlCanvasToHiDpi2} from '../public/js/hidpi-canvas.min'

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
        if (this.canvas.width === width && this.canvas.height === height) return
        this.canvas.width = width
        this.canvas.height = height
        this.canvas.style.width = w + 'px'
        this.canvas.style.height = h + 'px'
        this.setupWrapper()
    }

    getPixelRatio() {
        if (persistedConfig.HIDPI_CANVAS_ENABLED.value === 'false') {
            return 1
        }

        let context = this.context
        let backingStore = context.backingStorePixelRatio ||
            context.webkitBackingStorePixelRatio ||
            context.mozBackingStorePixelRatio ||
            context.msBackingStorePixelRatio ||
            context.oBackingStorePixelRatio ||
            context.backingStorePixelRatio || 1

        return (window.devicePixelRatio || 1) / backingStore
    }

    setCursor(cursor) {
        this.canvas.style.cursor = cursor
    }

    setupWrapper() {
        let self = this
        let zoom = config.zoom.value / 100
        let wrapper = this.canvasWrapper
        wrapper.style.height = (self.canvas.height * zoom) / self.ratio + "px"
        wrapper.style.width = (self.canvas.width * zoom) / self.ratio + "px"
    }

    setup() {
        GenPersistConfigManager.new().loadPersistConfig()
        if (persistedConfig.HIDPI_CANVAS_ENABLED.value === 'true') {
            canvasRenderToHiDpi(CanvasRenderingContext2D.prototype)
            htmlCanvasToHiDpi2(HTMLCanvasElement.prototype)
        }
        this.canvasArea = e("#id-canvas-area")
        this.canvasWrapper = e("#id-canvas-wrapper")
        this.canvas = e("#id-canvas")
        this.context = this.canvas.getContext('2d')
        this.ratio = this.getPixelRatio()
        this.scene = null
        this.panels = [this.createPanel()]
        this.actions = new Map()
        for (const type of ['keydown', 'keyup']) {
            window.addEventListener(type, event => {
                const action = this.actions.get(event.key)
                if (!action || event.target.closest('input, textarea, select, [contenteditable]')) return
                action(type === 'keydown' ? 'down' : 'up')
                this.requestDraw()
            })
        }
        this.mouseActions = []
        this.setupMouse()
        this.setupWrapper()
        this.__start()
    }

    createPanel(image) {
        if (!image) {
            image = new Image(config.canvasWidth.default, config.canvasHeight.default)
            image.dataset.type = 'default_blank'
            image.dataset.name = `default_blank_${genRandomString(5)}.png`
        }
        return {image, width: image.width, height: image.height, points: [], shapes: []}
    }

    setupMouse() {
        let moving = false
        const dispatch = (event, action) => {
            for (const listener of this.mouseActions) listener(event, action)
            if (action !== 'overmove') this.requestDraw()
        }
        for (const type of ['mousedown', 'mousemove', 'mouseup', 'dblclick', 'mouseleave', 'mouseenter']) {
            this.canvas.addEventListener(type, event => {
                if (type === 'mousemove') {
                    dispatch(event, moving ? 'move' : 'overmove')
                    return
                }
                moving = type === 'mousedown'
                const action = type === 'mousedown' ? 'down' : type === 'mouseup' ? 'up' : type
                dispatch(event, action)
            })
        }
        window.addEventListener('click', event => {
            moving = false
            dispatch(event, event.target === this.canvas ? 'clickinscene' : 'clickoutscene')
        })
    }

    registerAction(key, callback) {
        this.actions.set(key, callback)
    }

    resgisterMouse(callback) {
        this.mouseActions.push(callback)
    }

    runWithScene(scene) {
        this.scene = scene
        this.scene.refreshConfig(this.panels)
        this.requestDraw()
    }

    draw() {
        this.scene.draw()
        this.scene.updateActivePanelSnapshot()
    }

    update() {
        this.scene.update()
    }

    requestDraw() {
        if (this.frame != null) return
        this.frame = requestAnimationFrame(() => {
            this.frame = null
            this.updateAndDraw()
        })
    }

    updateAndDraw() {
        this.update()
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
        this.draw()
    }

    __start() {
        this.runCallback(this)
    }

}
