import GenBox from "./gen_box"
import {config} from "../config/config"

export default class GenImage extends GenBox {
    constructor(scene, x, y, image) {
        super(scene, x, y)
        this.image = image
        this.w = image.width
        this.h = image.height
    }

    static configAttribute() {
        return {
            "config.shapeBorder": config.shapeBorder,
            "config.shapeColor": config.shapeColor,
            "config.shapeWidth": config.shapeWidth,
            "config.shapeHeight": config.shapeHeight,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    draw() {
        const {x, y, w, h, ratio} = this
        this.context.drawImage(this.image, x * ratio, y * ratio, w * ratio, h * ratio)
        this.drawBox()
    }
}
