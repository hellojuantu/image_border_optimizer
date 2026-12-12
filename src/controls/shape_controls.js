import GenControls from "../gen_optimizer/gen_controls";
import GenRect from "../gen_optimizer/gen_rect";
import GenArrow from "../gen_optimizer/gen_arrow";
import GenCircle from "../gen_optimizer/gen_circle";
import GenLine from "../gen_optimizer/gen_line";
import {log, parseBoolean} from "../gen_optimizer/gen_utils";
import {config} from "../config/config";
import GenImage from "../gen_optimizer/gen_image";

export default class ShapeControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.setup()
        this.shapes = []
        this.shapeTypes = {
            'rect': GenRect,
            'arrow': GenArrow,
            'circle': GenCircle,
            'line': GenLine,
        }
    }

    allDraggers() {
        let allDraggers = []
        for (let shape of this.shapes) {
            allDraggers.push(...shape.draggers)
        }
        return allDraggers
    }

    shapeChoosed() {
        return Object.keys(this.shapeTypes).includes(config.shapeSelect.value)
    }

    setup() {
        this.buildingShape = null
        this.setupKey()
    }

    handleImageEvent(image, x, y) {
        let self = this
        let sc = self.scene
        log("handleImageEvent", image, x, y)
        let uploadImage = GenImage.new(sc, x, y, image)
        self.addLayer(uploadImage)

        let w = image.width
        let h = image.height
        uploadImage.creating(x + w, y + h)

        uploadImage.idle()
        self.removeDraggers()
        let att = uploadImage.activateDraggers()
        sc.getComponent('attribute').buildWith(att)
        uploadImage.checkStatus()
    }

    handleShapeEvent(action, x, y, targetShape) {
        let self = this
        let sc = self.scene
        if (!parseBoolean(config.shapeEnabled.value)) {
            return
        }
        if (!self.shapeChoosed()) {
            return
        }
        if (action == 'down') {
            log("shape", action, self.shapes, targetShape)
            if (targetShape == null) {
                self.removeDraggers()
                self.buildingShape = null
                let shape = self.shapeTypes[config.shapeSelect.value]
                targetShape = shape.new(sc, x, y)
                self.addLayer(targetShape)
                self.buildingShape = targetShape
                sc.getComponent('attribute').buildWith(shape.defaultConfigAttribute())
            }
        } else if (action == 'move') {
            log("shape", action, self.shapes, self.buildingShape)
            if (self.buildingShape != null) {
                self.buildingShape.creating(x, y)
            }
        } else if (action == 'up') {
            log("shape", action, self.shapes, self.buildingShape)
            if (self.buildingShape != null) {
                self.buildingShape.idle()
                let att = self.buildingShape.activateDraggers()
                sc.getComponent('attribute').buildWith(att)

                self.buildingShape.checkStatus()
                log("+++shapes", self.shapes)
                self.buildingShape = null
            }
        }
    }

    removeDraggers() {
        for (let shape of this.shapes) {
            shape.hideDraggers()
        }
    }

    allTextIdled() {
        for (let shape of this.shapes.filter(s => s.isText)) {
            if (shape.status == 'selected') {
                return false
            }
        }
        return true
    }

    setupKey() {
        this.optimizer.registerAction("Backspace", status => {
            if (!this.scene.pointInScene) {
                return
            }
            log("Backspace", status)
            for (let shape of this.shapes) {
                if (shape.isSelected()) {
                    shape.deleted()
                }
            }
        })

        this.optimizer.registerAction("Delete", status => {
            if (!this.scene.pointInScene) {
                return
            }
            log("Backspace", status)
            for (let shape of this.shapes) {
                if (shape.isSelected()) {
                    shape.deleted()
                }
            }
        })
    }

    pointInShape(x, y) {
        for (let shape of this.shapes) {
            if (shape.pointInShapeFrame(x, y) && !shape.isDeleted()) {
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

    resetAndUpdate(shapes) {
        this.shapes = shapes
        this.refreshLayers()
    }

    refreshLayers() {
        this.scene.getComponent('layers').render(this.shapes)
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
