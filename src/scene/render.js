import {shapeBounds} from '../controls/selection'

export function drawingBounds(panel) {
    if (panel.view) {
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
        if (paper && (panel.view || !paper.transparent)) {
            context.save()
            context.fillStyle = paper.color
            context.fillRect(bounds.x, bounds.y, bounds.w, bounds.h)
            context.restore()
        }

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

export function renderPanel(panel, ratio, preview) {
    const bounds = drawingBounds(panel)
    const output = preview || document.createElement('canvas')
    if (preview) {
        ratio = Math.min(output.width / bounds.w, output.height / bounds.h)
    } else {
        const width = Math.ceil(bounds.w * ratio)
        const height = Math.ceil(bounds.h * ratio)
        if (width > 32767 || height > 32767 || width * height > 64000000) {
            throw new Error('Drawing too large to export. Reduce the resolution or bring the objects closer together.')
        }

        output.width = width
        output.height = height
    }

    const context = output.getContext('2d')
    context.clearRect(0, 0, output.width, output.height)
    context.save()
    if (preview) {
        context.translate((output.width - bounds.w * ratio) / 2, (output.height - bounds.h * ratio) / 2)
        context.beginPath()
        context.rect(0, 0, bounds.w * ratio, bounds.h * ratio)
        context.clip()
    }

    context.scale(ratio, ratio)
    context.translate(-bounds.x, -bounds.y)
    drawBackground(context, panel, bounds, ratio)
    for (let index = panel.shapes.length - 1; index >= 0; index--) {
        const shape = panel.shapes[index]
        if (!shape.isDeleted()) {
            shape.draw(context)
        }
    }
    context.restore()
    return output
}
