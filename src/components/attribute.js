import {config, inks} from '../config/config'
import GenComponent from "../gen_optimizer/gen_component"
import {e} from "../gen_optimizer/gen_utils"

const displayValue = field => field.type === 'number' ? Number(field.value.toFixed(2)) : field.value
const inkFields = new Set(['shapeColor', 'penColor', 'textColor'])

export default class Attribute extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
    }

    setupEvents() {
        super.setupEvents()
        const edits = {
            textFont: (shape, font) => {
                shape.font = font
            },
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
        form.addEventListener('submit', event => event.preventDefault())
        form.addEventListener('focusout', ({target}) => {
            const field = this.fields[target.dataset.value]
            if (field && target.type === 'number') {
                target.value = displayValue(field)
            }
        })
        form.addEventListener('input', ({target}) => {
            const key = target.name
            const field = this.fields[target.dataset.value]
            if (!field || (target.type === 'number' && (!Number.isFinite(target.valueAsNumber) || !target.validity.valid))) {
                return
            }

            const value = this.parseValueWithType(target.value, field.valueType)
            field.value = value
            if (target.dataset.value === 'board.color') {
                this.control.panel.paper.color = value
                this.control.panel.paper.transparent = false
            } else if (target.dataset.value === 'board.grid') {
                this.control.panel.paper.grid = value === 'Dots'
            } else if (target.dataset.value === 'board.transparent') {
                this.control.panel.paper.transparent = value === 'Transparent'
                this.buildWith(this.control.panelControl.configAttribute())
            } else if (inkFields.has(key)) {
                for (const ink of [config.shapeColor, config.textColor, config.penColor]) {
                    ink.default = value
                }

                this.markInk(value)
            } else if (key === 'shapeFill' || key === 'textFont') {
                field.default = value
            } else if ((key === 'shapeBorder' || key === 'penWeight') && value > 0) {
                config.shapeBorder.default = config.penWeight.default = value
            }

            const shape = this.control.shapeControl.single
            if (shape) {
                edits[key]?.(shape, value)
            }

            const input = e('#id-text')
            if (input && (key === 'shapeX' || key === 'shapeY')) {
                input.dataset[key === 'shapeX' ? 'x' : 'y'] = value
                this.control.textControl.updateFloatTextPosition()
            } else if (input && key === 'textFont') {
                input.dataset.font = value
                this.control.textControl.updateFloatTextPosition()
            } else if (input && key === 'textColor') {
                input.style.color = value
            }

            if (target.type === 'color') {
                target.nextElementSibling.textContent = value
            }

            this.optimizer.requestDraw()
        })
    }

    markInk(value) {
        for (const button of document.querySelectorAll('.ink-palette button')) {
            button.setAttribute('aria-pressed', String(value === button.value))
        }
    }

    addPalette(input) {
        const palette = document.createElement('div')
        palette.className = 'ink-palette'
        for (const [label, value] of Object.entries(inks)) {
            const button = document.createElement('button')
            button.type = 'button'
            button.title = label
            button.value = value
            button.setAttribute('aria-label', label)
            button.style.setProperty('--ink', value)
            button.onclick = () => {
                input.value = value
                input.dispatchEvent(new Event('input', {bubbles: true}))
            }
            palette.append(button)
        }
        e('.gen-attribute').append(palette)
        this.markInk(input.value)
    }

    builder(attributeMap) {
        this.fields = attributeMap
        const form = e('.gen-attribute')
        form.replaceChildren()
        for (const [key, field] of Object.entries(attributeMap)) {
            if (field.value == null && field.default == null) {
                continue
            }

            const row = document.createElement('div')
            row.className = 'property-row'
            const label = document.createElement('label')
            label.textContent = field.label
            const input = document.createElement(field.options ? 'select' : 'input')
            input.className = 'gen-input'
            label.htmlFor = input.id = key.replace('.', '-')
            input.dataset.value = key
            input.name = key.split('.')[1]
            input.autocomplete = 'off'
            if (field.options) {
                for (const option of field.options) {
                    const label = field.valueType === 'boolean' ? (option === 'true' ? 'Solid' : 'None') : option
                    input.add(new Option(label, option))
                }
            } else {
                input.type = field.type || field.valueType
                if (input.type === 'number') {
                    input.step = 'any'
                }

                if (field.min != null) {
                    input.min = field.min
                }

                if (field.max != null) {
                    input.max = field.max
                }
            }

            input.value = displayValue(field)
            row.append(label)
            if (field.type === 'color') {
                const swatch = document.createElement('label')
                swatch.className = 'swatch'
                swatch.htmlFor = input.id
                const hex = document.createElement('span')
                hex.setAttribute('aria-hidden', 'true')
                hex.textContent = input.value
                swatch.append(input, hex)
                row.append(swatch)
            } else {
                row.append(input)
            }

            form.append(row)
            if (inkFields.has(input.name)) {
                this.addPalette(input)
            }
        }
    }
}
