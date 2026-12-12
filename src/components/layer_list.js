import {icon} from "./icons"
import Sortable from "sortablejs"
import GenRect from "../gen_optimizer/gen_rect"
import GenCircle from "../gen_optimizer/gen_circle"
import GenArrow from "../gen_optimizer/gen_arrow"
import GenLine from "../gen_optimizer/gen_line"
import GenText from "../gen_optimizer/gen_text"
import GenImage from "../gen_optimizer/gen_image"

const layerTypes = new Map([
    [GenRect, ['Rectangle', 'rect']],
    [GenCircle, ['Ellipse', 'circle']],
    [GenArrow, ['Arrow', 'arrow']],
    [GenLine, ['Line', 'line']],
    [GenText, ['Text', 'text']],
    [GenImage, ['Image', 'image']],
])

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

    select(shape) {
        const {textControl, shapeControl, scene} = this.control
        if (textControl.inputOpen) textControl.closeInputAndAddText()
        document.querySelector('[data-value="config.defaultPointerEnable"]').click()
        shapeControl.removeDraggers()
        scene.getComponent('attribute').buildWith(shape.activateDraggers())
        this.highlight(shape)
    }

    move(shape, index) {
        this.select(shape)
        this.control.shapeControl.moveLayer(shape, index)
        this.buttons.get(shape)?.focus()
    }

    highlight(shape) {
        if (this.highlighted === shape) return
        this.buttons.get(this.highlighted)?.setAttribute('aria-pressed', 'false')
        this.highlighted = shape
        const button = this.buttons.get(shape)
        button?.setAttribute('aria-pressed', 'true')
        button?.scrollIntoView({block: 'nearest'})
    }

    render(shapes) {
        this.list.parentElement.hidden = !shapes.length
        this.buttons.clear()
        this.highlighted = undefined
        this.list.replaceChildren()
        shapes.forEach((shape, index) => {
            const [type, symbol] = layerTypes.get(shape.constructor)
            const name = shape.image?.dataset.name || shape.text || type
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
            label.onclick = () => this.select(shape)
            up.disabled = index === 0
            down.disabled = index === shapes.length - 1
            up.onclick = () => this.move(shape, index - 1)
            down.onclick = () => this.move(shape, index + 1)
            this.buttons.set(shape, label)
            this.list.appendChild(row)
        })
        this.highlight(shapes.find(shape => shape.isSelected()))
    }
}
