import GenControls from "./gen_controls";

export default class GenShape extends GenControls {
    constructor(scene) {
        super(scene)
        this.draggers = []
        this.numberOfDraggers = 0
        this.enumStatus = {
            creating: "creating",
            idle: "idle",
            selected: "selected",
            deleted: "deleted",
        }
        this.status = this.enumStatus.creating
        this.cursor = 'move'
        this.isText = false
    }

    /**
     * Set numberOfDraggers before adding handles.
     */
    addDragger(dragger) {
        if (this.draggers.length < this.numberOfDraggers) {
            this.draggers.push(dragger)
        }
    }

    getDragger(name) {
        for (let drag of this.draggers) {
            if (drag.name == name) {
                return drag
            }
        }
        return null
    }

    /** 
     * Initialize handles when the shape enters the idle state.
     */
    setupDraggers() {}

    /**
     * Resize using the active handle and pointer coordinates in canvas space.
     */
    movingByDragger(dragger, x, y) {}

    activateDraggers() {
        for (let drag of this.draggers) {
            if (this.isCreating()) {
                return null
            }
            drag.active = true
        }
        return this.selected()
    }

    hideDraggers() {
        if (!this.isSelected()) return
        for (let drag of this.draggers) {
            drag.active = false
        }
        this.idle()
    }

    isSelected() {
        return this.status == this.enumStatus.selected
    }

    selected() {
        this.status = this.enumStatus.selected
    }

    isCreating() {
        return this.status == this.enumStatus.creating
    }

    creating() {
        this.status = this.enumStatus.creating
    }

    isIdle() {
        return this.status == this.enumStatus.idle
    }

    idle() {     
        if (!this.draggers.length) this.setupDraggers()
        this.status = this.enumStatus.idle
    }

    deleted() {
        this.status = this.enumStatus.deleted
    }

    isDeleted() {
        return this.status == this.enumStatus.deleted
    }

    /**
     * Mark invalid shapes for deletion after creation.
     */
    checkStatus() {}

    calculateOffset(x, y) {
        this.ox = this.x - x
        this.oy = this.y - y 
    }

    moveTo(x, y) {
        this.x = x
        this.y = y
    }

    moving(x, y) {
        this.moveTo(x + this.ox, y + this.oy)
        this.scene.getComponent("attribute").buildWith(this.selected())
    }

    pointInShapeFrame(x, y) {}

    connectDraggers() {}

    /**
     * Update geometry before drawing.
     */
    update() {}

    static defaultConfigAttribute() {
        let config = this.configAttribute()
        Object.values(config).forEach((c) => {
            c['value'] = c['default']
        })
        return config 
    }

    static configAttribute() {
        return {}
    }
    
    drawSelection() {
        if (this.isSelected()) {
            this.context.save()
            this.context.beginPath()
            this.context.strokeStyle = '#29a1ff'
            this.context.lineWidth = this.draggerLineWidth

            this.connectDraggers()
            
            this.context.closePath()
            this.context.stroke()
            this.context.restore()
        }
        for (let drag of this.draggers.filter(d => d.active)) {    
            drag.draw()
        }
    }
}