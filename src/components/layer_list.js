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
        this.buttons = new Map()
    }

    setupEvents() {
        const {canvas, optimizer, shapeControl} = this.control
        canvas.tabIndex = 0
        canvas.setAttribute('aria-label', 'Drawing canvas')
        canvas.setAttribute('aria-haspopup', 'menu')
        this.listen(canvas, 'contextmenu', event => {
            const {x, y} = optimizer.coordinates(event)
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
            this.buttons.clear()
            this.list.replaceChildren()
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

        if (trigger !== this.control.canvas) {
            trigger = this.buttons.get(shape)
        }

        const rect = trigger.getBoundingClientRect()
        const x = keyboard ? rect.left + rect.width / 2 : event.clientX
        const y = keyboard ? rect.top + rect.height / 2 : event.clientY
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
        this.buttons.get(shape)?.focus()
    }

    highlight(items) {
        for (const [shape, button] of this.buttons) {
            button.setAttribute('aria-pressed', String(items.has(shape)))
        }

        if (items.size === 1) {
            this.buttons.get(items.values().next().value)?.scrollIntoView({block: 'nearest'})
        }
    }

    render(shapes) {
        this.list.parentElement.hidden = !shapes.length
        this.buttons.clear()
        this.list.replaceChildren()
        shapes.forEach((shape, index) => {
            const symbol = layerId(shape)
            const name = shape.image?.dataset.name || shape.label?.text || shape.text || layers[symbol].name
            const row = document.createElement('div')
            row.className = 'layer-row'
            row.innerHTML = `
                <i class="layer-handle" aria-hidden="true">${icon("grip")}</i>
                <button type="button" class="layer-label" aria-pressed="false">
                    ${icon(symbol)}<span></span>
                </button>
                <button type="button" class="layer-lock">${icon(shape.locked ? 'lock' : 'unlock')}</button>
                <button type="button" aria-label="Move up" title="Move up">${icon("up")}</button>
                <button type="button" aria-label="Move down" title="Move down">${icon("down")}</button>`
            const [label, lock, up, down] = row.querySelectorAll('button')
            lock.title = shape.locked ? 'Unlock layer' : 'Lock layer'
            lock.setAttribute('aria-label', lock.title)
            lock.onclick = () => {
                if (this.select(shape)) {
                    this.control.shapeControl.toggleLock()
                    this.buttons.get(shape).parentElement.querySelector('.layer-lock').focus({preventScroll: true})
                }
            }
            if (shape.locked) {
                row.classList.add('locked')
                row.querySelector('.layer-handle').remove()
            }

            label.querySelector('span').textContent = name
            label.title = name
            label.setAttribute('aria-haspopup', 'menu')
            row.oncontextmenu = event => this.openMenu(event, shape, label)
            row.onkeydown = event => this.openMenu(event, shape, label)
            label.onclick = event => this.select(shape, {additive: event.shiftKey})
            let above = index - 1
            let below = index + 1
            if (shape.groupId) {
                row.classList.add('grouped')
                while (shapes[above]?.groupId === shape.groupId) {
                    above--
                }

                while (shapes[below]?.groupId === shape.groupId) {
                    below++
                }
            }

            up.disabled = shape.locked || above < 0
            down.disabled = shape.locked || below >= shapes.length
            up.onclick = () => this.move(shape, above)
            down.onclick = () => this.move(shape, below)
            this.buttons.set(shape, label)
            this.list.appendChild(row)
        })
        this.highlight(this.control.shapeControl.selection.items)
    }
}
