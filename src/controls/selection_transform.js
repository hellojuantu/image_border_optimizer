import GenDragger from '../gen_optimizer/gen_dragger'
import {fontMetrics} from '../gen_optimizer/gen_text'
import {canResizeBox, withinBoardLimits} from '../gen_optimizer/geometry_limits'

function geometry(shape) {
    const {x, y, w, h, fromX, fromY, toX, toY, fromBinding, toBinding} = shape
    let data
    if (shape.segments) {
        data = {fromX, fromY, toX, toY, fromBinding, toBinding}
    } else {
        data = {x, y, w, h, angle: shape.angle}
    }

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

function resize(before, {anchorX, anchorY, sx, sy, proportional, capRadii}) {
    const mapX = x => x + (x - anchorX) * (sx - 1)
    const mapY = y => y + (y - anchorY) * (sy - 1)
    const fontScale = proportional ? Math.abs(sx) : 1
    const flipX = sx < 0
    const flipY = sy < 0
    const reflected = flipX !== flipY
    const left = box => mapX(box.x + (flipX ? box.w : 0))
    const top = box => mapY(box.y + (flipY ? box.h : 0))
    for (const [shape, original] of before) {
        if (shape.segments) {
            if (!withinBoardLimits(mapX(original.fromX), mapY(original.fromY))
                || !withinBoardLimits(mapX(original.toX), mapY(original.toY))) {
                return false
            }
        } else if (shape.isText) {
            if (!withinBoardLimits(left(original), top(original))) {
                return false
            }
        } else if (!canResizeBox(left(original), top(original), original.w * sx, original.h * sy)) {
            return false
        }
    }

    for (const [shape, original] of before) {
        if (original.label) {
            shape.label = {...original.label, font: scaleFont(shape.context, original.label.font, fontScale)}
        }

        if (shape.segments) {
            for (const end of ['from', 'to']) {
                const x = end + 'X'
                const y = end + 'Y'
                shape[x] = mapX(original[x])
                shape[y] = mapY(original[y])
                const key = end + 'Binding'
                const binding = original[key]
                if (binding && before.has(binding.target)) {
                    shape[key] = {
                        ...binding,
                        x: flipX ? 1 - binding.x : binding.x,
                        y: flipY ? 1 - binding.y : binding.y,
                    }
                } else if (binding) {
                    const tolerance = (capRadii?.get(shape) ?? 0) + 1e-9
                    const fixed = (sx === 1 || Math.abs(original[x] - anchorX) <= tolerance)
                        && (sy === 1 || Math.abs(original[y] - anchorY) <= tolerance)

                    shape[key] = fixed ? binding : null
                }
            }

            continue
        }

        shape.angle = reflected ? -original.angle : original.angle
        shape.x = left(original)
        shape.y = top(original)
        if (shape.isText) {
            shape.font = scaleFont(shape.context, original.font, fontScale)
        } else {
            shape.resizeTo(original.w * sx, original.h * sy, original)
        }
    }

    for (const shape of before.keys()) {
        shape.update()
    }
}

function resizeScale(size, start, end, multiplier) {
    if (!size || start === end) {
        return 1
    }

    const delta = (end - start) * multiplier
    const tolerance = 4 * Number.EPSILON * Math.max(size, Math.abs(start), Math.abs(end))
    const collapsed = Math.abs(size + delta) <= tolerance
    return collapsed ? 0 : 1 + delta / size
}

export function resizeHandles({x, y, w, h}) {
    return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([right, bottom]) => {
        const position = () => ({x: x + right * w, y: y + bottom * h})
        const start = (px, py, before) => {
            const fixedRatio = Array.from(before.keys()).some(shape => shape.groupId || shape.isText || shape.angle)
            const capRadii = new Map()
            for (const shape of before.keys()) {
                if (shape.fromBinding || shape.toBinding) {
                    capRadii.set(shape, shape.strokeWidth(shape.segments()) / 2)
                }
            }

            return (nx, ny, shift, alt) => {
                const anchorX = x + (alt ? 0.5 : 1 - right) * w
                const anchorY = y + (alt ? 0.5 : 1 - bottom) * h
                const multiplier = alt ? 2 : 1
                let sx = resizeScale(w, px, nx, right ? multiplier : -multiplier)
                let sy = resizeScale(h, py, ny, bottom ? multiplier : -multiplier)
                const proportional = fixedRatio || shift
                if (proportional) {
                    const scale = Math.max(Math.abs(sx), Math.abs(sy))
                    sx = sx < 0 ? -scale : scale
                    sy = sy < 0 ? -scale : scale
                }

                if (!sx || !sy) {
                    return false
                }

                return resize(before, {anchorX, anchorY, sx, sy, proportional, capRadii: alt ? null : capRadii})
            }
        }

        return new GenDragger(position, start, right === bottom ? 'nwse-resize' : 'nesw-resize')
    })
}
