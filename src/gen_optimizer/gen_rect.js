import GenBox from "./gen_box"
import {config} from "../config/config"
import {parseBoolean} from "./gen_utils"

export default class GenRect extends GenBox {
    constructor(scene, x, y) {
        super(scene, x, y)
        this.fill = parseBoolean(config.shapeFill.value)
    }

    static configAttribute() {
        return {
            "config.shapeBorder": config.shapeBorder,
            "config.shapeColor": config.shapeColor,
            "config.shapeFill": config.shapeFill,
            "config.shapeWidth": config.shapeWidth,
            "config.shapeHeight": config.shapeHeight,
            "config.shapeX": config.shapeX,
            "config.shapeY": config.shapeY,
        }
    }

    draw(context = this.context) {
        this.drawBox(context)
    }
}
