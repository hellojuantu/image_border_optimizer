import {config} from "../config/config"

export default class GenControls {
    constructor(scene) {
        this.optimizer = scene.optimizer
        this.canvasArea = this.optimizer.canvasArea
        this.canvas = this.optimizer.canvas
        this.context = this.optimizer.context
        this.panels = this.optimizer.panels
        this.scene = scene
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

    pointInFrame(x, y) {
        let xIn = x >= this.x && x <= this.x + this.w
        let yIn = y >= this.y && y <= this.y + this.h
        return xIn && yIn
    }

    draw() {
    }

    update() {
    }

}
