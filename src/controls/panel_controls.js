import GenControls from "../gen_optimizer/gen_controls"

export default class PanelControls extends GenControls {
    delete(index) {
        this.panels.splice(index, 1)
    }

    draw() {
        const {image, width, height, frame} = this.panel
        const blank = image.dataset.type === 'default_blank'
        const padding = blank ? 0 : frame.imageOffset.value
        this.optimizer.updateCanvasHW(Math.max(1, height + padding), Math.max(1, width + padding))
        if (blank) {
            return
        }

        const {context, canvas, ratio} = this
        const offset = frame.shadowColorAlpha.value > 0 ? frame.shadowOffset.value : 0
        const x = (canvas.width / ratio - image.width - offset) / 2
        const y = (canvas.height / ratio - image.height - offset) / 2
        context.save()
        if (frame.shadowColorAlpha.value > 0) {
            const alpha = Math.round(frame.shadowColorAlpha.value * 25.5)
            context.shadowColor = frame.shadowColor.value + alpha.toString(16).padStart(2, '0')
            context.shadowOffsetX = context.shadowOffsetY = offset * ratio
            context.shadowBlur = frame.shadowBlur.value * ratio
        }

        context.drawImage(image, x, y)
        context.restore()

        if (frame.borderLength.value > 0) {
            context.save()
            context.lineWidth = frame.borderLength.value
            context.strokeStyle = frame.borderColor.value
            context.strokeRect(x, y, image.width, image.height)
            context.restore()
        }
    }

    configAttribute() {
        return Object.fromEntries(Object.entries(this.panel.frame).map(([key, field]) => ['config.' + key, field]))
    }
}
