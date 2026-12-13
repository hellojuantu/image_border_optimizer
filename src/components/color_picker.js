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

function picker(trigger, set, initial) {
    const popup = document.createElement('div')
    popup.className = 'color-picker'
    popup.popover = 'auto'
    popup.setAttribute('role', 'dialog')
    popup.setAttribute('aria-label', 'Custom color')
    popup.innerHTML = `
        <div class="color-field" tabindex="0" role="slider" aria-label="Saturation and brightness"><i></i></div>
        <input type="range" min="0" max="359" aria-label="Hue">
        <label>HEX<input type="text" aria-label="Hex color" autocomplete="off" spellcheck="false" maxlength="7"></label>`

    const field = popup.querySelector('.color-field')
    const [hue, code] = popup.querySelectorAll('input')
    let value = initial === 'none' ? '#ffffff' : initial
    let state = hsv(value)
    let cancelled = false
    let dirty = false
    function refresh(editingHex = false) {
        field.style.setProperty('--hue', state.h)
        field.style.setProperty('--s', state.s * 100 + '%')
        field.style.setProperty('--v', (1 - state.v) * 100 + '%')
        field.setAttribute('aria-valuenow', Math.round(state.s * 100))
        field.setAttribute('aria-valuetext', value)
        hue.value = state.h
        popup.style.setProperty('--chosen', value)
        if (!editingHex) {
            code.value = value.toUpperCase()
        }
    }

    function change() {
        dirty = true
        code.removeAttribute('aria-invalid')
        value = hex(state)
        refresh()
    }

    hue.oninput = () => {
        state.h = hue.valueAsNumber
        change()
    }

    function pick(event) {
        const box = field.getBoundingClientRect()
        state.s = clamp((event.clientX - box.left) / box.width)
        state.v = 1 - clamp((event.clientY - box.top) / box.height)
        change()
    }

    field.onpointerdown = event => {
        field.setPointerCapture(event.pointerId)
        pick(event)
    }

    field.onpointermove = event => {
        if (field.hasPointerCapture(event.pointerId)) {
            pick(event)
        }
    }

    field.onkeydown = event => {
        const step = event.shiftKey ? 0.1 : 0.01
        const offsets = {ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}
        if (Object.hasOwn(offsets, event.key)) {
            event.preventDefault()
            const [ds, dv] = offsets[event.key]
            state.s = clamp(state.s + ds)
            state.v = clamp(state.v + dv)
            change()
        }
    }

    code.oninput = () => {
        const match = code.value.match(/^#?([0-9a-f]{6})$/i)
        code.setAttribute('aria-invalid', String(!match))
        if (match) {
            dirty = true
            value = '#' + match[1].toLowerCase()
            state = hsv(value)
            refresh(true)
        }
    }

    popup.onkeydown = event => {
        event.stopPropagation()
        if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault()
            cancelled = event.key === 'Escape'
            if (!cancelled && code.getAttribute('aria-invalid') === 'true') {
                code.focus()
                return
            }

            popup.hidePopover()
            trigger.focus({preventScroll: true})
        }
    }

    popup.addEventListener('beforetoggle', event => {
        if (event.newState === 'closed') {
            if (dirty && !cancelled && code.getAttribute('aria-invalid') !== 'true' && trigger.isConnected && value !== trigger.value) {
                set(value)
            }

            trigger.setAttribute('aria-expanded', 'false')
            listeners.abort()
            queueMicrotask(() => popup.remove())
        }
    })

    const listeners = new AbortController()
    const menu = trigger.closest('.file-menu')
    const panel = menu || trigger.closest('.attr-container')
    const place = () => {
        if (!trigger.getClientRects().length) {
            cancelled = true
            popup.hidePopover()
            return
        }

        const rect = trigger.getBoundingClientRect()
        const bounds = panel.getBoundingClientRect()
        const left = menu ? bounds.right + 12 : bounds.left - popup.offsetWidth - 12
        const fits = left >= 8 && left + popup.offsetWidth <= innerWidth - 8
        let top = rect.top
        if (!fits) {
            top = rect.top > innerHeight - rect.bottom ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6
        }

        popup.style.left = Math.max(8, Math.min(left, innerWidth - popup.offsetWidth - 8)) + 'px'
        popup.style.top = Math.max(8, Math.min(top, innerHeight - popup.offsetHeight - 8)) + 'px'
    }

    window.addEventListener('resize', place, {signal: listeners.signal})
    const scroller = menu || trigger.closest('form')
    scroller.addEventListener('scroll', place, {signal: listeners.signal})
    const dismiss = event => {
        if (!popup.contains(event.target) && event.target !== trigger) {
            popup.hidePopover()
        }
    }

    document.addEventListener('pointerdown', dismiss, {signal: listeners.signal, capture: true})
    document.addEventListener('focusin', dismiss, {signal: listeners.signal})
    if (menu) {
        trigger.after(popup)
    } else {
        document.body.append(popup)
    }

    refresh()
    popup.showPopover()
    trigger.setAttribute('aria-expanded', 'true')
    place()
    if (matchMedia('(pointer: coarse)').matches) {
        field.focus({preventScroll: true})
    } else {
        code.select()
    }
}

export function colorControl(key, field, row, form, id) {
    const fill = key === 'config.shapeFill'
    const trigger = document.createElement('button')
    trigger.type = 'button'
    trigger.className = 'color-trigger'
    trigger.id = id
    trigger.setAttribute('aria-label', field.label)
    trigger.setAttribute('aria-haspopup', 'dialog')
    trigger.setAttribute('aria-expanded', 'false')
    const palette = document.createElement('div')
    palette.className = 'ink-palette'
    function set(value, emit = true) {
        trigger.value = value
        trigger.removeAttribute('aria-description')
        trigger.style.setProperty('--chosen', value === 'none' ? 'transparent' : value)
        trigger.textContent = value === 'none' ? 'None' : value.toUpperCase()
        for (const button of palette.children) {
            button.setAttribute('aria-pressed', String(value === button.value))
        }

        if (emit) {
            trigger.dispatchEvent(new Event('input', {bubbles: true}))
        }
    }

    trigger.dataset.value = key
    trigger.name = key.split('.')[1]
    let closing = false
    trigger.onpointerdown = () => {
        closing = trigger.getAttribute('aria-expanded') === 'true'
    }

    trigger.onclick = event => {
        if (!closing || !event.detail) {
            picker(trigger, set, trigger.value || field.value)
        }

        closing = false
    }

    row.append(trigger)
    if (fill || ['shapeColor', 'penColor', 'textColor'].includes(trigger.name)) {
        for (const [label, value] of Object.entries(fill ? fills : inks)) {
            const button = document.createElement('button')
            button.type = 'button'
            button.title = label
            button.value = value
            button.setAttribute('aria-label', fill ? 'Fill ' + label : label)
            button.style.setProperty('--ink', value)
            button.onclick = () => set(value)
            palette.append(button)
        }

        form.append(palette)
    }

    if (field.mixed) {
        set('', false)
        const [first, second] = [...field.values].map(color => color === 'none' ? 'white' : color)
        trigger.style.setProperty('--chosen', `linear-gradient(135deg, ${first} 50%, ${second} 50%)`)
        trigger.textContent = 'Mixed'
        trigger.setAttribute('aria-description', 'Mixed')
    } else {
        set(field.value, false)
    }
}
