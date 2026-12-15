import {GenComponent} from '@inktack/gen-optimizer'

import {EyeDropper} from './eye_dropper'
import {icon} from './icons'
import {colorFamilies, pinColor, topPicks} from './palette'

import '../public/css/color_picker.css'

const hexPattern = /^#?([0-9a-f]{6})$/i
const keys = 'qwertasdfgzxcvb'
const dragType = 'application/x-inktack-color'
const margin = 8
const compactWidth = 196

function isClear(color) {
    return color === 'none' || color === 'transparent'
}

function Swatch({color, label, shortcut, pressed, choose}) {
    const rgb = parseInt(color.slice(1), 16)
    const brightness = (rgb >> 16) * .299 + (rgb >> 8 & 255) * .587 + (rgb & 255) * .114
    const dark = !isClear(color) && brightness < 150
    return (
        <button type="button" className="swatch" style={{'--ink': color, color: dark ? 'white' : '#17171b'}}
            value={color} aria-pressed={pressed} aria-label={label} title={label + ' · ' + shortcut}
            draggable="true" onDragStart={event => event.dataTransfer.setData(dragType, color)}
            onClick={choose}>{shortcut}</button>
    )
}

class ColorPicker extends GenComponent {
    get color() {
        return this.state.color ?? this.props.initial
    }

    get invalid() {
        return this.state.code != null && !hexPattern.test(this.state.code)
    }

    get families() {
        return colorFamilies(this.props.fill, this.props.paper)
    }

    get family() {
        return this.families.find(([, colors]) => colors.includes(this.color))
    }

    get shade() {
        const shades = this.family?.[1]
        if (shades?.length === 5) {
            return shades.indexOf(this.color)
        }

        return this.state.shade ?? (this.props.fill ? 1 : 4)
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
        const observer = new ResizeObserver(this.place)
        observer.observe(this.popup)
        observer.observe(this.scroller)
        this.onCleanup(() => observer.disconnect())
        this.popup.showPopover()
        this.place()
        this.field.focus({preventScroll: true})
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
        const bottom = y + view.height
        const available = menu ? x + view.width - bounds.right : bounds.left - x
        const sideWidth = Math.floor(available) - 2 * margin
        const beside = sideWidth >= compactWidth
        const above = rect.top - y
        const below = bottom - rect.bottom
        const maxHeight = beside ? view.height - 2 * margin : Math.max(above, below) - 2 * margin
        const maxWidth = beside ? sideWidth : view.width - 2 * margin
        this.popup.style.maxHeight = maxHeight + 'px'
        this.popup.style.maxWidth = maxWidth + 'px'
        const {offsetWidth: width, offsetHeight: height} = this.popup
        let left = menu ? bounds.right + margin : bounds.left - width - margin
        let top = rect.top - 16
        if (!beside) {
            left = x + (view.width - width) / 2
            top = above > below ? rect.top - height - margin : rect.bottom + margin
        }

        this.popup.style.left = left + 'px'
        this.popup.style.top = Math.max(y + margin, Math.min(top, bottom - height - margin)) + 'px'
    }

    choose = color => {
        this.setState({color, code: null, shade: this.shade, sampling: false})
        this.props.onPick(color)
    }

    pickFamily = index => {
        const [, colors] = this.families[index]
        this.choose(colors[this.shade] ?? colors[0])
    }

    typeHex = event => {
        const code = event.target.value.replace(/^#/, '')
        const match = code.match(hexPattern)
        this.setState(match ? {code, color: '#' + match[1].toLowerCase()} : {code})
    }

    sample = () => {
        this.dropper.focus({preventScroll: true})
        this.setState(({sampling}) => ({sampling: !sampling}))
    }

    stopSampling = () => this.setState({sampling: false})

    keyDown = event => {
        const history = (event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())
        if (history && event.target !== this.code && !this.state.sampling) {
            this.popup.hidePopover()
            return
        }

        event.stopPropagation()
        const shortcut = event.target !== this.code && !event.metaKey && !event.ctrlKey && !event.altKey
        if (shortcut && event.key === 'i' && !event.repeat) {
            event.preventDefault()
            this.sample()
            return
        }

        if (this.state.sampling) {
            if (event.key === 'Escape') {
                event.preventDefault()
                this.stopSampling()
            } else if (event.key === 'Tab') {
                event.preventDefault()
            }

            return
        }

        if (event.key === 'Escape' || (event.key === 'Enter' && event.target.tagName !== 'BUTTON')) {
            event.preventDefault()
            this.cancelled = event.key === 'Escape'
            if (!this.cancelled && this.invalid) {
                this.code.focus()
                return
            }

            this.popup.hidePopover()
            this.props.trigger.focus({preventScroll: true})
            return
        }

        if (!shortcut) {
            return
        }

        const direction = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5}[event.key]
        if (direction) {
            event.preventDefault()
            const grid = event.target.closest('.color-grid') ?? this.field
            const buttons = [...grid.querySelectorAll('button')]
            const selected = buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true')
            this.activate(buttons[(selected + buttons.length + direction) % buttons.length])
            return
        }

        const index = keys.indexOf(event.key)
        const shade = event.shiftKey && event.code.match(/^Digit([1-5])$/)
        if (index >= 0) {
            event.preventDefault()
            this.activate(this.field.querySelectorAll('button')[index])
        } else if (shade && this.family?.[1].length === 5) {
            event.preventDefault()
            this.activate(this.shades.querySelectorAll('button')[Number(shade[1]) - 1])
        }
    }

    activate(button) {
        button.focus()
        button.click()
    }

    toggle = event => {
        if (event.newState === 'closed') {
            const commit = this.state.code && !this.state.sampling && !this.cancelled && !this.invalid && this.props.trigger.isConnected
            this.props.onClose(commit ? this.color : null)
        }
    }

    render() {
        const [family, shades] = this.family ?? []
        const hasShades = shades?.length === 5
        const shade = this.shade
        const sampling = Boolean(this.state.sampling)
        const action = sampling ? 'Cancel picking' : 'Pick color from canvas'
        const hex = isClear(this.color) ? '' : this.color.slice(1)
        return (
            <div className="color-picker" popover="manual" role="dialog" aria-label="Custom color"
                ref={node => this.popup = node} onBeforeToggle={this.toggle} onKeyDown={this.keyDown}
                onInput={event => event.stopPropagation()} onMouseDown={event => {
                    if (!event.target.closest('input, button, label')) {
                        event.preventDefault()
                    }
                }}>
                <div tabIndex="-1" ref={node => this.field = node} className="color-grid" role="group" aria-label="Colors">
                    <span>Colors</span>
                    {this.families.map(([name, colors], index) => (
                        <Swatch key={name} label={name + ' color'} shortcut={keys[index]} pressed={family === name}
                            color={colors[shade] ?? colors[0]} choose={() => this.pickFamily(index)}/>
                    ))}
                </div>
                <div className="color-grid" role="group" aria-label="Shades" ref={node => this.shades = node}>
                    <span>Shades</span>
                    {hasShades && shades.map((color, index) => (
                        <Swatch key={color} label={'Shade ' + (index + 1)} color={color} shortcut={'⇧' + (index + 1)}
                            pressed={color === this.color} choose={() => this.choose(color)}/>
                    ))}
                    {!hasShades && <small>No shades for this color</small>}
                </div>
                <div>
                    <label htmlFor={this.props.trigger.id + '-hex'}>Hex code</label>
                    <div className="hex-input">
                        <span aria-hidden="true">#</span>
                        <input type="text" id={this.props.trigger.id + '-hex'} aria-label="Hex color" autoComplete="off"
                            spellCheck="false" maxLength="7" ref={node => this.code = node} aria-invalid={this.invalid}
                            value={this.state.code ?? hex} onInput={this.typeHex}/>
                        <button type="button" className="dropper" aria-label={action} ref={node => this.dropper = node}
                            aria-pressed={sampling} title={action + ' (I)'} onClick={this.sample}>
                            {icon('dropper')}<span>Cancel</span>
                        </button>
                    </div>
                </div>
                {sampling && <EyeDropper page={this.props.page} name={this.props.trigger.name}
                    onSelect={this.choose} onCancel={this.stopSampling}/>}
            </div>
        )
    }
}

function swatch(field) {
    if (field.mixed) {
        const [first, second] = [...field.values].map(color => isClear(color) ? 'white' : color)
        return `linear-gradient(135deg, ${first} 50%, ${second} 50%)`
    }

    return field.value === 'none' ? 'transparent' : field.value
}

function Palette({fill, value, picks, onChange, onPin}) {
    return (
        <div className="ink-palette">
            {picks.map(([label, color], index) => (
                <button key={index} type="button" title={label} value={color}
                    onDragOver={event => {
                        if (event.dataTransfer.types.includes(dragType)) {
                            event.preventDefault()
                        }
                    }}
                    onDrop={event => {
                        const color = event.dataTransfer.getData(dragType)
                        if (color && pinColor(fill, picks, index, color)) {
                            event.preventDefault()
                            onPin()
                        }
                    }}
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
        const colorName = isClear(value) ? 'None' : value.toUpperCase()
        const text = field.mixed ? 'Mixed' : colorName
        const picks = palette && topPicks(fill)
        const custom = palette && !picks.some(([, color]) => color === value)
        const labels = {shapeColor: 'Stroke', shapeFill: 'Background'}
        return (
            <div className={palette ? 'property-row paint' : 'property-row'}>
                <span>{labels[name] ?? field.label}</span>
                {custom && <span className="property-value">{text}</span>}
                {palette && <Palette key="palette" fill={fill} value={value} picks={picks} onPin={() => this.forceUpdate()} onChange={color => this.set(color)}/>}
                <button key="trigger" id={id} type="button" className="color-trigger" name={name} value={value} data-value={fieldKey}
                    ref={node => this.trigger = node} style={{'--chosen': swatch(field)}} onClick={this.state.open ? null : this.open}
                    aria-label={field.label} aria-description={text} title={palette ? 'Custom color · ' + text : null}
                    aria-haspopup="dialog" aria-expanded={this.state.open}>{!palette && text}</button>
                {this.state.open && <ColorPicker key="picker" page={this.props.page} trigger={this.trigger} initial={field.value} fill={fill} paper={!palette}
                    onPick={color => this.set(color)} onClose={this.close}/>}
            </div>
        )
    }
}
