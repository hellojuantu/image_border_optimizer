import GenBox from "./gen_box"
import {config} from "../config/config"

export default class GenImage extends GenBox {
    flipX = false
    flipY = false

    constructor(scene, x, y, image) {
        super(scene, x, y)
        this.image = image
        this.border = 0
        this.w = image.width
        this.h = image.height
    }

    static configAttribute() {
        return {
            "config.shapeBorder": {...config.shapeBorder, min: 0},
            "config.shapeColor": config.shapeColor,
            "config.shapeWidth": config.shapeWidth,
            "config.shapeHeight": config.shapeHeight,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    draw(context = this.context) {
        const {x, y, w, h, flipX, flipY} = this
        context.save()
        context.translate(flipX ? x + w : x, flipY ? y + h : y)
        context.scale(flipX ? -1 : 1, flipY ? -1 : 1)
        if ('filter' in context) {
            context.filter = 'none'
        }

        context.drawImage(this.image, 0, 0, w, h)
        context.restore()
        this.drawBox(context)
    }
}
