import {icon} from './icons'
import {normalizeAngle} from '../gen_optimizer/rotation'
import {createChoice} from './choice'
import {styleProperties} from '../controls/layer_style'
import {appendAlignment, appendSelectionTypography, createTypography} from './typography'
import {colorControl} from './color_picker'
import {layerId, layers} from '../scene/layers'
import {config} from '../config/config'
import GenComponent from "../gen_optimizer/gen_component"
import {e} from "../gen_optimizer/gen_utils"

const inkFields = new Set(['shapeColor', 'penColor', 'textColor'])

function transformFields(shape, tool, editing) {
    const number = (label, value, min, shortLabel) => ({label, value, min, shortLabel, type: 'number', valueType: 'number'})
    const fields = {
        'config.shapeX': number('X', shape.x),
        'config.shapeY': number('Y', shape.y),
    }

    if (shape.segments || editing) {
        return fields
    }

    if (tool === 'circle') {
        fields['config.shapeRadiusX'] = number('Shape radius x', shape.w / 2, 1, 'Rx')
        fields['config.shapeRadiusY'] = number('Shape radius y', shape.h / 2, 1, 'Ry')
    } else if (!shape.isText) {
        fields['config.shapeWidth'] = number('Shape width', shape.w, 1, 'W')
        fields['config.shapeHeight'] = number('Shape height', shape.h, 1, 'H')
    }

    fields['config.rotation'] = number('Rotation', shape.angle * 180 / Math.PI)
    return fields
}

function displayValue(field) {
    if (field.type !== 'number') {
        return field.value
    }

    return field.mixed ? '' : Number(Number(field.value).toFixed(2))
}

export default class Attribute extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.transformOpen = false
    }

    setupEvents() {
        const edits = {
            rotation: (shape, degrees) => {
                shape.angle = normalizeAngle(degrees % 360 * Math.PI / 180)
            },
            textColor: (shape, color) => {
                shape.color = color
            },
            route: (shape, value) => {
                shape.route = value
                shape.update()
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
                this.scene.getComponent('mobile').setState({open: null})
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
            if (field.mixed) {
                field.mixed = false
                target.removeAttribute('placeholder')
            }

            if (inkFields.has(key)) {
                for (const ink of [config.shapeColor, config.textColor, config.penColor]) {
                    ink.default = value
                }
            } else if (['shapeFill', 'pattern', 'opacity', 'route'].includes(key)) {
                config[key].default = value
            } else if ((key === 'shapeBorder' || key === 'penWeight') && value > 0) {
                config.shapeBorder.default = config.penWeight.default = value
            }

            const {single, selection} = this.control.shapeControl
            const property = styleProperties[key]
            if (property) {
                for (const shape of field.targets ?? selection.items) {
                    shape[property] = value
                }
            } else if (single && !this.control.textControl.container) {
                edits[key]?.(single, value)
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
        const shape = this.control.shapeControl.single
        const {editing, container} = this.control.textControl
        const tool = editing || container ? 'text' : shape ? layerId(shape) : this.scene.tool
        e('.attr-container .title').textContent = layers[tool]?.name || (this.control.panel.image.file ? 'Frame' : '')
        const form = e('.gen-attribute')
        form.replaceChildren()
        this.fields = {}
        this.appendFields(form, attributeMap)
        if (shape?.label && !container) {
            appendSelectionTypography(form, this.control.shapeControl.selection, () => this.control.optimizer.requestDraw())
        }

        if ((shape || editing) && !container) {
            this.appendTransform(form, transformFields(editing ?? shape, tool, editing))
        }

        const mobile = this.scene.getComponent('mobile')
        if (!form.childElementCount && mobile?.state.open === 'properties') {
            mobile.setState({open: null})
        }
    }

    appendTransform(form, fields) {
        const toggle = document.createElement('button')
        toggle.type = 'button'
        toggle.className = 'transform-toggle'
        toggle.innerHTML = 'Transform' + icon('down')
        const section = document.createElement('div')
        section.id = 'transform-fields'
        toggle.setAttribute('aria-controls', section.id)
        const render = () => {
            section.hidden = !this.transformOpen
            toggle.setAttribute('aria-expanded', String(this.transformOpen))
        }

        toggle.onclick = () => {
            this.transformOpen = !this.transformOpen
            render()
            if (this.transformOpen) {
                section.scrollIntoView({block: 'start'})
            }
        }

        render()
        this.appendFields(section, fields)
        form.append(toggle, section)
    }

    appendSelectionStyles(form, selection) {
        this.fields = {}
        if (selection.hasLocked) {
            return
        }

        const shapes = [...selection.items]
        const fields = {}
        for (const [name, property] of Object.entries(styleProperties)) {
            const targets = shapes.filter(shape => shape[property] != null)
            if (!targets.length) {
                continue
            }

            const value = targets[0][property]
            const values = new Set(targets.map(shape => shape[property]))
            const key = 'config.' + name
            const field = {...config[name], value, mixed: values.size > 1, values, targets}
            if (name === 'shapeBorder') {
                field.min = Math.max(...targets.map(shape => shape.constructor.configAttribute()[key].min))
            } else if (name === 'shapeColor' && targets.every(shape => shape.isText)) {
                field.label = config.textColor.label
            }

            fields[key] = field
        }

        const section = document.createElement('section')
        section.className = 'selection-style'
        form.append(section)
        this.appendFields(section, fields)
    }

    appendFields(form, attributeMap) {
        Object.assign(this.fields, attributeMap)
        for (const [key, field] of Object.entries(attributeMap)) {
            if (field.value == null && field.default == null) {
                continue
            }

            if (key === 'config.textFont') {
                const {textControl, shapeControl, optimizer} = this.control
                const target = shapeControl.single ?? textControl.alignment
                const typography = createTypography([field.value], ([font]) => this.setFont(font))
                appendAlignment(typography, [target], textControl.container && !textControl.container.segments ? [target] : [], () => {
                    textControl.updateFloatTextPosition()
                    textControl.focusInput()
                    optimizer.requestDraw()
                })

                form.append(typography)
                continue
            }

            const row = document.createElement('div')
            row.className = 'property-row'
            const label = document.createElement('label')
            label.textContent = field.shortLabel ?? field.label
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
                if (field.shortLabel) {
                    input.title = field.label
                    input.setAttribute('aria-label', field.label)
                }

                input.autocomplete = 'off'
                input.type = field.type || field.valueType
                if (input.type === 'number') {
                    input.step = 'any'
                    if (field.mixed) {
                        input.placeholder = 'Mixed'
                    }
                }

                input.min = field.min ?? ''
                input.max = field.max ?? ''
                input.value = displayValue(field)
                if (field.type === 'range') {
                    const slider = document.createElement('div')
                    slider.className = 'opacity-slider'
                    const percent = document.createElement('span')
                    const update = mixed => {
                        percent.textContent = mixed ? 'Mixed' : input.value + '%'
                        input.setAttribute('aria-valuetext', percent.textContent)
                        input.style.setProperty('--progress', mixed ? '0%' : percent.textContent)
                    }

                    input.oninput = () => update(false)
                    update(field.mixed)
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
    if (field.mixed) {
        group.setAttribute('aria-description', 'Mixed')
    }

    for (const value of ['Solid', 'Dashed', 'Dotted']) {
        const button = document.createElement('button')
        button.type = 'button'
        button.name = 'pattern'
        button.title = button.value = value
        button.dataset.value = key
        button.setAttribute('aria-label', value)
        button.setAttribute('aria-pressed', field.mixed && field.values.has(value) ? 'mixed' : String(field.value === value))
        button.onclick = () => {
            group.removeAttribute('aria-description')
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
