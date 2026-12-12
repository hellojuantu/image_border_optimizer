import GenControls from "../gen_optimizer/gen_controls"
import GenRect from "../gen_optimizer/gen_rect"
import GenArrow from "../gen_optimizer/gen_arrow"
import GenCircle from "../gen_optimizer/gen_circle"
import GenLine from "../gen_optimizer/gen_line"
import {parseBoolean} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenImage from "../gen_optimizer/gen_image"

export default class ShapeControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.setupKey()
        this.shapeTypes = {
            'rect': GenRect,
            'arrow': GenArrow,
            'circle': GenCircle,
            'line': GenLine,
        }
    }

    handleImageEvent(image, x, y) {
        const shape = GenImage.new(this.scene, x, y, image)
        shape.idle()
        this.addLayer(shape)
        this.select(shape)
    }

    select(shape) {
        this.removeDraggers()
        this.scene.getComponent('attribute').buildWith(shape.selected())
    }

    hitTest(x, y) {
        const selected = this.shapes.find(shape => shape.isSelected())
        const handle = selected?.draggers.find(dragger => dragger.contains(x, y))
        if (handle) {
            return {shape: selected, target: handle}
        }

        const shape = this.pointInShape(x, y)
        return shape && {shape, target: shape}
    }

    startGesture(x, y) {
        const hit = this.hitTest(x, y)
        if (hit) {
            this.select(hit.shape)
            return {shape: hit.shape, move: hit.target.startDrag(x, y)}
        }

        this.removeDraggers()
        if (!parseBoolean(config.shapeEnabled.value)) {
            return null
        }

        const Shape = this.shapeTypes[config.shapeSelect.value]
        const shape = Shape.new(this.scene, x, y)
        this.addLayer(shape)
        return {shape, move: (x, y) => shape.creating(x, y)}
    }

    finishGesture(shape) {
        shape.checkStatus()
        if (!shape.isDeleted()) {
            shape.update()
            shape.idle()
            this.select(shape)
        }
    }

    removeDraggers() {
        for (let shape of this.shapes) {
            if (shape.isSelected()) {
                shape.idle()
            }
        }
    }

    setupKey() {
        const removeSelection = status => {
            if (status !== 'down') return
            if (!this.scene.pointInScene && !document.activeElement.closest('.layers')) return
            for (const shape of this.shapes) {
                if (shape.isSelected()) shape.deleted()
            }
        }
        this.optimizer.registerAction('Backspace', removeSelection)
        this.optimizer.registerAction('Delete', removeSelection)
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
        const index = this.shapes.indexOf(shape)
        if (index < 0 || index === target || target < 0 || target >= this.shapes.length) return
        this.shapes.splice(index, 1)
        this.shapes.splice(target, 0, shape)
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
            if (shape.isIdle()) shape.checkStatus()
            if (shape.isDeleted()) {
                this.shapes.splice(i, 1)
                changed = true
            } else {
                shape.update()
            }
        }
        if (changed) this.refreshLayers()
    }

    draw() {
        let selected
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i]
            if (shape.editing) continue
            shape.draw()
            if (shape.isSelected()) selected = shape
        }
        selected?.drawSelection()
        this.scene.getComponent('layers').highlight(selected)
    }
}
