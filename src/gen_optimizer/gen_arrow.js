import {config} from '../config/config'
import {anchor, findTarget, drawTarget} from './connector'
import {applyStroke} from './stroke'
import {drawLabel, labelBackdrop, labelLayout} from './shape_label'
import {localPoint, worldPoint} from './rotation'
import GenLine from "./gen_line"

export default class GenArrow extends GenLine {
    route = config.route.value

    static configAttribute() {
        return {'config.route': config.route, ...super.configAttribute()}
    }

    selected() {
        config.route.value = this.route
        return super.selected()
    }

    beginConnection(skipBinding) {
        this.candidate = findTarget(this.panel.shapes, this.fromX, this.fromY, skipBinding)
        this.origin = {x: this.fromX, y: this.fromY, target: this.candidate}
    }

    setEndpoint(end, x, y, skipBinding) {
        if (this.origin) {
            this.fromTarget = this.origin.target
            super.setEndpoint('from', this.origin.x, this.origin.y)
        }

        this.candidate = findTarget(this.panel.shapes, x, y, skipBinding)
        this[end + 'Target'] = this.candidate
        super.setEndpoint(end, x, y)
        const box = this.fromTarget
        if (box && box === this.toTarget) {
            const from = localPoint(box, this.fromX, this.fromY)
            const to = localPoint(box, this.toX, this.toY)
            this.inside = {
                x1: (from.x - box.x) / box.w, y1: (from.y - box.y) / box.h,
                x2: (to.x - box.x) / box.w, y2: (to.y - box.y) / box.h,
            }
        } else {
            this.inside = null
        }

        this.update()
    }

    idle() {
        this.origin = null
        this.candidate = null
        super.idle()
    }

    moveTo(x, y, moving) {
        if (!moving?.has(this.fromTarget)) {
            this.fromTarget = null
        }

        if (!moving?.has(this.toTarget)) {
            this.toTarget = null
        }

        super.moveTo(x, y)
    }

    update() {
        if (this.fromTarget?.isDeleted()) {
            this.fromTarget = null
        }

        if (this.toTarget?.isDeleted()) {
            this.toTarget = null
        }

        const {fromTarget: from, toTarget: to} = this
        if (this.inside && from && from === to) {
            const {x1, y1, x2, y2} = this.inside
            const start = worldPoint(from, from.x + from.w * x1, from.y + from.h * y1)
            const end = worldPoint(from, from.x + from.w * x2, from.y + from.h * y2)
            super.setEndpoint('from', start.x, start.y)
            super.setEndpoint('to', end.x, end.y)
            super.update()
            return
        }

        this.inside = null
        if (from && from.w && from.h) {
            const towardX = to ? to.x + to.w / 2 : this.toX
            const towardY = to ? to.y + to.h / 2 : this.toY
            const start = this.anchorToward(from, towardX, towardY)
            super.setEndpoint('from', start.x, start.y)
        }

        if (to && to.w && to.h) {
            const towardX = from ? from.x + from.w / 2 : this.fromX
            const towardY = from ? from.y + from.h / 2 : this.fromY
            const end = this.anchorToward(to, towardX, towardY)
            super.setEndpoint('to', end.x, end.y)
        }

        super.update()
    }

    get loopbackOnRight() {
        const {fromTarget: from, toTarget: to} = this
        const x1 = from ? from.x + from.w / 2 : this.fromX
        const y1 = from ? from.y + from.h / 2 : this.fromY
        const x2 = to ? to.x + to.w / 2 : this.toX
        const y2 = to ? to.y + to.h / 2 : this.toY
        return Math.abs(y2 - y1) > Math.abs(x2 - x1)
    }

    anchorToward(node, x, y) {
        const cx = node.x + node.w / 2
        const cy = node.y + node.h / 2
        if (this.route === 'Loopback') {
            return this.loopbackOnRight ? anchor(node, cx + 1, cy) : anchor(node, cx, cy + 1)
        }

        if (this.route !== 'Elbow') {
            return anchor(node, x, y)
        }

        return Math.abs(x - cx) >= Math.abs(y - cy) ? anchor(node, x, cy) : anchor(node, cx, y)
    }

    shaft() {
        const {fromX, fromY, toX, toY} = this
        if (this.route === 'Loopback' && !this.inside) {
            if (this.loopbackOnRight) {
                const x = Math.max(fromX, toX) + 90
                return [[fromX, fromY, x, fromY], [x, fromY, x, toY], [x, toY, toX, toY]]
            }

            const y = Math.max(fromY, toY) + 90
            return [[fromX, fromY, fromX, y], [fromX, y, toX, y], [toX, y, toX, toY]]
        }

        if (this.route === 'Elbow' && !this.inside && fromX !== toX && fromY !== toY) {
            const dx = toX - fromX
            const dy = toY - fromY
            const x = fromX + dx / 2
            const y = fromY + dy / 2
            if (Math.abs(dx) >= Math.abs(dy)) {
                return [[fromX, fromY, x, fromY], [x, fromY, x, toY], [x, toY, toX, toY]]
            }

            return [[fromX, fromY, fromX, y], [fromX, y, toX, y], [toX, y, toX, toY]]
        }

        return super.segments()
    }

    checkStatus() {
        if (this.fromTarget === this.toTarget) {
            super.checkStatus()
        }
    }

    labelBox() {
        const shaft = this.shaft()
        const [fromX, fromY, toX, toY] = shaft[Math.floor(shaft.length / 2)]
        const length = Math.hypot(toX - fromX, toY - fromY)
        const w = Math.max(30, Math.min(260, length * 0.6))
        const h = 100
        return {x: (fromX + toX - w) / 2, y: (fromY + toY - h) / 2, w, h}
    }

    positionLabel(layout) {
        const segments = this.segments()
        const [leftX, leftY, tipX, tipY] = segments.at(-2)
        const [, , rightX, rightY] = segments.at(-1)
        const box = labelBackdrop(layout)
        const gap = 4 + this.border / 2
        if (box.x + box.w + gap < Math.min(leftX, tipX, rightX) || box.x - gap > Math.max(leftX, tipX, rightX)
            || box.y + box.h + gap < Math.min(leftY, tipY, rightY) || box.y - gap > Math.max(leftY, tipY, rightY)) {
            return layout
        }

        const xs = segments.flatMap(([x1, , x2]) => [x1, x2])
        const ys = segments.flatMap(([, y1, , y2]) => [y1, y2])
        const shifts = [
            [0, Math.min(...ys) - gap - box.y - box.h],
            [Math.max(...xs) + gap - box.x, 0],
            [0, Math.max(...ys) + gap - box.y],
            [Math.min(...xs) - gap - box.x - box.w, 0],
        ]

        const [dx, dy] = shifts.reduce((best, next) => Math.hypot(...next) + 0.5 < Math.hypot(...best) ? next : best)
        return {...layout, x: layout.x + dx, y: layout.y + dy}
    }

    labelBounds() {
        return this.label && labelBackdrop(labelLayout(this, this.label))
    }

    pointInShapeFrame(x, y) {
        const box = this.labelBounds()
        return (box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h)
            || super.pointInShapeFrame(x, y)
    }

    strokeWidth(segments) {
        const [x1, y1, x2, y2] = segments.at(-3)
        return Math.min(this.border, Math.max(1, Math.hypot(x2 - x1, y2 - y1) / 6))
    }

    draw(context = this.context) {
        if (this.candidate && context === this.context) {
            drawTarget(context, this.candidate)
        }

        const segments = this.segments()
        const layout = this.editingLayout ?? (this.label && labelLayout(this, this.label, context))
        context.save()
        if (layout) {
            // Clip only this arrow, leaving paper, the grid and lower layers visible.
            const box = labelBackdrop(layout)
            context.beginPath()
            context.save()
            context.resetTransform()
            context.rect(0, 0, context.canvas.width, context.canvas.height)
            context.restore()
            context.rect(box.x, box.y, box.w, box.h)
            context.clip('evenodd')
        }

        applyStroke(context, this)
        context.lineWidth = this.strokeWidth(segments)
        context.lineJoin = 'round'
        context.lineCap = 'round'
        if (this.pattern === 'Solid') {
            context.stroke(this.path(segments))
        } else {
            context.stroke(this.path(segments.slice(0, -2)))
            context.setLineDash([])
            context.stroke(this.path(segments.slice(-2)))
        }

        context.restore()
        drawLabel(this, context, layout)
    }

    segments() {
        const shaft = this.shaft()
        const [fromX, fromY, toX, toY] = shaft.at(-1)
        const angle = Math.atan2(fromY - toY, fromX - toX)
        const distance = Math.hypot(toX - fromX, toY - fromY)
        const length = Math.min(distance * 0.55, Math.max(32, this.border * 4))
        const spread = (24 + Math.max(0, 1 - length / 32) * 10) * Math.PI / 180
        return [
            ...shaft,
            [toX + length * Math.cos(angle + spread), toY + length * Math.sin(angle + spread), toX, toY],
            [toX, toY, toX + length * Math.cos(angle - spread), toY + length * Math.sin(angle - spread)],
        ]
    }
}
