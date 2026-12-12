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
        this.numberOfDraggers = 4
    }

    selected() {
        super.selected()
        config.shapeBorder.value = this.border
        config.shapeColor.value = this.color
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        config.shapeWidth.value = this.w
        config.shapeHeight.value = this.h
        if (this.fill !== undefined) config.shapeFill.value = this.fill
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
            const handle = GenDragger.new(this, 0, 0)
            handle.resetPosition = () => {
                handle.x = this.x + right * this.w - handle.w / 2
                handle.y = this.y + bottom * this.h - handle.h / 2
            }
            handle.calculateOffset = () => {
                handle.anchorX = this.x + (1 - right) * this.w
                handle.anchorY = this.y + (1 - bottom) * this.h
            }
            this.addDragger(handle)
        }
    }

    movingByDragger(handle, x, y) {
        this.resizeFrom(handle.anchorX, handle.anchorY, x, y)
    }

    pointInShapeFrame(x, y) {
        return this.isCreating() || this.pointInFrame(x, y)
    }

    checkStatus() {
        if (this.w <= 0 || this.h <= 0) this.deleted()
    }

    connectDraggers() {
        this.context.moveTo(this.x, this.y)
        this.context.lineTo(this.x + this.w, this.y)
        this.context.lineTo(this.x + this.w, this.y + this.h)
        this.context.lineTo(this.x, this.y + this.h)
    }

    drawBox() {
        const {context, x, y, w, h, border, color} = this
        context.save()
        if (this.fill || w <= 2 * border || h <= 2 * border) {
            context.fillStyle = color
            context.fillRect(x, y, w, h)
        } else if (border > 0) {
            context.strokeStyle = color
            context.lineWidth = border * this.ratio
            context.strokeRect(x + border / 2, y + border / 2, w - border, h - border)
        }
        context.restore()
    }
}
