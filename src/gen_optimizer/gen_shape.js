import {withRotation} from './rotation'
import {config} from '../config/config'
import GenControls from './gen_controls'

export default class GenShape extends GenControls {
    constructor(scene) {
        super(scene)
        this.angle = 0
        this.groupIds = []
        this.draggers = []
        this.status = 'creating'
        this.cursor = 'move'
        this.isText = false
    }

    get groupId() {
        return this.groupIds.at(-1)
    }

    setupDraggers() {}

    isCreating() {
        return this.status === 'creating'
    }

    isIdle() {
        return this.status === 'idle'
    }

    idle() {
        if (!this.draggers.length) {
            this.setupDraggers()
        }

        this.status = 'idle'
    }

    deleted() {
        this.status = 'deleted'
    }

    isDeleted() {
        return this.status === 'deleted'
    }

    checkStatus() {}

    startDrag(x, y) {
        const dx = this.x - x
        const dy = this.y - y
        return (x, y) => this.moveTo(x + dx, y + dy)
    }

    moveTo(x, y) {
        this.x = x
        this.y = y
    }

    pointInShapeFrame(x, y) {
        return this.pointInFrame(x, y)
    }

    static defaultConfigAttribute() {
        const fields = this.configAttribute()
        for (const field of Object.values(fields)) {
            field.value = field.default
        }

        return fields
    }

    render(context = this.context) {
        withRotation(context, this, () => this.draw(context))
    }

    drawSelection() {
        if (this.w && this.h) {
            this.context.save()
            this.context.strokeStyle = '#245dd1'
            this.context.lineWidth = 100 / config.zoom.value
            this.context.strokeRect(this.x, this.y, this.w, this.h)
            this.context.restore()
        }

        for (const dragger of this.draggers) {
            dragger.draw(this.context)
        }
    }
}
