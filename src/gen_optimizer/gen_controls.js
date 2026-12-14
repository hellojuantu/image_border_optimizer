export default class GenControls {
    constructor(scene) {
        this.optimizer = scene.optimizer
        this.canvasArea = this.optimizer.canvasArea
        this.canvas = this.optimizer.canvas
        this.context = this.optimizer.context
        this.panels = scene.panels
        this.scene = scene
    }

    static new(...args) {
        return new this(...args)
    }

    get ratio() {
        return this.optimizer.ratio
    }

    get panel() {
        return this.scene.panel
    }

    addElement() {
        this.scene.elements.push(this)
        return this
    }

    pointInFrame(x, y) {
        const xIn = x >= this.x && x <= this.x + this.w
        const yIn = y >= this.y && y <= this.y + this.h
        return xIn && yIn
    }

    draw() {
    }

    update() {
    }

}
