import {GenComponent} from '@inktack/gen-optimizer'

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
        let sector
        if (v === r) {
            sector = (g - b) / delta
        } else if (v === g) {
            sector = 2 + (b - r) / delta
        } else {
            sector = 4 + (r - g) / delta
        }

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
        if (window.visualViewport) {
            const reposition = () => {
                trigger.scrollIntoView({block: 'nearest', inline: 'nearest'})
                this.place()
                if (document.activeElement === this.code) {
                    this.popup.scrollTop = this.popup.scrollHeight
                }
            }

            this.listen(window.visualViewport, 'resize', reposition)
            this.listen(window.visualViewport, 'scroll', reposition)
        }

        const dismiss = event => {
            if (!this.popup.contains(event.target) && event.target !== trigger) {
                this.popup.hidePopover()
            }
        }

        this.listen(document, 'pointerdown', dismiss, {capture: true})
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
        const view = window.visualViewport ?? {offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight}
        const {offsetLeft: x, offsetTop: y} = view
        const right = x + view.width
        const bottom = y + view.height
        this.popup.style.maxHeight = view.height - 16 + 'px'
        this.popup.style.maxWidth = view.width - 16 + 'px'
        const {offsetWidth: width, offsetHeight: height} = this.popup
        const left = menu ? bounds.right + 12 : bounds.left - width - 12
        const fits = left >= x + 8 && left + width <= right - 8
        let top = rect.top
        if (!fits) {
            const spaceAbove = rect.top - y
            const spaceBelow = bottom - rect.bottom
            top = spaceAbove > spaceBelow ? rect.top - height - 6 : rect.bottom + 6
        }

        this.popup.style.left = Math.max(x + 8, Math.min(left, right - width - 8)) + 'px'
        this.popup.style.top = Math.max(y + 8, Math.min(top, bottom - height - 8)) + 'px'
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
        const colorName = value === 'none' ? 'None' : value.toUpperCase()
        const text = field.mixed ? 'Mixed' : colorName
        const custom = palette && !Object.values(fill ? fills : inks).includes(value)
        return (
            <div className={palette ? 'property-row paint' : 'property-row'}>
                <span>{field.label}</span>
                {custom && <span className="property-value">{text}</span>}
                {palette && <Palette key="palette" fill={fill} value={value} onChange={color => this.set(color)}/>}
                <button key="trigger" id={id} type="button" className="color-trigger" name={name} value={value} data-value={fieldKey}
                    ref={node => this.trigger = node} style={{'--chosen': swatch(field)}} onClick={this.state.open ? null : this.open}
                    aria-label={field.label} aria-description={text} title={palette ? 'Custom color · ' + text : null}
                    aria-haspopup="dialog" aria-expanded={this.state.open}>{!palette && text}</button>
                {this.state.open && <ColorPicker trigger={this.trigger} initial={field.value} onClose={this.close}/>}
            </div>
        )
    }
}
