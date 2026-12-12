import {createChoice} from './choice'
import {createTypography} from './typography'
import {colorControl} from './color_picker'
import {layerId, layers} from '../scene/layers'
import {config} from '../config/config'
import GenComponent from "../gen_optimizer/gen_component"
import {e} from "../gen_optimizer/gen_utils"

const displayValue = field => field.type === 'number' ? Number(Number(field.value).toFixed(2)) : field.value
const inkFields = new Set(['shapeColor', 'penColor', 'textColor'])

export default class Attribute extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
    }

    setupEvents() {
        const edits = {
            textColor: (shape, color) => {
                shape.color = color
            },
            shapeColor: (shape, color) => {
                shape.color = color
            },
            shapeBorder: (shape, border) => {
                shape.border = border
            },
            shapeFill: (shape, fill) => {
                shape.fill = fill
            },
            route: (shape, value) => {
                shape.route = value
                shape.update()
            },
            pattern: (shape, value) => {
                shape.pattern = value
            },
            opacity: (shape, value) => {
                shape.opacity = value
            },
            shapeWidth: (shape, width) => {
                shape.w = width
            },
            shapeHeight: (shape, height) => {
                shape.h = height
            },
            shapeRadiusX: (shape, radius) => {
                shape.w = radius * 2
            },
            shapeRadiusY: (shape, radius) => {
                shape.h = radius * 2
            },
            shapeX: (shape, x) => shape.moveTo(x, shape.y),
            shapeY: (shape, y) => shape.moveTo(shape.x, y),
        }
        const form = e('.gen-attribute')
        this.listen(form, 'submit', event => event.preventDefault())
        this.listen(form, 'keydown', event => {
            if (event.key === 'Escape' && !event.isComposing && this.control.textControl.inputOpen) {
                event.preventDefault()
                event.stopPropagation()
                this.control.textControl.focusInput()
            }
        })
        this.listen(form, 'focusout', ({target}) => {
            const field = this.fields[target.dataset.value]
            if (field && target.type === 'number') {
                target.value = displayValue(field)
            }
        })
        this.listen(form, 'input', ({target}) => {
            if (this.control.shapeControl.selection.hasLocked) {
                return
            }

            const key = target.name
            const field = this.fields[target.dataset.value]
            if (!field || (target.type === 'number' && (!Number.isFinite(target.valueAsNumber) || !target.validity.valid))) {
                return
            }

            const value = field.valueType === 'number' ? Number(target.value) : target.value
            field.value = value
            if (target.dataset.value === 'board.color') {
                this.control.panel.paper.color = value
            } else if (target.dataset.value === 'board.grid') {
                this.control.panel.paper.grid = value === 'Dots'
            } else if (inkFields.has(key)) {
                for (const ink of [config.shapeColor, config.textColor, config.penColor]) {
                    ink.default = value
                }
            } else if (['shapeFill', 'pattern', 'opacity', 'route'].includes(key)) {
                field.default = value
            } else if ((key === 'shapeBorder' || key === 'penWeight') && value > 0) {
                config.shapeBorder.default = config.penWeight.default = value
            }

            const shape = this.control.shapeControl.single
            if (shape && !this.control.textControl.container) {
                edits[key]?.(shape, value)
            }

            const input = e('#id-text')
            if (input && (key === 'shapeX' || key === 'shapeY')) {
                input.dataset[key === 'shapeX' ? 'x' : 'y'] = value
                this.control.textControl.updateFloatTextPosition()
            } else if (input && key === 'textColor') {
                input.style.color = value
                if (document.activeElement.closest('.ink-palette')) {
                    this.control.textControl.focusInput()
                }
            }

            this.control.optimizer.requestDraw()
        })
    }

    setFont(font) {
        const {shapeControl, textControl, optimizer} = this.control
        if (shapeControl.selection.hasLocked) {
            return
        }

        config.textFont.value = config.textFont.default = font
        const input = e('#id-text')
        if (input) {
            input.dataset.font = font
            textControl.updateFloatTextPosition()
            if (document.activeElement.type !== 'number') {
                textControl.focusInput()
            }
        } else if (shapeControl.single?.isText) {
            shapeControl.single.font = font
        }

        optimizer.requestDraw()
    }

    builder(attributeMap) {
        this.fields = attributeMap
        const shape = this.control.shapeControl.single
        const {editing, container} = this.control.textControl
        const tool = editing || container ? 'text' : shape ? layerId(shape) : this.scene.tool
        e('.attr-container .title').textContent = layers[tool]?.name || (this.control.panel.image.file ? 'Frame' : 'Board')
        const form = e('.gen-attribute')
        form.replaceChildren()
        for (const [key, field] of Object.entries(attributeMap)) {
            if (field.value == null && field.default == null) {
                continue
            }

            if (key === 'config.textFont') {
                form.append(createTypography([field.value], ([font]) => this.setFont(font)))
                continue
            }

            const row = document.createElement('div')
            row.className = 'property-row'
            const label = document.createElement('label')
            label.textContent = field.label
            const id = key.replace('.', '-')
            const name = key.split('.')[1]
            label.htmlFor = id
            row.append(label)
            form.append(row)
            if (field.type === 'color') {
                colorControl(key, field, row, form, id)
            } else if (field.options) {
                const choice = createChoice({
                    label: field.label, name, value: field.value,
                    options: field.options.map(value => [value, value]),
                })
                choice.querySelector('button').id = id
                choice.querySelector('input').dataset.value = key
                row.append(choice)
            } else if (field.type === 'pattern') {
                row.append(strokePattern(key, field, id))
            } else {
                const input = document.createElement('input')
                input.className = 'gen-input'
                input.id = id
                input.dataset.value = key
                input.name = name
                input.autocomplete = 'off'
                input.type = field.type || field.valueType
                if (input.type === 'number') {
                    input.step = 'any'
                }

                input.min = field.min ?? ''
                input.max = field.max ?? ''
                input.value = displayValue(field)
                if (field.type === 'range') {
                    const slider = document.createElement('div')
                    slider.className = 'opacity-slider'
                    const percent = document.createElement('span')
                    input.oninput = () => {
                        percent.textContent = input.value + '%'
                        input.setAttribute('aria-valuetext', percent.textContent)
                        input.style.setProperty('--progress', percent.textContent)
                    }
                    input.oninput()
                    slider.append(input, percent)
                    row.append(slider)
                } else {
                    row.append(input)
                }
            }
        }
    }
}

function strokePattern(key, field, id) {
    const group = document.createElement('div')
    group.className = 'stroke-pattern'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', field.label)
    for (const value of ['Solid', 'Dashed', 'Dotted']) {
        const button = document.createElement('button')
        button.type = 'button'
        button.name = 'pattern'
        button.title = button.value = value
        button.dataset.value = key
        button.setAttribute('aria-label', value)
        button.setAttribute('aria-pressed', String(field.value === value))
        button.onclick = () => {
            for (const item of group.children) {
                item.setAttribute('aria-pressed', String(item === button))
            }
            button.dispatchEvent(new Event('input', {bubbles: true}))
        }
        group.append(button)
    }
    group.firstChild.id = id
    return group
}
