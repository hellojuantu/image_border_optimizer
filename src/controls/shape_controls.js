import Selection from './selection'
import {showSelection} from '../components/selection_bar'
import GenControls from "../gen_optimizer/gen_controls"
import {layers} from '../scene/layers'
import {config} from "../config/config"
import GenImage from "../gen_optimizer/gen_image"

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
                group: () => this.changeGrouping(true),
                ungroup: () => this.changeGrouping(false),
                remove: () => this.deleteSelection(),
            })
        } else {
            const fields = this.single?.selected() ?? this.scene.page.panelControl.configAttribute()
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

    hitTest(x, y) {
        const handle = this.single?.draggers.find(dragger => dragger.contains(x, y))
        if (handle) {
            return {shape: this.single, target: handle}
        }

        const shape = this.pointInShape(x, y)
        return shape && {shape, target: shape}
    }

    startGesture(x, y, additive) {
        const hit = this.hitTest(x, y)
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

        if (this.scene.tool === 'text') {
            return null
        }

        if (this.scene.tool === 'select') {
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
        const Shape = layers[this.scene.tool].type
        const shape = Shape.new(this.scene, x, y)
        this.addLayer(shape)
        return {shape, move: (x, y) => shape.creating(x, y)}
    }

    finishGesture({shape, finish}) {
        finish?.()
        if (!shape) {
            return
        }

        shape.checkStatus()
        if (shape.isDeleted()) {
            this.selection.clear()
            this.showProperties()
            return
        }

        shape.update()
        shape.idle()
        this.select(shape)
    }

    deleteSelection() {
        for (const shape of this.selection.items) {
            shape.deleted()
        }
        this.selection.clear()
        this.showProperties()
    }

    setupKey() {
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

            this.selection.clear()
            this.showProperties()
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
            if (shape.isIdle()) {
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
