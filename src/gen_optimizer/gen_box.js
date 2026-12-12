import GenShape from "./gen_shape"
import GenDragger from "./gen_dragger"
import {config} from "../config/config"

export default class GenBox extends GenShape {
    constructor(scene, x, y) {
        super(scene)
        this.x = this.startX = x
        this.y = this.startY = y
        this.w = 0
        this.h = 0
        this.border = config.shapeBorder.value
        this.color = config.shapeColor.value
    }

    selected() {
        config.shapeBorder.value = this.border
        config.shapeColor.value = this.color
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        config.shapeWidth.value = this.w
        config.shapeHeight.value = this.h
        if (this.fill !== undefined) {
            config.shapeFill.value = this.fill
        }

        return this.constructor.configAttribute()
    }

    creating(x, y) {
        this.resizeFrom(this.startX, this.startY, x, y)
    }

    resizeFrom(left, top, x, y) {
        this.x = Math.min(left, x)
        this.y = Math.min(top, y)
        this.w = Math.abs(x - left)
        this.h = Math.abs(y - top)
    }

    setupDraggers() {
        for (const [right, bottom] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const position = () => ({x: this.x + right * this.w, y: this.y + bottom * this.h})
            const startDrag = () => {
                const anchorX = this.x + (1 - right) * this.w
                const anchorY = this.y + (1 - bottom) * this.h
                return (x, y) => this.resizeFrom(anchorX, anchorY, x, y)
            }
            const cursor = right === bottom ? 'nwse-resize' : 'nesw-resize'
            this.draggers.push(new GenDragger(position, startDrag, cursor))
        }
    }

    checkStatus() {
        if (this.w <= 0 || this.h <= 0) {
            this.deleted()
        }
    }

    drawBox(context = this.context) {
        const {x, y, w, h, border, color} = this
        context.save()
        if (this.fill || w <= 2 * border || h <= 2 * border) {
            context.fillStyle = color
            context.fillRect(x, y, w, h)
        } else if (border > 0) {
            context.strokeStyle = color
            context.lineWidth = border
            context.strokeRect(x + border / 2, y + border / 2, w - border, h - border)
        }

        context.restore()
    }
}
