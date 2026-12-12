import GenControls from "../gen_optimizer/gen_controls";
import {config} from "../config/config";

export default class PanelControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.imageChanges = []
    }

    delete(index) {
        this.panels.splice(index, 1)
        this.imageChanges.splice(index, 1)
    }

    getChanges(index) { 
        return this.imageChanges[index] || {
            points: [],
            texts: [],
            shapes: [],
        }
    }

    save(points, texts, shapes) {
        this.imageChanges[config.index.value] = {
            points: points,
            texts: texts,
            shapes: shapes,
        }
    }

    draw() {
        let self = this
        let canvas = self.canvas
        let context = self.context
        let img = self.panels[config.index.value]
        if (img == null) {
            return
        }
        if (img.dataset.type == 'default_blank') {
            let w = config.canvasWidth.value
            let h = config.canvasHeight.value
            self.optimizer.updateCanvasHW(h, w)
            context.drawImage(img, 0, 0)
            return
        }
        let offset = config.imageOffset.value
        let w = config.canvasWidth.value + offset
        let h = config.canvasHeight.value + offset
        self.optimizer.updateCanvasHW(h, w)
        const shadow = config.shadowOffset.value
        const x = (canvas.width / this.ratio - img.width - shadow) / 2
        const y = (canvas.height / this.ratio - img.height - shadow) / 2
        this.drawShadow(img, x, y)
        this.drawWhiteBg(img, x, y)
        context.drawImage(img, x * this.ratio, y * this.ratio, img.width * this.ratio, img.height * this.ratio)
        this.drawBorder(img, x, y)
    }

    drawWhiteBg(img, x, y) {
        let context = this.context
        context.save()
        context.fillStyle = "#fff"
        context.fillRect(x, y, img.width, img.height)
        context.restore()
    }
    
    drawShadow(img, ox, oy) {
        let shadowOffset = config.shadowOffset.value
        this.context.save()
        this.context.globalAlpha = config.shadowColorAlpha.value / 10
        this.context.shadowOffsetX = shadowOffset
        this.context.shadowOffsetY = shadowOffset
        this.context.shadowColor = config.shadowColor.value
        this.context.shadowBlur = config.shadowBlur.value
        this.context.fillRect(ox, oy, img.width, img.height)
        this.context.restore()
    }

    drawBorder(img, ox, oy) {
        this.context.save()
        this.context.lineWidth = config.borderLength.value
        this.context.strokeStyle = config.borderColor.value
        this.context.beginPath()
        this.context.moveTo(ox, oy)
        this.context.lineTo(ox, oy + img.height)
        this.context.lineTo(ox + img.width, oy + img.height)
        this.context.lineTo(ox + img.width, oy)
        this.context.lineTo(ox, oy)
        this.context.closePath()
        this.context.stroke()
        this.context.restore()
    }

    defaultConfigAttribute() {
        let config = this.configAttribute()
        Object.values(config).forEach((c) => {
            c['value'] = c['default']
        })
        return config 
    }

    configAttribute() {
        return {
            "config.borderLength": config.borderLength, 
            "config.borderColor": config.borderColor,
            "config.shadowOffset": config.shadowOffset,
            "config.shadowColorAlpha": config.shadowColorAlpha,
            "config.shadowColor": config.shadowColor,
            "config.shadowBlur": config.shadowBlur,
            "config.imageOffset": config.imageOffset,
        }
    }
}