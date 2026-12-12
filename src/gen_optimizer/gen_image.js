import GenBox from "./gen_box"
import {config} from "../config/config"

export default class GenImage extends GenBox {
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
        const {x, y, w, h} = this
        context.drawImage(this.image, x, y, w, h)
        this.drawBox(context)
    }
}
