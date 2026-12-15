import {imageRect, imageSource} from '../gen_optimizer/gen_image'
import {exportSize} from './render'
import {svg} from './svg_element'

const sizeError = 'Image too large to embed in SVG. Crop the image or use a smaller source.'

function embeddedPngSize(shape) {
    if (Math.min(shape.w, shape.h) <= 2 * shape.border) {
        return null
    }

    const {x, y, w, h, vector} = imageSource(shape)
    const wholePixels = [x, y, w, h].every(Number.isInteger)
    if (!vector && wholePixels) {
        return exportSize({w, h}, 1)
    }

    return exportSize({w: Math.max(w, shape.w), h: Math.max(h, shape.h)}, 1)
}

export function svgSizeError(panel) {
    const oversized = panel.shapes.some(shape =>
        shape.image && shape.opacity !== 0 && !shape.isDeleted() && embeddedPngSize(shape)?.tooLarge)

    return oversized && sizeError
}

function encodeVisiblePixels(shape, {width, height, tooLarge}) {
    if (tooLarge) {
        throw new Error(sizeError)
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    shape.draw(canvas.getContext('2d'), {
        ...shape,
        x: 0,
        y: 0,
        w: width,
        h: height,
        border: 0,
        rounded: false,
        opacity: 100,
    })

    const url = canvas.toDataURL()
    if (!url.startsWith('data:image/png;base64,')) {
        throw new Error('Could not embed the image in SVG.')
    }

    return url
}

export function svgImage(shape, placement, id, images) {
    const {border, color} = shape
    const frame = imageRect(placement)
    const size = embeddedPngSize(shape)
    if (!size) {
        return svg('rect', {...frame, fill: color})
    }

    let href = images.get(shape)
    if (!href) {
        href = encodeVisiblePixels(shape, size)
        images.set(shape, href)
    }

    const {x, y, width, height} = frame
    const image = svg('image', {x, y, width, height, preserveAspectRatio: 'none', href})
    if (!frame.rx && !border) {
        return image
    }

    const clearBorder = border && color === 'transparent'
    const clip = svg('clipPath', {id}, svg('rect', clearBorder ? imageRect(placement, border) : frame))
    const group = svg('g', {'clip-path': `url(#${id})`}, clip, image)
    if (border && !clearBorder) {
        group.append(svg('rect', {...frame, fill: 'none', stroke: color, 'stroke-width': 2 * border}))
    }

    return group
}
