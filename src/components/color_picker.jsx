import {GenComponent, useLayoutEffect, useRef, useState} from '@inktack/gen-optimizer'
import {inks} from '../config/config'
import '../public/css/color_picker.css'

const fills = {Clear: 'none', Rose: '#ffe2e1', Sand: '#ffedc1', Mint: '#d6f4e4', Sky: '#dceaff', Lilac: '#ebe2ff'}
const clamp = n => Math.max(0, Math.min(1, n))

function hsv(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
    const v = Math.max(r, g, b)
    const delta = v - Math.min(r, g, b)
    let h = 0
    if (delta) {
        const sector = v === r ? (g - b) / delta : v === g ? 2 + (b - r) / delta : 4 + (r - g) / delta
        h = (sector + 6) % 6 * 60
    }

    return {h, s: v ? delta / v : 0, v}
}

function hex({h, s, v}) {
    const channel = n => {
        const k = (n + h / 60) % 6
        const value = v * (1 - s * clamp(Math.min(k, 4 - k)))
        return Math.round(value * 255).toString(16).padStart(2, '0')
    }

    return '#' + channel(5) + channel(3) + channel(1)
}

const hexPattern = /^#?([0-9a-f]{6})$/i

class ColorPicker extends GenComponent {
    get color() {
        const {initial} = this.props
        return this.state.color ?? hsv(initial === 'none' ? '#ffffff' : initial)
    }

    get invalid() {
        return this.state.code != null && !hexPattern.test(this.state.code)
    }

    componentDidMount() {
        const {trigger} = this.props
        this.scroller = trigger.closest('.file-menu, form')
        this.listen(trigger, 'click', () => this.popup.hidePopover())
        this.listen(window, 'resize', this.place)
        this.listen(this.scroller, 'scroll', this.place)
        const dismiss = event => {
            if (!this.popup.contains(event.target) && event.target !== trigger) {
                this.popup.hidePopover()
            }
        }

        this.listen(document, 'pointerdown', dismiss, true)
        this.listen(document, 'focusin', dismiss)
        this.popup.showPopover()
        this.place()
        if (matchMedia('(pointer: coarse)').matches) {
            this.field.focus({preventScroll: true})
        } else {
            this.code.select()
        }
    }

    place = () => {
        const {trigger} = this.props
        const rect = trigger.getBoundingClientRect()
        const clip = this.scroller.getBoundingClientRect()
        if (!rect.height || rect.bottom <= clip.top || rect.top >= clip.bottom) {
            this.cancelled = true
            this.popup.hidePopover()
            return
        }

        const menu = trigger.closest('.file-menu')
        const panel = menu || trigger.closest('.attr-container')
        const bounds = panel.getBoundingClientRect()
        const {offsetWidth: width, offsetHeight: height} = this.popup
        const left = menu ? bounds.right + 12 : bounds.left - width - 12
        const fits = left >= 8 && left + width <= innerWidth - 8
        let top = rect.top
        if (!fits) {
            top = rect.top > innerHeight - rect.bottom ? rect.top - height - 6 : rect.bottom + 6
        }

        this.popup.style.left = Math.max(8, Math.min(left, innerWidth - width - 8)) + 'px'
        this.popup.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px'
    }

    pick(event) {
        const box = this.field.getBoundingClientRect()
        this.change({
            s: clamp((event.clientX - box.left) / box.width),
            v: 1 - clamp((event.clientY - box.top) / box.height),
        })
    }

    change(patch) {
        this.setState({color: {...this.color, ...patch}, code: null})
    }

    move = event => {
        const step = event.shiftKey ? 0.1 : 0.01
        const offsets = {ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}
        if (Object.hasOwn(offsets, event.key)) {
            event.preventDefault()
            const [ds, dv] = offsets[event.key]
            const {s, v} = this.color
            this.change({s: clamp(s + ds), v: clamp(v + dv)})
        }
    }

    typeHex = event => {
        const code = event.target.value
        const match = code.match(hexPattern)
        this.setState(match ? {code, color: hsv('#' + match[1])} : {code})
    }

    keyDown = event => {
        event.stopPropagation()
        if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault()
            this.cancelled = event.key === 'Escape'
            if (!this.cancelled && this.invalid) {
                this.code.focus()
                return
            }

            this.popup.hidePopover()
            this.props.trigger.focus({preventScroll: true})
        }
    }

    toggle = event => {
        if (event.newState === 'closed') {
            const commit = this.state.color && !this.cancelled && !this.invalid && this.props.trigger.isConnected
            this.props.onClose(commit ? hex(this.color) : null)
        }
    }

    render() {
        const {h, s, v} = this.color
        const value = hex(this.color)
        const style = {'--hue': h, '--s': s * 100 + '%', '--v': (1 - v) * 100 + '%'}
        return (
            <div className="color-picker" popover="manual" role="dialog" aria-label="Custom color"
                ref={node => this.popup = node} style={{'--chosen': value}} onBeforeToggle={this.toggle}
                onKeyDown={this.keyDown} onInput={event => event.stopPropagation()}
                onMouseDown={event => {
                    if (event.target === event.currentTarget) {
                        event.preventDefault()
                    }
                }}>
                <div className="color-field" tabIndex="0" role="slider" aria-label="Saturation and brightness"
                    ref={node => this.field = node} style={style} aria-valuenow={Math.round(s * 100)}
                    aria-valuetext={value} onKeyDown={this.move}
                    onPointerDown={event => {
                        this.field.setPointerCapture(event.pointerId)
                        this.pick(event)
                    }}
                    onPointerMove={event => {
                        if (this.field.hasPointerCapture(event.pointerId)) {
                            this.pick(event)
                        }
                    }}>
                    <i/>
                </div>
                <input type="range" min="0" max="359" aria-label="Hue" value={h}
                    onInput={event => this.change({h: event.target.valueAsNumber})}/>
                <label>HEX<input type="text" aria-label="Hex color" autoComplete="off" spellCheck="false"
                    maxLength="7" ref={node => this.code = node} aria-invalid={this.invalid}
                    value={this.state.code ?? value.toUpperCase()} onInput={this.typeHex}/></label>
            </div>
        )
    }
}

function swatch(field) {
    if (field.mixed) {
        const [first, second] = [...field.values].map(color => color === 'none' ? 'white' : color)
        return `linear-gradient(135deg, ${first} 50%, ${second} 50%)`
    }

    return field.value === 'none' ? 'transparent' : field.value
}

function Palette({fill, value, onChange}) {
    return (
        <div className="ink-palette">
            {Object.entries(fill ? fills : inks).map(([label, color]) => (
                <button key={label} type="button" title={label} value={color}
                    aria-label={fill ? 'Fill ' + label : label} style={{'--ink': color}}
                    aria-pressed={value === color} onClick={() => onChange(color)}/>
            ))}
        </div>
    )
}

export function QuickColors({fields, change, selectedBounds}) {
    const [showFill, setShowFill] = useState(false)
    const ink = ['shapeColor', 'textColor', 'penColor'].find(key => fields['config.' + key])
    const bar = useRef(null)
    const pressed = useRef(null)

    useLayoutEffect(() => {
        const view = window.visualViewport
        if (!view || !ink || (!selectedBounds && ink !== 'textColor')) {
            return
        }

        const node = bar.current
        const board = document.getElementById('id-canvas-area')
        let lift = 0
        const place = () => {
            const target = document.getElementById('id-text')?.getBoundingClientRect() ?? selectedBounds?.()
            if (!target || view.scale !== 1) {
                node.style.translate = ''
                node.style.visibility = ''
                lift = 0
                return
            }

            const colors = node.getBoundingClientRect()
            const base = colors.bottom + lift
            let bottom = Math.min(base, view.offsetTop + view.height - 8)
            if (target.left < colors.right && target.right > colors.left && target.top - 8 < bottom && target.bottom + 8 > bottom - colors.height) {
                bottom = target.top - 8
            }

            const top = Math.max(view.offsetTop, document.querySelector('.toolbar').getBoundingClientRect().bottom)
            lift = base - bottom
            node.style.visibility = bottom - colors.height < top ? 'hidden' : ''
            node.style.translate = lift ? '0 ' + -lift + 'px' : ''
        }

        const edits = new MutationObserver(place)
        edits.observe(document.getElementById('text-overlay'), {
            subtree: true, childList: true, characterData: true, attributeFilter: ['style'],
        })

        const size = new ResizeObserver(place)
        size.observe(node)
        place()
        board.addEventListener('viewchange', place)
        view.addEventListener('resize', place)
        view.addEventListener('scroll', place)
        return () => {
            edits.disconnect()
            size.disconnect()
            board.removeEventListener('viewchange', place)
            view.removeEventListener('resize', place)
            view.removeEventListener('scroll', place)
            node.style.translate = ''
            node.style.visibility = ''
        }
    }, [ink, selectedBounds])

    if (!ink) {
        return null
    }

    const press = event => {
        event.preventDefault()
        pressed.current = event.target
    }

    const checkPress = event => {
        if (event.detail && pressed.current !== event.target) {
            event.stopPropagation()
        }

        pressed.current = null
    }

    const hasFill = fields['config.shapeFill'] != null
    const fill = hasFill && showFill
    const name = fill ? 'shapeFill' : ink
    const field = fields['config.' + name]
    return (
        <div className="quick-colors" ref={bar} role="group" aria-label="Quick colors"
            onPointerDown={press} onPointerCancel={() => pressed.current = null} onClickCapture={checkPress}>
            {hasFill ? <>
                <button type="button" aria-pressed={!fill} onClick={() => setShowFill(false)}>Stroke</button>
                <button type="button" aria-pressed={fill} onClick={() => setShowFill(true)}>Fill</button>
            </> : <span>{field.label}</span>}
            <Palette fill={fill} value={field.mixed ? '' : field.value} onChange={color => change(name, field, color)}/>
        </div>
    )
}

export class ColorControl extends GenComponent {
    state = {open: false}

    set(value) {
        const {trigger, props} = this
        trigger.value = value
        props.onChange(value)
        trigger.dispatchEvent(new Event('input', {bubbles: true}))
    }

    close = value => {
        this.setState({open: false})
        if (value && value !== this.trigger.value) {
            this.set(value)
        }
    }

    open = () => this.setState({open: true})

    render({fieldKey, id, field}) {
        const fill = fieldKey === 'config.shapeFill'
        const name = fieldKey.split('.')[1]
        const palette = fill || ['shapeColor', 'penColor', 'textColor'].includes(name)
        const value = field.mixed ? '' : field.value
        const text = field.mixed ? 'Mixed' : value === 'none' ? 'None' : value.toUpperCase()
        const custom = palette && !Object.values(fill ? fills : inks).includes(value)
        return (
            <div className={palette ? 'property-row paint' : 'property-row'}>
                <span>{field.label}</span>
                {custom && <span className="property-value">{text}</span>}
                {palette && <Palette key="palette" fill={fill} value={value} onChange={color => this.set(color)}/>}
                <button id={id} type="button" className="color-trigger" name={name} value={value} data-value={fieldKey}
                    ref={node => this.trigger = node} style={{'--chosen': swatch(field)}} onClick={this.state.open ? null : this.open}
                    aria-label={field.label} aria-description={text} title={palette ? 'Custom color · ' + text : null}
                    aria-haspopup="dialog" aria-expanded={this.state.open}>{!palette && text}</button>
                {this.state.open && <ColorPicker trigger={this.trigger} initial={field.value} onClose={this.close}/>}
            </div>
        )
    }
}
