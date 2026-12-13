import {shapeBounds} from '../controls/selection'

export function drawingBounds(panel) {
    if (!panel.image.file) {
        const bounds = shapeBounds(panel.shapes)
        if (bounds) {
            const pad = 20
            return {x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + 2 * pad, h: bounds.h + 2 * pad}
        }
    }

    const padding = panel.image.file ? panel.frame.imageOffset.value : 0
    return {x: 0, y: 0, w: Math.max(1, panel.width + padding), h: Math.max(1, panel.height + padding)}
}

export function drawBackground(context, panel, bounds, ratio) {
    const {image, frame, paper} = panel
    if (!image.file) {
        context.save()
        context.resetTransform()
        context.fillStyle = paper.color
        context.fillRect(0, 0, context.canvas.width, context.canvas.height)
        context.restore()
        return
    }

    const offset = frame.shadowColorAlpha.value > 0 ? frame.shadowOffset.value : 0
    const x = (bounds.w - image.width - offset) / 2
    const y = (bounds.h - image.height - offset) / 2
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

export function renderPanel(panel, ratio) {
    const bounds = drawingBounds(panel)
    const width = Math.ceil(bounds.w * ratio)
    const height = Math.ceil(bounds.h * ratio)
    if (width > 32767 || height > 32767 || width * height > 64000000) {
        throw new Error('Drawing too large to export. Reduce the resolution or bring the objects closer together.')
    }

    const output = document.createElement('canvas')
    output.width = width
    output.height = height
    const context = output.getContext('2d')
    context.scale(ratio, ratio)
    context.translate(-bounds.x, -bounds.y)
    drawBackground(context, panel, bounds, ratio)
    for (let index = panel.shapes.length - 1; index >= 0; index--) {
        const shape = panel.shapes[index]
        if (!shape.isDeleted()) {
            shape.render(context)
        }
    }

    return output
}
