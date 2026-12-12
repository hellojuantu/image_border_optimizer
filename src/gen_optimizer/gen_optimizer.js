import {e, genRandomString, log} from "./gen_utils"
import {config, persistedConfig} from "../config/config"
import GenPersistConfigManager from "./gen_persisit_config_manager";
import {canvasRenderToHiDpi, htmlCanvasToHiDpi2} from '../public/js/hidpi-canvas.min'

export default class GenOptimizer {
    constructor(runCallback) {
        this.runCallback = runCallback
        window.fps = 90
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
        this.blankPanel = {
            src: this.canvas.toDataURL("image/png"),
            w: this.canvas.width,
            h: this.canvas.height,
        }
        this.scene = null
        this.panels = []
        this.setupBlankPanel()
        this.actions = {}
        this.keydowns = {}
        window.addEventListener('keydown', event => {
            log("keydown", event.key)
            this.keydowns[event.key] = 'down'
        })
        window.addEventListener('keyup', event => {
            this.keydowns[event.key] = 'up'
        })
        this.mouseActions = []
        this.setupMouse()
        this.setupWrapper()
        this.__start()
    }

    defaultBlankPanel() {
        let image = new Image()
        image.src = this.blankPanel.src
        image.width = this.blankPanel.w
        image.height = this.blankPanel.h
        image.dataset.type = 'default_blank'
        image.dataset.name = `default_blank_${genRandomString(5)}.png`
        return image
    }

    setupBlankPanel() {
        let blankPanel = this.defaultBlankPanel()
        this.panels.push(blankPanel)
    }

    setupMouse() {
        let self = this
        let moving = false
        this.canvas.addEventListener('mousedown', event => {
            moving = true
            for (const a of self.mouseActions) {
                a(event, 'down')
            }
        })
        this.canvas.addEventListener('mousemove', event => {
            if (moving) {
                for (const a of self.mouseActions) {
                    a(event, 'move')
                }
            } else {
                for (const a of self.mouseActions) {
                    a(event, 'overmove')
                }
            }
        })
        this.canvas.addEventListener('mouseup', event => {
            moving = false
            for (const a of self.mouseActions) {
                a(event, 'up')
            }
        })
        this.canvas.addEventListener('dblclick', event => {
            moving = false
            for (const a of self.mouseActions) {
                a(event, 'dblclick')
            }
        })
        this.canvas.addEventListener('mouseleave', event => {
            moving = false
            for (const a of self.mouseActions) {
                a(event, 'mouseleave')
            }
        })
        this.canvas.addEventListener('mouseenter', event => {
            moving = false
            for (const a of self.mouseActions) {
                a(event, 'mouseenter')
            }
        })
        window.addEventListener('click', event => {
            moving = false
            if (event.target == this.canvas) {
                for (const a of self.mouseActions) {
                    a(event, 'clickinscene')
                }
            } else {
                for (const a of self.mouseActions) {
                    a(event, 'clickoutscene')
                }
            }
        })
    }

    registerAction(key, callback) {
        this.actions[key] = callback
    }

    resgisterMouse(callback) {
        this.mouseActions.push(callback)
    }

    runWithScene(scene) {
        let self = this
        this.scene = scene
        this.scene.refreshConfig(this.panels)
        self.runloop()
    }

    draw() {
        this.scene.draw()
        this.scene.updateActivePanelSnapshot()
    }

    update() {
        this.scene.update()
    }

    updateAndDraw() {
        let g = this
        g.update()
        g.context.clearRect(0, 0, g.canvas.width, g.canvas.height)
        g.draw()
    }

    runloop() {
        let g = this
        let actions = Object.keys(g.actions)
        for (let i = 0; i < actions.length; i++) {
            let key = actions[i]
            let status = g.keydowns[key]
            if (status == 'down') {
                g.actions[key]('down')
            } else if (status == 'up') {
                g.actions[key]('up')
                g.keydowns[key] = null
            }
        }
        g.updateAndDraw()
        setTimeout(function () {
            g.runloop()
        }, 1000 / window.fps)
    }

    __start() {
        this.runCallback(this)
    }

}
