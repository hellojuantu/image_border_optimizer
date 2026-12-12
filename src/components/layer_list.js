import {icon} from "./icons"
import Sortable from "sortablejs"
import {layerId, layers} from '../scene/layers'

export default class LayerList {
    constructor(control) {
        this.control = control
        this.list = document.querySelector('.layer-list')
        this.buttons = new Map()
        Sortable.create(this.list, {
            handle: '.layer-handle',
            onEnd: ({oldIndex, newIndex}) => {
                const shape = control.shapeControl.shapes[oldIndex]
                this.move(shape, newIndex)
            },
        })
    }

    select(shape, additive = false) {
        const {textControl, shapeControl} = this.control
        if (textControl.inputOpen) {
            textControl.closeInputAndAddText()
        }

        if (this.control.scene.tool !== 'select') {
            this.control.setTool('select')
        }

        shapeControl.select(shape, additive)
    }

    move(shape, index) {
        this.select(shape)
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
            const name = shape.image?.dataset.name || shape.text || layers[symbol].name
            const row = document.createElement('div')
            row.className = 'layer-row'
            row.innerHTML = `
                <i class="layer-handle" aria-hidden="true">${icon("grip")}</i>
                <button type="button" class="layer-label" aria-pressed="false">
                    ${icon(symbol)}<span></span>
                </button>
                <button type="button" aria-label="Move up" title="Move up">${icon("up")}</button>
                <button type="button" aria-label="Move down" title="Move down">${icon("down")}</button>`
            const [label, up, down] = row.querySelectorAll('button')
            label.querySelector('span').textContent = name
            label.title = name
            label.onclick = event => this.select(shape, event.shiftKey)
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

            up.disabled = above < 0
            down.disabled = below >= shapes.length
            up.onclick = () => this.move(shape, above)
            down.onclick = () => this.move(shape, below)
            this.buttons.set(shape, label)
            this.list.appendChild(row)
        })
        this.highlight(this.control.shapeControl.selection.items)
    }
}
