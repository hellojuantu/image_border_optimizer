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
        this.isSpecial = false
        this.isText = false
    }

    /**
     * 给 shape 添加拖拽点 (首先需要指定 numberOfDraggers 避免重复添加)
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
     * idle 中初始化所有的 dragger
     */
    setupDraggers() {}

    /**
     * 点击 shape 下的 dragger 触发的事件
     * 点击的 dragger
     * 鼠标 x y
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
        for (let drag of this.draggers) {
            drag.active = false
        }
        this.idle()
    }

    makeSpecial() {
        this.isSpecial = true
    }

    makeNormal() {
        this.isSpecial = false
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
        this.setupDraggers()           
        this.status = this.enumStatus.idle
    }

    deleted() {
        this.status = this.enumStatus.deleted
    }

    isDeleted() {
        return this.status == this.enumStatus.deleted
    }

    /**
     * idle 状态之后, 检查 shape 的状态, 判断是否满足 delete 的条件
     */
    checkStatus() {}

    calcalateOffset(x, y) {
        this.ox = this.x - x
        this.oy = this.y - y 
    }

    moving(x, y) {
        this.x = x + this.ox
        this.y = y + this.oy
    }

    pointInShapeFrame(x, y) {}

    center() {
        let x = this.x + this.w / 2
        let y = this.y + this.h / 2
        return Vector.new(x, y)
    }

    connectDraggers() {}

    /**
     * draw 之前需要更新的所有数据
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
    
    draw() {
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