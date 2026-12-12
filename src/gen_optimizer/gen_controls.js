import {parseBoolean} from "./gen_utils"
import {config} from "../config/config"

export default class GenControls {
    constructor(scene) {
        this.optimizer = scene.optimizer
        this.canvasArea = this.optimizer.canvasArea
        this.canvas = this.optimizer.canvas
        this.context = this.optimizer.context
        this.panels = this.optimizer.panels
        this.scene = scene
        this.draggerLineWidth = 1
    }

    static new(...args) {
        return new this(...args)
    }

    get ratio() {
        return this.optimizer.ratio
    }

    get panel() {
        return this.panels[config.index.value]
    }

    addElement() {
        this.scene.elements.push(this)
        return this
    }

    coordinateToCanvas(x, y) {
        let canvasBound = this.canvas.getBoundingClientRect()
        let zoom = config.zoom.value / 100
        return {
            "x": x / zoom - canvasBound.left,
            "y": y / zoom - canvasBound.top,
        }
    }

    canvasToCoordinate(x, y) {
        let canvasBound = this.canvas.getBoundingClientRect()
        let zoom = config.zoom.value / 100
        return {
            "x": x * zoom + canvasBound.left,
            "y": y * zoom + canvasBound.top,
        }
    }

    pageToCanvas(x, y) {
        let self = this
        let zoom = config.zoom.value / 100
        return {
            "x": x / zoom - self.canvas.offsetLeft + self.canvasArea.scrollLeft,
            "y": y / zoom - self.canvas.offsetTop + self.canvasArea.scrollTop,
        }
    }

    canvasToPage(x, y) {
        let self = this
        let zoom = config.zoom.value / 100
        return {
            "x": x * zoom + self.canvas.offsetLeft - self.canvasArea.scrollLeft,
            "y": y * zoom + self.canvas.offsetTop - self.canvasArea.scrollTop,
        }
    }

    pointInFrame(x, y) {
        let xIn = x >= this.x && x <= this.x + this.w
        let yIn = y >= this.y && y <= this.y + this.h
        return xIn && yIn
    }

    pointInHollowFrame(x, y, border) {
        let xIn = x >= this.x && x <= this.x + this.w
        let yIn = y >= this.y && y <= this.y + this.h
        let inFrame = xIn && yIn
        let xIn2 = x >= this.x + border && x <= this.x + this.w - border
        let yIn2 = y >= this.y + border && y <= this.y + this.h - border
        let inHollow = xIn2 && yIn2
        return inFrame && !inHollow
    }
    
    updateControls(binding, value) {
        const [, key, property] = binding.split('.')
        const field = config[key]
        const parsed = this.parseValueWithType(value, field.valueType)
        field[property] = parsed
        return parsed
    }

    parseValueWithType(value, type) {
        if (Number.isNaN(value)) {
            value = null
        }
        switch (type) {
            case 'number':
                return parseFloat(value || 0)
            case 'string':
                return String(value || '')
            case 'boolean':
                return parseBoolean(value || false)
            default:
                return value || null
        }
    }

    
    draw() {
    }

    update() {
    }
    
}