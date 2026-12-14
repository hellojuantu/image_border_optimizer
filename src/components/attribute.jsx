import {GenComponent, useLayoutEffect, useRef, useState} from '@inktack/gen-optimizer'

import {Choice} from './choice'
import {styleProperties} from '../controls/layer_style'
import {SelectionTypography, Typography} from './typography'
import {SelectionBar} from './selection_bar'
import {ImageActions, ImageCrop, ImageEdges} from './image_properties'
import {ColorControl} from './color_picker'
import {layerId, layers} from '../scene/layers'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'

const inkFields = new Set(['shapeColor', 'penColor', 'textColor'])
const widthPresets = [1, 2, 4]
const strokePatterns = {Solid: null, Dashed: '3 4', Dotted: '0 4'}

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
        if (name === 'shapeBorder') {
            field.min = Math.max(...targets.map(shape => shape.constructor.configAttribute()[key].min))
        } else if (name === 'shapeColor' && targets.every(shape => shape.isText)) {
            field.label = config.textColor.label
        }

        fields[key] = field
    }

    return fields
}

function StrokeOptions({field, onChange, onFocusOut, children}) {
    const pattern = field.type === 'pattern'
    const options = pattern ? Object.keys(strokePatterns) : widthPresets
    return (
        <div className="stroke-options" role="group" aria-label={pattern ? field.label : 'Line widths'}
            aria-description={field.mixed ? 'Mixed' : null} onFocusOut={onFocusOut}>
            {options.map(value => {
                const label = pattern ? value : value + ' px'
                const mixed = field.mixed && field.values.has(value)
                const pressed = mixed ? 'mixed' : field.value === value
                return (
                    <button key={value} type="button" title={label} value={value} aria-label={label} aria-pressed={pressed}
                        onMouseDown={onFocusOut ? event => event.preventDefault() : null}
                        onClick={() => onChange(value)}>
                        <svg width="20" height="16" aria-hidden="true">
                            <path d="M2 8h16" stroke="currentColor" stroke-width={pattern ? 1.6 : value}
                                stroke-linecap="round" stroke-dasharray={strokePatterns[value]}/>
                        </svg>
                    </button>
                )
            })}
            {children}
        </div>
    )
}

function WidthOptions({field, input, onChange}) {
    const [open, setOpen] = useState(false)
    const number = useRef(null)
    const trigger = useRef(null)
    useLayoutEffect(() => {
        if (!open) {
            return
        }

        const input = number.current
        input.focus()
        input.select()
        const outside = event => {
            if (!input.parentElement.contains(event.target)) {
                input.parentElement.querySelector(':focus')?.blur()
            }
        }

        document.addEventListener('pointerdown', outside, {capture: true})
        return () => document.removeEventListener('pointerdown', outside, {capture: true})
    }, [open])

    const commit = () => {
        const target = number.current
        if (target.value && target.validity.valid && (field.mixed || target.valueAsNumber !== field.value)) {
            onChange(target.valueAsNumber)
        } else {
            target.value = input.value
        }

        setOpen(false)
    }

    const leave = event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
            commit()
        }
    }

    const choose = value => {
        if (!open) {
            onChange(value)
            return
        }

        number.current.value = value
        commit()
    }

    const finish = event => {
        if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (event.key === 'Escape') {
                number.current.value = ''
            }

            number.current.blur()
            queueMicrotask(() => trigger.current?.focus())
        }
    }

    return (
        <StrokeOptions field={field} onChange={choose} onFocusOut={open ? leave : null}>
            <button type="button" ref={trigger} aria-label="Custom width" hidden={open}
                title={field.mixed ? 'Custom width' : 'Custom width · ' + field.value + ' px'}
                aria-pressed={!field.mixed && !widthPresets.includes(field.value)}
                onClick={() => setOpen(true)}>
                <svg width="20" height="16" aria-hidden="true">
                    <path d="M4 8h.1M10 8h.1M16 8h.1" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
                </svg>
            </button>
            <input {...input} value={open ? number.current.value : input.value} className="gen-input" ref={number} hidden={!open} step="any"
                placeholder={field.mixed ? 'Mixed' : null} onKeyDown={finish}/>
        </StrokeOptions>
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
        return <StrokeOptions field={field} onChange={onChange}/>
    }

    const {type} = field
    const mixedWidth = field.mixed && type !== 'range'
    const input = {
        id,
        name,
        type,
        'data-value': fieldKey,
        'aria-label': field.label,
        autoComplete: 'off',
        min: field.min,
        max: field.max,
        value: mixedWidth ? '' : field.value,
    }

    if (type === 'range') {
        const percent = field.mixed ? 'Mixed' : field.value + '%'
        const apply = ({target}) => onChange(target.valueAsNumber)
        return (
            <div className="opacity-slider" style={{'--progress': field.mixed ? '0%' : percent}}>
                <input {...input} aria-valuetext={percent} onInput={apply} onClick={field.mixed ? apply : null}
                    onKeyDown={event => {
                        if (field.mixed && (event.key === 'Home' || event.key === 'End')) {
                            event.preventDefault()
                            onChange(event.key === 'Home' ? field.min : field.max)
                        }
                    }}/>
                <span aria-hidden="true">{percent}</span>
            </div>
        )
    }

    return <WidthOptions field={field} input={input} onChange={onChange}/>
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
            <span>{field.label}</span>
            <FieldInput id={id} fieldKey={fieldKey} field={field} name={name} onChange={onChange}/>
            {field.mixed && field.type !== 'range' && <span className="property-value">Mixed</span>}
        </div>
    )
}

function updateDefaults(key, value) {
    if (inkFields.has(key)) {
        for (const ink of [config.shapeColor, config.textColor, config.penColor]) {
            ink.default = value
        }
    } else if (['shapeFill', 'pattern', 'route'].includes(key) || (key === 'opacity' && value > 0)) {
        config[key].default = value
    } else if ((key === 'shapeBorder' || key === 'penWeight') && value > 0) {
        config.shapeBorder.default = config.penWeight.default = value
    }
}

export default class Attribute extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
    }

    componentDidUpdate() {
        const mobile = this.scene.getComponent('mobile')
        if (!this.form.childElementCount && mobile.state.open === 'properties') {
            mobile.setState({open: null})
        }
    }

    commitEdit() {
        this.form.querySelector('.stroke-options:has(input:not([hidden])) :focus')?.blur()
    }

    keyDown = event => {
        if (event.target.matches('.stroke-options button') && !['Tab', 'Enter', ' ', 'Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
            this.commitEdit()
        }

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

    setTextColor(value) {
        const {shapeControl, textControl} = this.control
        const {single} = shapeControl
        if (single && !textControl.container) {
            single.color = value
        }

        const input = e('#id-text')
        if (!input) {
            return
        }

        input.style.color = value
        if (document.activeElement.closest('.ink-palette')) {
            textControl.focusInput()
        }
    }

    change = (key, field, value) => {
        const {shapeControl, textControl} = this.control
        const {single, selection} = shapeControl
        if (selection.hasLocked) {
            return
        }

        field.value = value
        const imagesOnly = field.targets ? field.targets.every(shape => shape.image) : single?.image
        if (!imagesOnly) {
            updateDefaults(key, value)
        }

        const property = styleProperties[key]
        if (property) {
            for (const shape of field.targets ?? selection.items) {
                shape[property] = value
            }

            if (key === 'shapeBorder') {
                this.scene.saveDraft()
            }
        } else if (key === 'textColor') {
            this.setTextColor(value)
        } else if (key === 'route' && single && !textControl.container) {
            single.route = value
            single.update()
        }

        this.refresh()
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
                const allowVerticalAlign = textControl.container && !textControl.container.segments
                const containers = allowVerticalAlign ? [target] : []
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

    get activeTool() {
        const {shapeControl, textControl} = this.control
        if (textControl.editing || textControl.container) {
            return 'text'
        }

        const shape = shapeControl.single
        return shape ? layerId(shape) : this.scene.tool
    }

    renderFields(props, tool) {
        const {shapeControl, textControl} = this.control
        if (shapeControl.crop) {
            return <ImageCrop control={shapeControl}/>
        }

        const {selection, actions} = props
        if (selection) {
            return (
                <>
                    <SelectionBar selection={selection} actions={actions}/>
                    {!selection.hasLocked && <section className="selection-style">{this.fields(selectionFields(selection))}</section>}
                    <SelectionTypography selection={selection} onChange={this.refresh}/>
                </>
            )
        }

        const shape = shapeControl.single
        return (
            <>
                {tool === 'image' && <ImageEdges shape={shape} onChange={this.refresh}/>}
                {this.fields(props)}
                {tool === 'image' && <ImageActions control={shapeControl} onChange={this.refresh}/>}
                {shape?.label && !textControl.container && <SelectionTypography selection={shapeControl.selection} onChange={this.refresh}/>}
            </>
        )
    }

    render(props) {
        const {selection} = props
        const tool = this.activeTool
        const title = selection ? selection.items.size + ' selected' : layers[tool]?.name
        return (
            <div className="attr-container">
                {selection && <h2 className="title" aria-live="polite">{title}</h2>}
                <div className="gen-attribute-list">
                    <form className="gen-attribute" aria-label={title} ref={node => this.form = node}
                        onSubmit={event => event.preventDefault()} onKeyDown={this.keyDown}>
                        {this.renderFields(props, tool)}
                    </form>
                </div>
            </div>
        )
    }
}
