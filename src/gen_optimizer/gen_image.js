import GenBox from './gen_box'
import {config} from '../config/config'
import {exportSize} from '../scene/render'

export function imageRect({x, y, w, h, rounded}, inset = 0) {
    const radius = rounded ? Math.min(20, w / 5, h / 5) : 0
    return {
        x: x + inset,
        y: y + inset,
        width: w - 2 * inset,
        height: h - 2 * inset,
        rx: Math.max(0, radius - inset),
    }
}

// Normalized crop coordinates can round just across a source pixel boundary.
function pixel(value) {
    const nearest = Math.round(value)
    const error = Math.abs(value - nearest)
    return error < 1e-8 ? nearest : value
}

export function imageSource({image, crop}) {
    const vector = image.file.type.startsWith('image/svg+xml')
    if (!crop) {
        return {x: 0, y: 0, w: image.width, h: image.height, vector}
    }

    const x = pixel(crop.x * image.width)
    const y = pixel(crop.y * image.height)
    const w = pixel((crop.x + crop.w) * image.width) - x
    const h = pixel((crop.y + crop.h) * image.height) - y
    return {x, y, w, h, vector}
}

const croppedImages = new WeakMap()

// drawImage filters beyond its source rectangle. Isolate intersecting pixels at
// native resolution, keeping fractional offsets for the final resampling pass.
function cropWithinCanvasLimit(image, crop, {x, y, w, h}) {
    if (croppedImages.has(crop)) {
        return croppedImages.get(crop)
    }

    const left = Math.floor(x)
    const top = Math.floor(y)
    const width = Math.ceil(pixel(x + w)) - left
    const height = Math.ceil(pixel(y + h)) - top
    if (width === image.width && height === image.height) {
        return image
    }

    if (exportSize({w: width, h: height}, 1).tooLarge) {
        return null
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(image, -left, -top)
    croppedImages.set(crop, canvas)
    return canvas
}

function drawPixels(context, frame) {
    const {x, y, w, h, flipX, flipY, image, crop} = frame
    context.translate(flipX ? x + w : x, flipY ? y + h : y)
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1)
    if (!crop) {
        context.drawImage(image, 0, 0, w, h)
        return
    }

    const source = imageSource(frame)
    if (!source.vector) {
        const raster = cropWithinCanvasLimit(image, crop, source)
        if (raster) {
            context.drawImage(raster, source.x % 1, source.y % 1, source.w, source.h, 0, 0, w, h)
            return
        }

        context.imageSmoothingEnabled = false
    }

    context.drawImage(image, source.x, source.y, source.w, source.h, 0, 0, w, h)
}

export default class GenImage extends GenBox {
    flipX = false
    flipY = false
    rounded = false
    opacity = 100

    constructor(scene, x, y, image) {
        super(scene, x, y)
        this.image = image
        this.border = 0
        this.w = image.width
        this.h = image.height
    }

    resizeTo(width, height, original) {
        super.resizeTo(width, height)
        this.flipX = original.flipX !== (width < 0)
        this.flipY = original.flipY !== (height < 0)
    }

    static configAttribute() {
        return {
            'config.shapeBorder': {...config.shapeBorder, min: 0, default: 0},
            'config.shapeColor': {...config.shapeColor},
            'config.rounded': {...config.rounded},
            'config.opacity': {...config.opacity, default: 100},
        }
    }

    selected() {
        const fields = GenImage.configAttribute()
        fields['config.shapeBorder'].value = this.border
        fields['config.shapeColor'].value = this.color
        fields['config.rounded'].value = this.rounded
        fields['config.opacity'].value = this.opacity
        return fields
    }

    draw(context = this.context, frame = this) {
        const {w, h, rounded, border, color, opacity} = frame
        if (!opacity || !w || !h) {
            return
        }

        context.save()
        context.globalAlpha *= opacity / 100
        if ('filter' in context) {
            context.filter = 'none'
        }

        const needsClip = rounded || border
        const path = needsClip ? new Path2D() : null
        if (Math.min(w, h) > 2 * border) {
            context.save()
            if (path) {
                const inner = imageRect(frame, border)
                path.roundRect(inner.x, inner.y, inner.width, inner.height, inner.rx)
                context.clip(path)
            }

            drawPixels(context, frame)
            context.restore()
        }

        if (border && rounded) {
            const outer = imageRect(frame)
            path.roundRect(outer.x, outer.y, outer.width, outer.height, outer.rx)
            context.fillStyle = color
            context.fill(path, 'evenodd')
        } else if (border) {
            this.drawBox(context)
        }

        context.restore()
    }
}
