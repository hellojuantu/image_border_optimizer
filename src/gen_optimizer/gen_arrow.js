import {config} from '../config/config'
import {pickBinding, focusPoint, resolveEndpoint, drawTarget, radiusAt} from './connector'
import {drawLabel, labelBackdrop, labelLayout} from './shape_label'
import {routeArrow} from './arrow_route'
import ArrowHandle from './arrow_handle'
import GenLine from './gen_line'

export default class GenArrow extends GenLine {
    route = config.route.value

    static configAttribute() {
        return {'config.route': config.route, ...super.configAttribute()}
    }

    selected() {
        config.route.value = this.route
        return super.selected()
    }

    setupDraggers() {
        for (const focus of [false, true]) {
            for (const end of ['from', 'to']) {
                this.draggers.push(new ArrowHandle(this, end, focus))
            }
        }
    }

    beginConnection(modifiers) {
        const binding = pickBinding(this.panel.shapes, this.fromX, this.fromY, this.route, modifiers)
        this.fromBinding = binding
        this.toBinding = binding
        const orbit = this.route === 'Straight' && binding?.mode === 'orbit'
        const inside = this.route !== 'Straight' && binding?.mode === 'inside' && !modifiers.fixed
        if (orbit || inside) {
            const project = inside || radiusAt(binding.target, binding.x * 2 - 1, binding.y * 2 - 1) > 1 + 1e-9
            this.origin = {x: this.fromX, y: this.fromY, modifiers, binding, project}
        }
    }

    anchorPoint(end, binding = this[end + 'Binding']) {
        return binding ? focusPoint(binding) : super.anchorPoint(end)
    }

    setEndpoint(end, x, y, modifiers) {
        const {route, origin} = this
        const opposite = end === 'from' ? 'to' : 'from'
        const binding = origin ? origin.binding : this[opposite + 'Binding']
        const other = this.anchorPoint(opposite, binding)
        const picked = pickBinding(this.panel.shapes, x, y, route, {...modifiers, other, otherBinding: binding})
        this.candidate = picked ? {binding: picked, x, y, route, constrained: modifiers.constrained} : null
        this[end + 'Binding'] = picked
        if (origin && !origin.project && picked?.target !== binding.target) {
            this.fromBinding = binding
        } else if (origin) {
            this.fromBinding = pickBinding([origin.binding.target], origin.x, origin.y, route, {
                ...origin.modifiers,
                otherBinding: picked,
                other: picked ? focusPoint(picked) : {x, y},
            })
        }

        super.setEndpoint(end, x, y)
        this.update()
    }

    idle() {
        this.origin = null
        this.dragHandle = null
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
        const from = this.anchorPoint('from')
        const to = this.anchorPoint('to')
        const same = fromBinding && fromBinding.target === toBinding?.target
        const loopbackOnRight = Math.abs(to.y - from.y) > Math.abs(to.x - from.x)
        const start = resolveEndpoint(fromBinding, from, to, route, loopbackOnRight, same)
        const end = resolveEndpoint(toBinding, to, from, route, loopbackOnRight, same)
        const orthogonal = route === 'Elbow' || route === 'Loopback'
        this.routeSegments = orthogonal ? routeArrow(route, start, end, loopbackOnRight) : null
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

        const [dx, dy] = shifts.reduce((best, next) => {
            const shorter = Math.hypot(...next) + 0.5 < Math.hypot(...best)
            return shorter ? next : best
        })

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

    applyLineStroke(context, segments) {
        super.applyLineStroke(context)
        context.lineWidth = this.strokeWidth(segments)
        context.lineJoin = 'round'
        context.lineCap = 'round'
    }

    draw(context = this.context) {
        if (this.candidate && !this.dragHandle?.focus && context === this.context) {
            drawTarget(context, this.candidate)
        }

        const segments = this.segments()
        const layout = this.editingLayout ?? (this.label && labelLayout(this, this.label))
        context.save()
        if (layout) {
            const box = labelBackdrop(layout)
            context.beginPath()
            context.save()
            context.resetTransform()
            context.rect(0, 0, context.canvas.width, context.canvas.height)
            context.restore()
            context.rect(box.x, box.y, box.w, box.h)
            context.clip('evenodd')
        }

        this.applyLineStroke(context, segments)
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
