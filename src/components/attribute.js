import GenComponent from "../gen_optimizer/gen_component"
import {e} from "../gen_optimizer/gen_utils"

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
        e('.gen-attribute').addEventListener('input', ({target}) => {
            const key = target.name
            const field = this.fields[target.dataset.value]
            if (!field) {
                return
            }

            const value = this.parseValueWithType(target.value, field.valueType)
            field.value = value
            const shape = this.control.shapeControl.single
            if (shape) {
                edits[key]?.(shape, value)
            }

            const input = e('#id-text')
            if (input && key === 'textFont') {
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
                    input.add(new Option(option, option))
                }
            } else {
                input.type = field.type || field.valueType
                if (field.min != null) {
                    input.min = field.min
                }

                if (field.max != null) {
                    input.max = field.max
                }
            }

            input.value = field.value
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
        }
    }
}
