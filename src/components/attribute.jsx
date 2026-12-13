import {GenComponent} from '@inktack/gen-optimizer'
import {icon} from './icons'
import {normalizeAngle} from '../gen_optimizer/rotation'
import {Choice} from './choice'
import {styleProperties} from '../controls/layer_style'
import {shapeBounds} from '../controls/selection'
import {SelectionTypography, Typography} from './typography'
import {SelectionBar} from './selection_bar'
import {ImageActions, ImageCrop, ImageEdges} from './image_properties'
import {ColorControl, QuickColors} from './color_picker'
import {compact} from './mobile'
import {layerId, layers} from '../scene/layers'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'

const inkFields = new Set(['shapeColor', 'penColor', 'textColor'])

function transformFields(shape, tool, editing) {
    const number = (label, value, min, shortLabel) => ({label, value, min, shortLabel, type: 'number', valueType: 'number'})
    const position = editing && e('#id-text')?.dataset || shape
    const fields = {
        'config.shapeX': number('X', position.x),
        'config.shapeY': number('Y', position.y),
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
    if (field.mixed && field.type !== 'range') {
        return ''
    }

    return field.type === 'number' ? Number(Number(field.value).toFixed(2)) : field.value
}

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
    shapeWidth: (shape, width) => shape.w = width,
    shapeHeight: (shape, height) => shape.h = height,
    shapeRadiusX: (shape, radius) => shape.w = radius * 2,
    shapeRadiusY: (shape, radius) => shape.h = radius * 2,
    shapeX: (shape, x) => shape.moveTo(x, shape.y),
    shapeY: (shape, y) => shape.moveTo(shape.x, y),
}

function selectionFields(selection) {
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
        if (name === 'shapeBorder' || name === 'opacity') {
            field.min = Math.max(...targets.map(shape => shape.constructor.configAttribute()[key].min))
        } else if (name === 'shapeColor' && targets.every(shape => shape.isText)) {
            field.label = config.textColor.label
        }

        fields[key] = field
    }

    return fields
}

function StrokePattern({field, id, fieldKey, onChange}) {
    return (
        <div className="stroke-pattern" role="group" aria-label={field.label}
            aria-description={field.mixed ? 'Mixed' : null}>
            {['Solid', 'Dashed', 'Dotted'].map((value, index) => (
                <button key={value} type="button" name="pattern" id={index ? null : id}
                    title={value} value={value} data-value={fieldKey} aria-label={value}
                    aria-pressed={field.mixed && field.values.has(value) ? 'mixed' : field.value === value}
                    onClick={() => onChange(value)}/>
            ))}
        </div>
    )
}

function FieldInput({field, id, fieldKey, name, onChange}) {
    if (field.options) {
        return (
            <Choice id={id} dataValue={fieldKey} name={name} label={field.label} value={field.value}
                options={field.options.map(value => [value, value])} onChange={onChange}/>
        )
    }

    if (field.type === 'pattern') {
        return <StrokePattern field={field} id={id} fieldKey={fieldKey} onChange={onChange}/>
    }

    const type = field.type || field.valueType
    const input = {
        id, name, type, 'data-value': fieldKey,
        autoComplete: 'off', min: field.min, max: field.max, value: displayValue(field),
    }

    if (type === 'range') {
        const percent = field.mixed ? 'Mixed' : field.value + '%'
        return (
            <div className="opacity-slider" style={{'--progress': field.mixed ? '0%' : percent}}>
                <input {...input} aria-valuetext={percent}
                    onInput={({target}) => onChange(target.valueAsNumber)}/>
                <span>{percent}</span>
            </div>
        )
    }

    const title = field.shortLabel ? field.label : null
    const change = ({target}) => {
        if (Number.isFinite(target.valueAsNumber) && target.validity.valid) {
            onChange(target.valueAsNumber)
        }
    }

    return (
        <input {...input} className="gen-input" title={title} aria-label={title} step="any" placeholder={field.mixed ? 'Mixed' : null}
            onInput={change} onBlur={({target}) => target.value = displayValue(field)}/>
    )
}

function Property({fieldKey, field, change}) {
    const id = fieldKey.replace('.', '-')
    const name = fieldKey.split('.')[1]
    const onChange = value => change(name, field, value)
    if (field.type === 'color') {
        return <ColorControl id={id} fieldKey={fieldKey} field={field} onChange={onChange}/>
    }

    return (
        <div className="property-row">
            <label htmlFor={id}>{field.shortLabel ?? field.label}</label>
            <FieldInput id={id} fieldKey={fieldKey} field={field} name={name} onChange={onChange}/>
        </div>
    )
}

function updateDefaults(key, value) {
    if (inkFields.has(key)) {
        for (const ink of [config.shapeColor, config.textColor, config.penColor]) {
            ink.default = value
        }
    } else if (['shapeFill', 'pattern', 'opacity', 'route'].includes(key)) {
        config[key].default = value
    } else if ((key === 'shapeBorder' || key === 'penWeight') && value > 0) {
        config.shapeBorder.default = config.penWeight.default = value
    }
}

export default class Attribute extends GenComponent {
    state = {transformOpen: false}

    constructor(control) {
        super(control.scene)
        this.control = control
    }

    componentDidUpdate() {
        const mobile = this.scene.getComponent('mobile')
        if (!this.form.childElementCount && mobile?.state.open === 'properties') {
            mobile.setState({open: null})
        }
    }

    keyDown = event => {
        if (event.key === 'Escape' && !event.isComposing && this.control.textControl.inputOpen) {
            event.preventDefault()
            event.stopPropagation()
            this.scene.getComponent('mobile').setState({open: null})
            this.control.textControl.focusInput()
        }
    }

    refresh = () => {
        this.forceUpdate()
        this.control.optimizer.requestDraw()
    }

    change = (key, field, value) => {
        const {shapeControl, textControl, optimizer} = this.control
        const {single, selection} = shapeControl
        if (selection.hasLocked) {
            return
        }

        field.value = value
        const imagesOnly = field.targets?.every(shape => shape.image) ?? single?.image
        if (!imagesOnly) {
            updateDefaults(key, value)
        }

        const property = styleProperties[key]
        if (property) {
            for (const shape of field.targets ?? selection.items) {
                shape[property] = value
            }
        } else if (single && !textControl.container) {
            edits[key]?.(single, value)
        }

        const input = e('#id-text')
        if (input && (key === 'shapeX' || key === 'shapeY')) {
            input.dataset[key === 'shapeX' ? 'x' : 'y'] = value
            textControl.updateFloatTextPosition()
        } else if (input && key === 'textColor') {
            input.style.color = value
            if (document.activeElement.closest('.ink-palette')) {
                textControl.focusInput()
            }
        }

        if (field.mixed || (field.type ?? field.valueType) !== 'number') {
            this.forceUpdate()
        }

        optimizer.requestDraw()
    }

    setFont([font]) {
        const {shapeControl, textControl} = this.control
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

        this.refresh()
    }

    fields(attributeMap) {
        return Object.entries(attributeMap).map(([key, field]) => {
            if (field.value == null && field.default == null) {
                return null
            }

            if (key === 'config.textFont') {
                const {textControl, shapeControl} = this.control
                const target = shapeControl.single ?? textControl.alignment
                const containers = textControl.container && !textControl.container.segments ? [target] : []
                const align = () => {
                    textControl.updateFloatTextPosition()
                    textControl.focusInput()
                    this.refresh()
                }

                return (
                    <Typography key={key} fonts={[field.value]} targets={[target]} containers={containers}
                        onChange={fonts => this.setFont(fonts)} onAlign={align}/>
                )
            }

            return <Property key={key} fieldKey={key} field={field} change={this.change}/>
        })
    }

    transform(fields) {
        const {transformOpen} = this.state
        const toggle = () => this.setState({transformOpen: !transformOpen}, () => {
            if (this.state.transformOpen) {
                this.transformSection?.scrollIntoView({block: 'start'})
            }
        })

        return (
            <>
                <button type="button" className="transform-toggle" aria-controls="transform-fields"
                    aria-expanded={transformOpen} onClick={toggle}>Transform{icon('down')}</button>
                <div id="transform-fields" ref={node => this.transformSection = node} hidden={!transformOpen}>
                    {this.fields(fields)}
                </div>
            </>
        )
    }

    selectedBounds(shape) {
        const {x, y, w, h} = shapeBounds([shape])
        const {view} = this.scene.panel
        const scale = view.zoom / 100
        return new DOMRect((x - view.x) * scale, (y - view.y) * scale, w * scale, h * scale)
    }

    render(props) {
        const {selection, actions} = props
        const {shapeControl} = this.control
        const shape = shapeControl.single
        const {editing, container} = this.control.textControl
        const tool = editing || container ? 'text' : shape ? layerId(shape) : this.scene.tool
        const title = selection ? selection.items.size + ' selected' : layers[tool]?.name || ''
        const fields = selection && !selection.hasLocked ? selectionFields(selection) : props
        const content = selection ? (
            <>
                <SelectionBar selection={selection} actions={actions}/>
                {!selection.hasLocked && <section className="selection-style">{this.fields(fields)}</section>}
                <SelectionTypography selection={selection} onChange={this.refresh}/>
            </>
        ) : (
            <>
                {tool === 'image' && <ImageEdges shape={shape} onChange={this.refresh}/>}
                {this.fields(props)}
                {tool === 'image' && <ImageActions control={shapeControl} onChange={this.refresh}/>}
                {shape?.label && !container && <SelectionTypography selection={shapeControl.selection} onChange={this.refresh}/>}
                {(shape || editing) && !container && this.transform(transformFields(editing ?? shape, tool, editing))}
            </>
        )

        return (
            <>
                <div className="attr-container">
                    <h2 className="title" aria-live="polite">{title}</h2>
                    <div className="gen-attribute-list">
                        <form className="gen-attribute" ref={node => this.form = node}
                            onSubmit={event => event.preventDefault()} onKeyDown={this.keyDown}>
                            {shapeControl.crop ? <ImageCrop control={shapeControl}/> : content}
                        </form>
                    </div>
                </div>
                {compact.matches && tool !== 'image' && !shapeControl.crop && (
                    <QuickColors key={tool} fields={fields} change={this.change}
                        selectedBounds={shape?.isText || shape?.labelBox ? () => this.selectedBounds(shape) : null}/>
                )}
            </>
        )
    }
}
