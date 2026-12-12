import {config} from "../config/config"

export default class GenPoint {
    constructor(scene, x, y, status) {
        this.x = x
        this.y = y
        this.status = status
        this.color = config.penColor.value
        this.lineWidth = config.penWeight.value
    }

    static new(...args) {
        return new this(...args)
    }

    static defaultConfigAttribute() {
        return {
            "config.penWeight": config.penWeight,
            "config.penColor": config.penColor,
        }
    }
}
