import {imageRadius, imageSource} from '../gen_optimizer/gen_image'
import {exportSize} from './render'
import {svg} from './svg_element'

const sizeError = 'Image too large to embed in SVG. Crop the image or use a smaller source.'

function embeddedSize(shape) {
    if (Math.min(shape.w, shape.h) <= 2 * shape.border) {
        return null
    }

    // Integer-aligned bitmaps can be scaled by the SVG viewer. Vector detail
    // and fractional pixel offsets must be resolved before encoding the PNG.
    const {x, y, w, h, vector} = imageSource(shape)
    const resample = vector || ![x, y, w, h].every(Number.isInteger)
    return exportSize(resample ? {w: Math.max(w, shape.w), h: Math.max(h, shape.h)} : {w, h}, 1)
}

export function svgSizeError(panel) {
    const oversized = panel.shapes.some(shape =>
        shape.image && shape.opacity !== 0 && !shape.isDeleted() && embeddedSize(shape)?.tooLarge)

    return oversized && sizeError
}

// Re-encode the visible source pixels so neither cropped content nor SVG markup leaves the board.
function embeddedPixels(shape, {width, height, tooLarge}) {
    if (tooLarge) {
        throw new Error(sizeError)
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    shape.draw(canvas.getContext('2d'), {
        ...shape, x: 0, y: 0, w: width, h: height, border: 0, rounded: false, opacity: 100,
    })

    const url = canvas.toDataURL()
    if (!url.startsWith('data:image/png;base64,')) {
        throw new Error('Could not embed the image in SVG.')
    }

    return url
}

export function svgImage(shape, id, images) {
    const {x, y, w, h, border, color} = shape
    const bounds = {x, y, width: w, height: h}
    const frame = {...bounds, rx: imageRadius(shape)}
    const size = embeddedSize(shape)
    if (!size) {
        return svg('rect', {...frame, fill: color})
    }

    let href = images?.get(shape)
    if (!href) {
        href = embeddedPixels(shape, size)
        images?.set(shape, href)
    }

    const image = svg('image', {...bounds, preserveAspectRatio: 'none', href})
    if (!frame.rx && !border) {
        return image
    }

    const clip = svg('clipPath', {id}, svg('rect', frame))
    const group = svg('g', {'clip-path': `url(#${id})`}, clip, image)
    if (border) {
        // The clip keeps just the inner half of the stroke, including at rounded corners.
        group.append(svg('rect', {...frame, fill: 'none', stroke: color, 'stroke-width': 2 * border}))
    }

    return group
}
