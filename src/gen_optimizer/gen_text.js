import GenShape from "./gen_shape";
import {config} from "../config/config";
import {calTextWH, getRows, isNotBlank} from "./gen_utils";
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
    
    drawtext() {
        let lines = this.text.split('\n')
        let max = lines[0]
        for (let i = 1; i < lines.length; i++) {
            let line = lines[i]
            if (isNotBlank(line) && calTextWH(line, this.font).w > calTextWH(max, this.font).w) {
                max = line
            }
        }
        this.w = calTextWH(max, this.font).w
        let rows = getRows(this.text, this.w, this.font)
        for(let b = 0; b < rows.length; b++){
            this.context.fillText(rows[b], this.x, this.y + (b + 1) * this.h)
        }
        this.h = rows.length * this.h
    }

    update() {
        let p = calTextWH(this.text, this.font)
        this.w = p.w
        this.h = p.h
    }

    draw() {
        this.context.save()
        this.context.font = this.font
        this.context.fillStyle = this.color
        this.context.textBaseline = "bottom"
        this.drawtext()
        this.context.restore()
        super.draw()
    }
}