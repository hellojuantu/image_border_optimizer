import {rotatePoint} from './rotation'
import {canResizeBox} from './geometry_limits'
import GenShape from './gen_shape'
import GenDragger from './gen_dragger'
import {config} from '../config/config'

const cursors = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize']

function snapToZero(value, tolerance) {
    const flat = Math.abs(value) <= tolerance
    return flat ? 0 : value
}

export default class GenBox extends GenShape {
    constructor(scene, x, y) {
        super(scene)
        this.x = this.startX = x
        this.y = this.startY = y
        this.w = 0
        this.h = 0
        this.border = config.shapeBorder.value
        this.color = config.shapeColor.value
    }

    selected() {
        config.shapeBorder.value = this.border
        config.shapeColor.value = this.color
        if (this.fill !== undefined) {
            config.shapeFill.value = this.fill
        }

        return this.constructor.configAttribute()
    }

    get hasPreview() {
        return this.w > 0 && this.h > 0
    }

    creating(x, y) {
        const {startX: left, startY: top} = this
        if (x === left || y === top) {
            return false
        }

        this.x = Math.min(left, x)
        this.y = Math.min(top, y)
        this.w = Math.abs(x - left)
        this.h = Math.abs(y - top)
        return true
    }

    resizeTo(width, height) {
        this.w = Math.abs(width)
        this.h = Math.abs(height)
    }

    setupDraggers() {
        for (const [right, bottom] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const position = () => ({x: this.x + right * this.w, y: this.y + bottom * this.h})
            const startDrag = (px, py, before) => {
                const original = before.get(this)
                const {x, y, w, h, angle} = original
                const cx = x + w / 2, cy = y + h / 2
                return (nx, ny, shift, alt) => {
                    const delta = rotatePoint(nx - px, ny - py, 0, 0, -angle)
                    const dx = right ? 1 : -1
                    const dy = bottom ? 1 : -1
                    const scale = alt ? 2 : 1
                    const magnitude = Math.max(w, h, Math.abs(px), Math.abs(py), Math.abs(nx), Math.abs(ny))
                    const tolerance = 4 * Number.EPSILON * magnitude
                    let width = snapToZero(w + delta.x * dx * scale, tolerance)
                    let height = snapToZero(h + delta.y * dy * scale, tolerance)
                    if (shift) {
                        const ratio = Math.max(Math.abs(width / w), Math.abs(height / h))
                        width = (width < 0 ? -w : w) * ratio
                        height = (height < 0 ? -h : h) * ratio
                    }

                    let center = {x: cx, y: cy}
                    if (!alt) {
                        const nextX = cx + (width - w) * dx / 2
                        const nextY = cy + (height - h) * dy / 2
                        center = rotatePoint(nextX, nextY, cx, cy, angle)
                    }

                    const left = center.x - Math.abs(width) / 2
                    const top = center.y - Math.abs(height) / 2
                    if (!canResizeBox(left, top, width, height)) {
                        return false
                    }

                    this.resizeTo(width, height, original)
                    this.x = left
                    this.y = top
                }
            }

            const offset = right === bottom ? 1 : 3
            const cursor = () => cursors[(Math.round(this.angle * 4 / Math.PI) + offset) & 3]
            this.draggers.push(new GenDragger(position, startDrag, cursor))
        }
    }

    checkStatus() {
        if (this.w <= 0 || this.h <= 0) {
            this.deleted()
        }
    }

    outside({left, right, top, bottom}) {
        // Text ink can extend beyond its layout box.
        if (this.label) {
            return false
        }

        const {x, y, w, h, border, angle} = this
        const dx = (border + (angle ? h : 0)) / 2
        const dy = (border + (angle ? w : 0)) / 2
        return x + w + dx < left || x - dx > right || y + h + dy < top || y - dy > bottom
    }

    drawBox(context = this.context) {
        const {x, y, w, h, border, color} = this
        context.save()
        if (this.fill || w <= 2 * border || h <= 2 * border) {
            context.fillStyle = color
            context.fillRect(x, y, w, h)
        } else if (border > 0) {
            context.strokeStyle = color
            context.lineWidth = border
            context.strokeRect(x + border / 2, y + border / 2, w - border, h - border)
        }

        context.restore()
    }
}
