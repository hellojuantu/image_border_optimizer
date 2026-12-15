import {config} from '../config/config'
import {canResizeBox} from '../gen_optimizer/geometry_limits'
import {localPoint, withRotation, worldPoint} from '../gen_optimizer/rotation'

const cursors = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize']

function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max))
}

function edge(distance, size, radius) {
    if (Math.min(distance, size - distance) > radius) {
        return 0
    }

    const midpoint = size / 2
    return distance < midpoint ? -1 : 1
}

function adjust({start, size, low, span, pixels}, side, delta) {
    const min = Math.min(size, span / pixels)
    if (side < 0) {
        const left = clamp(start + delta, low, start + size - min)
        return [left, start + size - left]
    }

    if (side > 0) {
        return [start, clamp(size + delta, min, low + span - start)]
    }

    return [clamp(start + delta, low, low + span - size), size]
}

function croppedBox(shape, {x, y, w, h}) {
    const center = worldPoint(shape, x + w / 2, y + h / 2)
    return {x: center.x - w / 2, y: center.y - h / 2, w, h}
}

export default class ImageCrop {
    constructor(shape) {
        this.shape = shape
        const {x, y, w, h, flipX, flipY, crop = {x: 0, y: 0, w: 1, h: 1}} = shape
        this.frame = {x, y, w, h}
        this.full = {
            x: x - (flipX ? 1 - crop.x - crop.w : crop.x) * w / crop.w,
            y: y - (flipY ? 1 - crop.y - crop.h : crop.y) * h / crop.h,
            w: w / crop.w,
            h: h / crop.h,
        }
    }

    hitTest(px, py) {
        const point = localPoint(this.shape, px, py)
        const {x, y, w, h} = this.frame
        const r = 700 / config.zoom.value
        if (point.x < x - r || point.x > x + w + r || point.y < y - r || point.y > y + h + r) {
            return null
        }

        const u = edge(point.x - x, w, r)
        const v = edge(point.y - y, h, r)
        if (!u && !v) {
            return {u, v, cursor: 'move'}
        }

        const angle = Math.atan2(v, u) + this.shape.angle
        const cursor = cursors[Math.round(angle * 4 / Math.PI) & 3]
        return {u, v, cursor}
    }

    startDrag(px, py, {u, v}) {
        const origin = localPoint(this.shape, px, py)
        const {frame, full, shape} = this
        const horizontal = {start: frame.x, size: frame.w, low: full.x, span: full.w, pixels: shape.image.width}
        const vertical = {start: frame.y, size: frame.h, low: full.y, span: full.h, pixels: shape.image.height}
        const moveX = u || !v
        const moveY = v || !u
        return {
            move: (nx, ny) => {
                const point = localPoint(shape, nx, ny)
                const dx = moveX ? point.x - origin.x : 0
                const dy = moveY ? point.y - origin.y : 0
                const [x, w] = adjust(horizontal, u, dx)
                const [y, h] = adjust(vertical, v, dy)
                const next = {x, y, w, h}
                const box = croppedBox(shape, next)
                if (canResizeBox(box.x, box.y, w, h)) {
                    this.frame = next
                }
            },
            finish: type => {
                if (type !== 'pointerup') {
                    this.frame = frame
                }
            },
        }
    }

    commit() {
        const {shape, frame, full} = this
        const {x, y, w, h} = frame
        if (x === shape.x && y === shape.y && w === shape.w && h === shape.h) {
            return
        }

        Object.assign(shape, croppedBox(shape, frame))
        const width = Math.min(1, w / full.w)
        const height = Math.min(1, h / full.h)
        if (width === 1 && height === 1) {
            delete shape.crop
            return
        }

        const left = (x - full.x) / full.w
        const top = (y - full.y) / full.h
        shape.crop = {
            x: clamp(shape.flipX ? 1 - left - width : left, 0, 1 - width),
            y: clamp(shape.flipY ? 1 - top - height : top, 0, 1 - height),
            w: width,
            h: height,
        }
    }

    draw(context) {
        const {shape, full, frame} = this
        const {x, y, w, h} = frame
        const unit = 100 / config.zoom.value
        withRotation(context, shape, () => {
            context.save()
            shape.draw(context, {...shape, ...full, crop: undefined, rounded: false, opacity: 100, border: 0})
            context.beginPath()
            context.rect(full.x, full.y, full.w, full.h)
            context.rect(x, y, w, h)
            context.fillStyle = '#10182899'
            context.fill('evenodd')
            context.strokeStyle = 'white'
            context.lineWidth = unit
            context.strokeRect(x, y, w, h)
            context.beginPath()
            for (const t of [1 / 3, 2 / 3]) {
                context.moveTo(x + t * w, y)
                context.lineTo(x + t * w, y + h)
                context.moveTo(x, y + t * h)
                context.lineTo(x + w, y + t * h)
            }

            context.strokeStyle = '#ffffff99'
            context.stroke()
            context.beginPath()
            const length = Math.min(12 * unit, w / 5, h / 5)
            for (const i of [0, 1]) {
                const x1 = x + i * w, y1 = y + i * h
                context.moveTo(x1, y + h / 2 - length)
                context.lineTo(x1, y + h / 2 + length)
                context.moveTo(x + w / 2 - length, y1)
                context.lineTo(x + w / 2 + length, y1)
                for (const j of [0, 1]) {
                    const y2 = y + j * h
                    context.moveTo(x1 + (i ? -length : length), y2)
                    context.lineTo(x1, y2)
                    context.lineTo(x1, y2 + (j ? -length : length))
                }
            }

            context.lineWidth = 5 * unit
            context.strokeStyle = '#101828'
            context.stroke()
            context.lineWidth = 3 * unit
            context.strokeStyle = 'white'
            context.stroke()
            context.restore()
        })
    }
}
