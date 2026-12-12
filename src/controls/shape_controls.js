import {cloneLayer} from '../scene/draft'
import Selection from './selection'
import {showSelection} from '../components/selection_bar'
import GenControls from "../gen_optimizer/gen_controls"
import {layers} from '../scene/layers'
import {config} from "../config/config"
import GenImage from "../gen_optimizer/gen_image"

function constrainedEnd(shape, x, y, nx, ny) {
    const dx = nx - x
    const dy = ny - y
    if (shape.segments) {
        const increment = Math.PI / 12
        const steps = Math.round(Math.atan2(dy, dx) / increment)
        if (steps % 12 === 0) {
            return [nx, y]
        }

        if (steps % 6 === 0) {
            return [x, ny]
        }

        const cos = Math.cos(steps * increment)
        const sin = Math.sin(steps * increment)
        const projection = dx * cos + dy * sin
        return [x + projection * cos, y + projection * sin]
    }

    const size = Math.max(Math.abs(dx), Math.abs(dy))
    return [x + (dx < 0 ? -size : size), y + (dy < 0 ? -size : size)]
}

export default class ShapeControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.selection = new Selection(() => this.shapes)
        this.setupKey()
    }

    handleImageEvent(image, x, y) {
        const shape = GenImage.new(this.scene, x, y, image)
        shape.idle()
        this.addLayer(shape)
        this.select(shape)
    }

    get single() {
        return this.selection.items.size === 1 ? this.selection.items.values().next().value : null
    }

    select(shape, additive = false) {
        this.selection.select(shape, additive)
        this.showProperties()
    }

    showProperties() {
        this.scene.getComponent('layers').highlight(this.selection.items)
        if (this.selection.items.size > 1) {
            showSelection(this.selection, {
                arrange: (axis, action) => {
                    this.selection.arrange(axis, action)
                    this.optimizer.requestDraw()
                },
                group: () => this.changeGrouping(true),
                ungroup: () => this.changeGrouping(false),
                remove: () => this.deleteSelection(),
            })
        } else {
            const fields = this.single?.selected() ?? this.scene.page.toolFields()
            this.scene.getComponent('attribute').buildWith(fields)
        }

        this.optimizer.requestDraw()
    }

    changeGrouping(group) {
        if (group) {
            this.selection.group()
        } else {
            this.selection.ungroup()
        }

        this.refreshLayers()
        this.showProperties()
    }

    selectionTarget(x, y) {
        const shape = this.pointInShape(x, y)
        if (shape || this.selection.items.size < 2) {
            return shape
        }

        const {x: left, y: top, w, h} = this.selection.bounds()
        return x >= left && x <= left + w && y >= top && y <= top + h
            ? this.selection.items.values().next().value
            : null
    }

    hitTest(x, y, additive = false) {
        const handle = this.single?.draggers.find(dragger => dragger.contains(x, y))
        if (handle) {
            return {shape: this.single, target: handle}
        }

        if (this.scene.tool !== 'select') {
            return null
        }

        const shape = additive ? this.pointInShape(x, y) : this.selectionTarget(x, y)
        return shape && {shape, target: shape}
    }

    eraseGesture(x, y) {
        const erase = (px, py) => {
            const target = this.pointInShape(px, py)
            if (!target) {
                return
            }

            this.selection.select(target)
            for (const item of this.selection.items) {
                item.deleted()
            }
            this.selection.clear()
        }
        erase(x, y)
        return {
            move: (nx, ny) => {
                const steps = Math.ceil(Math.hypot(nx - x, ny - y) * config.zoom.value / 300)
                for (let i = 1; i <= steps; i++) {
                    erase(x + (nx - x) * i / steps, y + (ny - y) * i / steps)
                }
                x = nx
                y = ny
            },
        }
    }

    startGesture(x, y, additive) {
        const {tool} = this.scene
        if (tool === 'eraser') {
            return this.eraseGesture(x, y)
        }

        const hit = this.hitTest(x, y, additive)
        if (hit) {
            if (additive) {
                this.select(hit.shape, true)
                return {}
            }

            if (!this.selection.items.has(hit.shape)) {
                this.select(hit.shape)
            }

            if (!this.single) {
                return {move: this.selection.startMove(x, y)}
            }

            return {shape: hit.shape, move: hit.target.startDrag(x, y)}
        }

        if (tool === 'text') {
            return null
        }

        if (tool === 'select') {
            if (!additive) {
                this.selection.clear()
            }

            return {
                move: (nx, ny) => {
                    this.marquee = {x, y, w: nx - x, h: ny - y}
                },
                finish: () => {
                    if (this.marquee) {
                        this.selection.marquee(x, y, x + this.marquee.w, y + this.marquee.h, additive)
                        this.marquee = null
                    }

                    this.showProperties()
                },
            }
        }

        this.selection.clear()
        const Shape = layers[tool].type
        const shape = Shape.new(this.scene, x, y)
        this.addLayer(shape)
        return {
            shape,
            move: (nx, ny, shift = additive) => {
                if (shift && tool !== 'pen') {
                    shape.creating(...constrainedEnd(shape, x, y, nx, ny))
                } else {
                    shape.creating(nx, ny)
                }
            },
        }
    }

    finishGesture({shape, finish}, eventType = 'pointerup') {
        finish?.()
        if (!shape) {
            return
        }

        const creating = shape.isCreating()
        if (creating && eventType !== 'pointerup') {
            shape.deleted()
            return
        }

        shape.checkStatus()
        if (shape.isDeleted()) {
            if (!creating) {
                this.selection.clear()
                this.showProperties()
            }

            return
        }

        shape.update()
        shape.idle()
        if (creating) {
            if (this.scene.tool === 'pen' || this.scene.page.toolLocked) {
                return
            }

            this.scene.page.setTool('select')
        }

        this.select(shape)
    }

    deleteSelection() {
        for (const shape of this.selection.items) {
            shape.deleted()
        }
        this.selection.clear()
        this.showProperties()
    }

    duplicateSelection() {
        const groups = new Map()
        const copies = []
        for (const shape of this.shapes) {
            if (!this.selection.items.has(shape)) {
                continue
            }

            const copy = cloneLayer(this.scene, shape)
            if (shape.groupId) {
                if (!groups.has(shape.groupId)) {
                    groups.set(shape.groupId, crypto.randomUUID())
                }

                copy.groupId = groups.get(shape.groupId)
            }

            copy.moveTo(shape.x + 16, shape.y + 16)
            copies.push(copy)
        }
        this.shapes.unshift(...copies)
        this.selection.items = new Set(copies)
        this.refreshLayers()
        this.showProperties()
    }

    setupKey() {
        const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}
        document.addEventListener('keydown', event => {
            if (event.altKey || event.defaultPrevented || this.optimizer.drawing || this.scene.page.exporting
                || event.target.closest('input, textarea, select, dialog, [contenteditable]')) {
                return
            }

            const key = event.key.toLowerCase()
            if (event.metaKey || event.ctrlKey) {
                if (key === 'a' && this.shapes.length) {
                    event.preventDefault()
                    this.scene.page.setTool('select')
                    this.selection.items = new Set(this.shapes)
                    this.showProperties()
                } else if (key === 'd' && this.selection.items.size) {
                    event.preventDefault()
                    this.duplicateSelection()
                }
            } else if (directions[event.key] && this.selection.items.size) {
                event.preventDefault()
                const [dx, dy] = directions[event.key]
                const step = event.shiftKey ? 10 : 1
                this.selection.startMove(0, 0)(dx * step, dy * step)
                this.showProperties()
            }
        })
        const remove = status => {
            if (status === 'down' && this.selection.items.size) {
                this.deleteSelection()
            }
        }
        this.optimizer.registerAction('Backspace', remove)
        this.optimizer.registerAction('Delete', remove)
        this.optimizer.registerAction('Escape', status => {
            if (status !== 'down') {
                return
            }

            if (!this.optimizer.drawing) {
                this.scene.page.exitTool()
            }
        })
        this.optimizer.registerAction('g', (status, event) => {
            if (status !== 'down' || !(event.ctrlKey || event.metaKey) || !this.selection.items.size) {
                return
            }

            event.preventDefault()
            this.changeGrouping(!event.shiftKey)
        })
    }

    pointInShape(x, y) {
        for (let shape of this.shapes) {
            if (!shape.isDeleted() && !shape.editing && shape.pointInShapeFrame(x, y)) {
                return shape
            }
        }
        return null
    }

    addLayer(shape) {
        this.shapes.unshift(shape)
        this.refreshLayers()
    }

    canMoveSelection(step) {
        const {items} = this.selection
        return this.shapes.some((shape, index, shapes) =>
            items.has(shape) && shapes[index + step] && !items.has(shapes[index + step]))
    }

    moveSelection(step) {
        const {items} = this.selection
        const order = this.shapes.filter(shape => items.has(shape))
        if (step > 0) {
            order.reverse()
        }

        for (const shape of order) {
            const index = this.shapes.indexOf(shape) + step
            if (!items.has(this.shapes[index])) {
                this.selection.moveLayer(shape, index)
            }
        }
        this.refreshLayers()
    }

    moveLayer(shape, target) {
        this.selection.moveLayer(shape, target)
        this.refreshLayers()
    }

    get shapes() {
        return this.panel.shapes
    }

    refreshLayers() {
        this.scene.getComponent('layers').render(this.shapes)
        this.optimizer.requestDraw()
    }

    update() {
        let changed = false
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i]
            if (shape.isIdle() && !this.optimizer.drawing) {
                shape.checkStatus()
            }

            if (shape.isDeleted()) {
                this.selection.items.delete(shape)
                this.shapes.splice(i, 1)
                changed = true
            } else {
                shape.update()
            }
        }

        if (changed) {
            this.refreshLayers()
        }
    }

    draw() {
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i]
            if (!shape.editing) {
                shape.draw()
            }
        }

        if (this.single) {
            this.single.drawSelection()
        } else if (this.selection.items.size) {
            this.drawBounds(this.selection.bounds())
        }

        if (this.marquee) {
            this.drawBounds(this.marquee, true)
        }
    }

    drawBounds({x, y, w, h}, shade = false) {
        const {context} = this
        context.save()
        context.strokeStyle = '#245dd1'
        context.lineWidth = 1 / (config.zoom.value / 100)
        if (shade) {
            context.fillStyle = '#245dd11a'
            context.fillRect(x, y, w, h)
            context.setLineDash([4, 3])
        }

        context.strokeRect(x, y, w, h)
        context.restore()
    }
}
