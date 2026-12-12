import GenShape from "./gen_shape";
import {config} from "../config/config";
import Vector from "./gen_vector";

export default class GenText extends GenShape {
    constructor(scene, text, x, y) {
        super(scene)
        this.text = text
        this.x = x
        this.y = y
        this.font = config.textFont.value
        this.color = config.textColor.value
        this.status = this.enumStatus.creating
        this.isText = true
        this.numberOfDraggers = 2
    }
    
    static configAttribute() {
        return {
            "config.textFont": config.textFont,
            "config.textColor": config.textColor,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,            
        }
    }

    moving(x, y) {
        super.moving(x, y)
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        this.scene.getComponent("attribute").buildWith(this.selected())
    }

    selected() {
        super.selected()
        this.updateControls("config.textFont.value", this.font)
        this.updateControls("config.textColor.value", this.color)
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        return GenText.configAttribute()
    }
    
    static new (...args) {
        return new this(...args)
    }

    fillProp(prop) {
        for (let p of Object.keys(prop)) {
            this[p] = prop[p]
        }
        return this
    }

    pointInShapeFrame(x, y) {
        return this.pointInFrame(x, y)
    }

    connectDraggers() {
        this.position = {
            'leftTop': Vector.new(this.x, this.y),
            'leftBottom': Vector.new(this.x, this.y + this.h),
            'rightTop': Vector.new(this.x + this.w, this.y),
            'rightBottom': Vector.new(this.x + this.w, this.y + this.h),
        }
        let leftTop = this.position.leftTop
        let rightTop = this.position.rightTop
        let leftBottom = this.position.leftBottom
        let rightBottom = this.position.rightBottom
        this.context.moveTo(leftTop.x, leftTop.y)
        this.context.lineTo(rightTop.x, rightTop.y)
        this.context.lineTo(rightBottom.x, rightBottom.y)
        this.context.lineTo(leftBottom.x, leftBottom.y)
        this.context.lineTo(leftTop.x, leftTop.y)     
    }
    
    update() {
        if (this.measuredText === this.text && this.measuredFont === this.font) return
        this.measuredText = this.text
        this.measuredFont = this.font
        this.lines = this.text.split('\n')
        this.context.save()
        this.context.font = this.font
        const metrics = this.context.measureText(this.text)
        this.lineHeight = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent
        this.h = this.lines.length * this.lineHeight
        this.w = 0
        for (const line of this.lines) {
            this.w = Math.max(this.w, this.context.measureText(line).width)
        }
        this.context.restore()
    }

    draw() {
        this.context.save()
        this.context.font = this.font
        this.context.fillStyle = this.color
        this.context.textBaseline = "bottom"
        this.lines.forEach((line, index) => {
            this.context.fillText(line, this.x, this.y + (index + 1) * this.lineHeight)
        })
        this.context.restore()
        super.draw()
    }
}