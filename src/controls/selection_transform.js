import GenDragger from '../gen_optimizer/gen_dragger'
import {fontMetrics} from '../gen_optimizer/gen_text'

function geometry(shape) {
    const {x, y, w, h, fromX, fromY, toX, toY, fromBinding, toBinding} = shape
    const data = shape.segments ? {fromX, fromY, toX, toY, fromBinding, toBinding} : {x, y, w, h, angle: shape.angle}
    if (shape.isText) {
        data.font = shape.font
    }

    if (shape.label) {
        data.label = shape.label
    }

    if (shape.image) {
        data.flipX = shape.flipX
        data.flipY = shape.flipY
    }

    if (shape.vertices) {
        data.vertices = shape.vertices
    }

    return data
}

export function startTransform(selection, target, x, y) {
    const before = new Map()
    for (const shape of selection.items) {
        before.set(shape, geometry(shape))
    }

    const move = target ? target.startDrag(x, y, before) : selection.startMove(x, y)
    return {
        move,
        finish(type) {
            if (type !== 'pointerup') {
                for (const [shape, original] of before) {
                    Object.assign(shape, original)
                }

                for (const shape of before.keys()) {
                    shape.update()
                }
            }
        },
    }
}

function scaleFont(context, font, factor) {
    if (factor === 1) {
        return font
    }

    const normalized = /[\d.]+px/.test(font) ? font : fontMetrics(context, font).font
    return normalized.replace(/([\d.]+)px/, (_, size) => Math.max(1, size * factor) + 'px')
}

function resize(before, anchorX, anchorY, sx, sy, proportional) {
    const mapX = x => x + (x - anchorX) * (sx - 1)
    const mapY = y => y + (y - anchorY) * (sy - 1)
    const fontScale = proportional ? Math.abs(sx) : 1
    for (const [shape, original] of before) {
        if (original.label) {
            shape.label = {...original.label, font: scaleFont(shape.context, original.label.font, fontScale)}
        }

        if (shape.segments) {
            shape.fromX = mapX(original.fromX)
            shape.fromY = mapY(original.fromY)
            shape.toX = mapX(original.toX)
            shape.toY = mapY(original.toY)
            for (const key of ['fromBinding', 'toBinding']) {
                const binding = original[key]
                if (binding && before.has(binding.target)) {
                    shape[key] = {
                        ...binding,
                        x: sx < 0 ? 1 - binding.x : binding.x,
                        y: sy < 0 ? 1 - binding.y : binding.y,
                    }
                }
            }

            continue
        }

        shape.angle = (sx < 0) !== (sy < 0) ? -original.angle : original.angle
        shape.x = mapX(original.x + (sx < 0 ? original.w : 0))
        shape.y = mapY(original.y + (sy < 0 ? original.h : 0))
        if (shape.isText) {
            shape.font = scaleFont(shape.context, original.font, fontScale)
        } else {
            shape.w = original.w * Math.abs(sx)
            shape.h = original.h * Math.abs(sy)
        }

        if (shape.image) {
            shape.flipX = original.flipX !== (sx < 0)
            shape.flipY = original.flipY !== (sy < 0)
        }

        if (original.vertices) {
            shape.vertices = sx < 0 || sy < 0
                ? original.vertices.map(([u, v]) => [sx < 0 ? 1 - u : u, sy < 0 ? 1 - v : v])
                : original.vertices
        }
    }

    for (const shape of before.keys()) {
        shape.update()
    }
}

export function resizeHandles({x, y, w, h}) {
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([right, bottom]) => {
        const position = () => ({x: x + right * w, y: y + bottom * h})
        const start = (px, py, before) => {
            const fixedRatio = Array.from(before.keys()).some(shape => shape.groupId || shape.isText || shape.angle)
            return (nx, ny, shift, alt) => {
                const anchorX = x + (alt ? 0.5 : 1 - right) * w
                const anchorY = y + (alt ? 0.5 : 1 - bottom) * h
                const multiplier = alt ? 2 : 1
                let sx = w ? 1 + (nx - px) * (right ? 1 : -1) * multiplier / w : 1
                let sy = h ? 1 + (ny - py) * (bottom ? 1 : -1) * multiplier / h : 1
                const proportional = fixedRatio || shift
                if (proportional) {
                    const scale = Math.max(Math.abs(sx), Math.abs(sy))
                    sx = sx < 0 ? -scale : scale
                    sy = sy < 0 ? -scale : scale
                }

                if (sx && sy) {
                    resize(before, anchorX, anchorY, sx, sy, proportional)
                }
            }
        }

        return new GenDragger(position, start, right === bottom ? 'nwse-resize' : 'nesw-resize')
    })
}
