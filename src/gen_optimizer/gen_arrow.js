import {anchor, findTarget, drawTarget} from './connector'
import {applyStroke} from './stroke'
import {drawLabel, labelBackdrop, labelLayout} from './shape_label'
import GenLine from "./gen_line"

export default class GenArrow extends GenLine {
    beginConnection() {
        this.candidate = findTarget(this.panel.shapes, this.fromX, this.fromY)
        this.origin = {x: this.fromX, y: this.fromY, target: this.candidate}
    }

    setEndpoint(end, x, y) {
        if (this.origin) {
            this.fromTarget = this.origin.target
            super.setEndpoint('from', this.origin.x, this.origin.y)
        }

        this.candidate = findTarget(this.panel.shapes, x, y)
        this[end + 'Target'] = this.candidate
        super.setEndpoint(end, x, y)
        const box = this.fromTarget
        if (box && box === this.toTarget) {
            this.inside = {
                x1: (this.fromX - box.x) / box.w, y1: (this.fromY - box.y) / box.h,
                x2: (this.toX - box.x) / box.w, y2: (this.toY - box.y) / box.h,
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
            super.setEndpoint('from', from.x + from.w * x1, from.y + from.h * y1)
            super.setEndpoint('to', from.x + from.w * x2, from.y + from.h * y2)
            super.update()
            return
        }

        this.inside = null
        if (from && from.w && from.h) {
            const towardX = to ? to.x + to.w / 2 : this.toX
            const towardY = to ? to.y + to.h / 2 : this.toY
            const start = anchor(from, towardX, towardY)
            super.setEndpoint('from', start.x, start.y)
        }

        if (to && to.w && to.h) {
            const towardX = from ? from.x + from.w / 2 : this.fromX
            const towardY = from ? from.y + from.h / 2 : this.fromY
            const end = anchor(to, towardX, towardY)
            super.setEndpoint('to', end.x, end.y)
        }

        super.update()
    }

    checkStatus() {
        if (this.fromTarget === this.toTarget) {
            super.checkStatus()
        }
    }

    labelBox() {
        const {fromX, fromY, toX, toY} = this
        const length = Math.hypot(toX - fromX, toY - fromY)
        const w = Math.max(30, Math.min(260, length * 0.6))
        const h = 100
        return {x: (fromX + toX - w) / 2, y: (fromY + toY - h) / 2, w, h}
    }

    labelBounds() {
        return this.label && labelBackdrop(labelLayout(this, this.label))
    }

    pointInShapeFrame(x, y) {
        const box = this.labelBounds()
        return (box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h)
            || super.pointInShapeFrame(x, y)
    }

    draw(context = this.context) {
        if (this.candidate && context === this.context) {
            drawTarget(context, this.candidate)
        }

        const segments = this.segments()
        context.save()
        applyStroke(context, this)
        context.lineJoin = 'round'
        context.lineCap = 'round'
        if (this.pattern === 'Solid') {
            context.stroke(this.path(segments))
        } else {
            context.stroke(this.path(segments.slice(0, 1)))
            context.setLineDash([])
            context.stroke(this.path(segments.slice(1)))
        }

        context.restore()
        drawLabel(this, context, true)
    }

    segments() {
        const {fromX, fromY, toX, toY} = this
        const angle = Math.atan2(fromY - toY, fromX - toX)
        const distance = Math.hypot(toX - fromX, toY - fromY)
        const length = Math.min(distance * 0.4, Math.max(25, this.border * 4))
        const spread = (20 + Math.max(0, 1 - length / 25) * 12) * Math.PI / 180
        return [
            ...super.segments(),
            [toX + length * Math.cos(angle + spread), toY + length * Math.sin(angle + spread), toX, toY],
            [toX, toY, toX + length * Math.cos(angle - spread), toY + length * Math.sin(angle - spread)],
        ]
    }
}
