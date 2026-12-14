import {config} from '../config/config'
import {pickBinding, focusPoint, resolveEndpoint, drawTarget} from './connector'
import {applyStroke} from './stroke'
import {drawLabel, labelBackdrop, labelLayout} from './shape_label'
import {routeArrow} from './arrow_route'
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

    beginConnection(modifiers) {
        this.fromBinding = pickBinding(this.panel.shapes, this.fromX, this.fromY, this.route, modifiers)
        this.toBinding = this.fromBinding
        this.candidate = this.fromBinding
    }

    setEndpoint(end, x, y, modifiers) {
        this.candidate = pickBinding(this.panel.shapes, x, y, this.route, modifiers)
        this[end + 'Binding'] = this.candidate
        super.setEndpoint(end, x, y)
        this.update()
    }

    idle() {
        this.candidate = null
        super.idle()
    }

    moveTo(x, y, moving) {
        if (!moving?.has(this.fromBinding?.target)) {
            this.fromBinding = null
        }

        if (!moving?.has(this.toBinding?.target)) {
            this.toBinding = null
        }

        super.moveTo(x, y)
    }

    update() {
        if (this.fromBinding?.target.isDeleted()) {
            this.fromBinding = null
        }

        if (this.toBinding?.target.isDeleted()) {
            this.toBinding = null
        }

        const {fromBinding, toBinding, route} = this
        const from = fromBinding ? focusPoint(fromBinding) : {x: this.fromX, y: this.fromY}
        const to = toBinding ? focusPoint(toBinding) : {x: this.toX, y: this.toY}
        const same = fromBinding && fromBinding.target === toBinding?.target
        const loopbackOnRight = Math.abs(to.y - from.y) > Math.abs(to.x - from.x)
        const start = resolveEndpoint(fromBinding, from, to, route, loopbackOnRight, same)
        const end = resolveEndpoint(toBinding, to, from, route, loopbackOnRight, same)
        this.routeSegments = route === 'Elbow' || route === 'Loopback' ? routeArrow(route, start, end, loopbackOnRight) : null
        super.setEndpoint('from', start.x, start.y)
        super.setEndpoint('to', end.x, end.y)
        super.update()
    }

    shaft() {
        return this.routeSegments ?? super.segments()
    }

    checkStatus() {
        if (this.fromBinding?.target === this.toBinding?.target) {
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
        const layout = this.editingLayout ?? (this.label && labelLayout(this, this.label))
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
