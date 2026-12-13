import GenList from '../gen_optimizer/gen_list'
import {bindView} from '../gen_optimizer/gen_view'
import GenComponent from '../gen_optimizer/gen_component'
import {showLayerMenu} from './context_menu'
import {icon} from "./icons"
import Sortable from "sortablejs"
import {layerId, layers} from '../scene/layers'

export default class LayerList extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.list = document.querySelector('.layer-list')
        this.views = new WeakMap()
        this.rows = new GenList(this.list, {
            create: shape => this.createRow(shape),
            update: (row, shape, index, shapes) => this.updateRow(row, shape, index, shapes),
        })
    }

    setupEvents() {
        const {canvas, shapeControl} = this.control
        canvas.tabIndex = 0
        canvas.setAttribute('aria-label', 'Drawing canvas')
        canvas.setAttribute('aria-haspopup', 'menu')
        this.listen(canvas, 'contextmenu', event => {
            const {x, y} = this.scene.coordinates(event)
            const shape = shapeControl.selectionTarget(x, y)
            if (shape) {
                this.openMenu(event, shape, canvas)
            }
        })

        this.listen(document, 'keydown', event => {
            if (event.target !== canvas && event.target !== document.body) {
                return
            }

            const shape = shapeControl.selection.items.values().next().value
            if (shape) {
                this.openMenu(event, shape, canvas)
            }
        })

        const sortable = Sortable.create(this.list, {
            handle: '.layer-handle',
            onEnd: ({oldIndex, newIndex}) => {
                this.move(shapeControl.shapes[oldIndex], newIndex)
            },
        })

        this.onCleanup(() => {
            this.closeMenu?.()
            sortable.destroy()
            this.rows.render([])
            this.list.parentElement.hidden = true
            canvas.removeAttribute('aria-haspopup')
        })
    }

    openMenu(event, shape, trigger) {
        const keyboard = event.type === 'keydown'
        if (keyboard && event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) {
            return
        }

        const {shapeControl, optimizer, exporting} = this.control
        if (optimizer.drawing || exporting || shape.isDeleted()) {
            return
        }

        event.preventDefault()
        if (!this.select(shape, {preserve: true})) {
            return
        }

        if (!trigger.isConnected) {
            trigger = this.labelFor(shape)
        }

        const rect = trigger.getBoundingClientRect()
        const anchored = keyboard || event.type === 'click'
        const x = anchored ? rect.left + rect.width / 2 : event.clientX
        const y = anchored ? rect.top + rect.height / 2 : event.clientY
        this.closeMenu?.()
        this.closeMenu = showLayerMenu(shapeControl, trigger, x, y)
    }

    select(shape, {additive = false, preserve = false} = {}) {
        const {textControl, shapeControl} = this.control
        if (textControl.inputOpen) {
            textControl.closeInputAndAddText()
            shapeControl.update()
            if (shape.isDeleted()) {
                shapeControl.showProperties()
                return false
            }
        }

        if (this.scene.tool !== 'select') {
            this.control.setTool('select')
        }

        if (!preserve || !shapeControl.selection.items.has(shape)) {
            shapeControl.select(shape, additive)
        }

        return true
    }

    move(shape, index) {
        if (!this.select(shape)) {
            return
        }

        this.control.shapeControl.moveLayer(shape, index)
        this.labelFor(shape)?.focus()
    }

    labelFor(shape) {
        return this.rows.get(shape)?.querySelector('.layer-label')
    }

    highlight(items) {
        if (this.editingGroup !== this.control.shapeControl.selection.editingGroup) {
            this.buildWith()
            return
        }

        for (const [shape, row] of this.rows.entries()) {
            this.views.get(row)({selected: items.has(shape)})
        }

        if (items.size === 1) {
            const active = this.labelFor(items.values().next().value)
            if (this.list.contains(document.activeElement) && document.activeElement.matches('.layer-label')) {
                active?.focus({preventScroll: true})
            }

            active?.scrollIntoView({block: 'nearest'})
        }
    }

    builder(shapes = this.control.shapeControl.shapes) {
        this.editingGroup = this.control.shapeControl.selection.editingGroup
        const empty = shapes.length === 0
        if (this.list.parentElement.hidden !== empty) {
            this.list.parentElement.hidden = empty
        }

        this.rows.render(shapes)
        this.highlight(this.control.shapeControl.selection.items)
    }

    createRow(shape) {
        const symbol = layerId(shape)
        const row = document.createElement('div')
        row.className = 'layer-row'
        row.innerHTML = `
            <i class="layer-handle" aria-hidden="true">${icon("grip")}</i>
            <button type="button" class="layer-label" aria-haspopup="menu">
                ${icon(symbol)}<span></span>
            </button>
            <button type="button" class="layer-lock"></button>
            <button type="button" class="layer-move" aria-label="Move up" title="Move up">${icon("up")}</button>
            <button type="button" class="layer-move" aria-label="Move down" title="Move down">${icon("down")}</button>
            <button type="button" class="layer-actions" aria-label="Layer actions" aria-haspopup="menu">
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h.1M12 12h.1M19 12h.1" style="stroke-width: 3.5"/>
                </svg>
            </button>`

        const [label, lock, up, down, actions] = row.querySelectorAll('button')
        const whenCurrent = handler => event => {
            if (this.rows.get(shape) === row) {
                handler(event)
            }
        }

        actions.onclick = whenCurrent(event => this.openMenu(event, shape, actions))
        row.oncontextmenu = row.onkeydown = whenCurrent(event => this.openMenu(event, shape, label))
        label.onclick = whenCurrent(event => this.select(shape, {additive: event.shiftKey}))
        lock.onclick = whenCurrent(() => {
            if (this.select(shape)) {
                this.control.shapeControl.toggleLock()
                lock.focus({preventScroll: true})
            }
        })

        const targets = {}
        up.onclick = whenCurrent(() => this.move(shape, targets.above))
        down.onclick = whenCurrent(() => this.move(shape, targets.below))
        this.views.set(row, bindView({
            name: name => {
                label.querySelector('span').textContent = name
                label.title = name
            },
            selected: selected => label.setAttribute('aria-pressed', String(selected)),
            grouped: grouped => row.classList.toggle('grouped', grouped),
            locked: locked => {
                const title = locked ? 'Unlock layer' : 'Lock layer'
                lock.title = title
                lock.setAttribute('aria-label', title)
                lock.innerHTML = icon(locked ? 'lock' : 'unlock')
                row.classList.toggle('locked', locked)
                row.firstElementChild.classList.toggle('layer-handle', !locked)
                row.firstElementChild.hidden = locked
            },
            disableUp: disabled => up.disabled = disabled,
            disableDown: disabled => down.disabled = disabled,
            above: index => targets.above = index,
            below: index => targets.below = index,
        }))

        return row
    }

    updateRow(row, shape, index, shapes) {
        let above = index - 1
        let below = index + 1
        const {selection} = this.control.shapeControl
        const key = selection.groupKey(shape)
        if (key !== shape) {
            while (above >= 0 && selection.groupKey(shapes[above]) === key) {
                above--
            }

            while (below < shapes.length && selection.groupKey(shapes[below]) === key) {
                below++
            }
        }

        this.views.get(row)({
            name: shape.image?.dataset.name || shape.label?.text || shape.text || layers[layerId(shape)].name,
            locked: !!shape.locked,
            grouped: !!shape.groupId,
            disableUp: shape.locked || above < 0 || (selection.contains(shape) && !selection.contains(shapes[above])),
            disableDown: shape.locked || below >= shapes.length || (selection.contains(shape) && !selection.contains(shapes[below])),
            above, below,
        })
    }
}
