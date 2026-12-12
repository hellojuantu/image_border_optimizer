import GenShape from "./gen_shape"
import {config} from "../config/config"

export default class GenText extends GenShape {
    constructor(scene, text, x, y) {
        super(scene)
        this.text = text
        this.x = x
        this.y = y
        this.font = config.textFont.value
        this.color = config.textColor.value
        this.isText = true
    }

    static configAttribute() {
        return {
            "config.textFont": config.textFont,
            "config.textColor": config.textColor,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    selected() {
        config.textFont.value = this.font
        config.textColor.value = this.color
        config.shapeX.value = this.x
        config.shapeY.value = this.y
        return GenText.configAttribute()
    }

    update() {
        if (this.measuredText === this.text && this.measuredFont === this.font) {
            return
        }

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
    }
}
