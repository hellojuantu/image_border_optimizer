import '../public/css/choice.css'

let serial = 0

function place(list, button) {
    const rect = button.getBoundingClientRect()
    const above = rect.top - 10
    const below = innerHeight - rect.bottom - 10
    list.style.minWidth = Math.min(innerWidth - 12, rect.width) + 'px'
    list.style.maxHeight = ''
    const flip = list.offsetHeight > below && above > below
    list.style.maxHeight = Math.max(0, flip ? above : below) + 'px'
    list.style.left = Math.max(6, Math.min(rect.left, innerWidth - list.offsetWidth - 6)) + 'px'
    list.style.top = (flip ? rect.top - list.offsetHeight - 4 : rect.bottom + 4) + 'px'
}

export function createChoice({label, name, options, value, onChange, placeholder}) {
    const root = document.createElement('div')
    root.className = 'choice'
    root.innerHTML = `
        <button type="button" class="gen-input choice-trigger" role="combobox" aria-expanded="false" aria-haspopup="listbox">
            <span></span>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
        </button>
        <input type="hidden">
        <div class="choice-list" role="listbox" popover="manual"></div>`

    const [button, input, list] = root.children
    input.name = name
    list.id = 'choice-list-' + ++serial
    button.setAttribute('aria-label', label)
    button.setAttribute('aria-controls', list.id)
    list.setAttribute('aria-label', label + ' options')
    let active
    let listeners

    function highlight(index) {
        if (list.children[index] === active) {
            return
        }

        active?.classList.remove('active')
        active = list.children[index]
        active.classList.add('active')
        button.setAttribute('aria-activedescendant', active.id)
        active.scrollIntoView({block: 'nearest'})
    }

    function close() {
        if (list.isConnected) {
            list.hidePopover()
        } else if (listeners) {
            reset()
        }
    }

    function reset() {
        listeners.abort()
        listeners = null
        button.setAttribute('aria-expanded', 'false')
        button.removeAttribute('aria-activedescendant')
        active?.classList.remove('active')
        active = null
    }

    function open() {
        button.focus({preventScroll: true})
        list.showPopover()
        button.setAttribute('aria-expanded', 'true')
        place(list, button)
        highlight(Math.max(selected, 0))
        listeners = new AbortController()
        const {signal} = listeners
        list.addEventListener('beforetoggle', reset, {signal})
        document.addEventListener('pointerdown', event => {
            if (!root.contains(event.target)) {
                close()
            }
        }, {signal, capture: true})

        window.addEventListener('resize', close, {signal})
        window.addEventListener('blur', close, {signal})
        document.addEventListener('scroll', event => {
            if (event.target instanceof Element && event.target.contains(button)) {
                const bounds = event.target.getBoundingClientRect()
                const rect = button.getBoundingClientRect()
                if (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1) {
                    close()
                } else {
                    place(list, button)
                }
            }
        }, {signal, capture: true})
    }

    function select(index) {
        selected = index
        button.value = input.value = options[index]?.[0] ?? ''
        button.firstElementChild.textContent = options[index]?.[1] ?? placeholder
        items.forEach((item, i) => item.setAttribute('aria-selected', String(i === index)))
    }

    function commit(index) {
        close()
        if (index === selected) {
            return
        }

        select(index)
        input.dispatchEvent(new Event('input', {bubbles: true}))
        input.dispatchEvent(new Event('change', {bubbles: true}))
        onChange?.(input.value)
    }

    const items = options.map(([id, text], index) => {
        const item = document.createElement('div')
        item.id = list.id + '-' + index
        item.dataset.value = id
        item.setAttribute('role', 'option')
        item.textContent = text
        item.onpointermove = () => highlight(index)
        item.onclick = () => commit(index)
        list.append(item)
        return item
    })

    let selected
    const initial = options.findIndex(([id]) => id === String(value))
    select(initial < 0 && !placeholder ? 0 : initial)
    list.onmousedown = event => event.preventDefault()
    button.onblur = close
    button.onclick = event => {
        event.stopPropagation()
        if (listeners) {
            close()
        } else {
            open()
        }
    }

    button.onkeydown = event => {
        const {key} = event
        if (listeners) {
            event.stopPropagation()
            if (key === 'Escape' || key === 'Tab') {
                if (key === 'Escape') {
                    event.preventDefault()
                }

                close()
                return
            }
        }

        if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' '].includes(key)) {
            return
        }

        event.preventDefault()
        event.stopPropagation()
        const confirm = key === 'Enter' || key === ' '
        if (!listeners) {
            open()
            if (confirm || (selected < 0 && key === 'ArrowDown')) {
                return
            }
        } else if (confirm) {
            commit(items.indexOf(active))
            return
        }

        const index = items.indexOf(active)
        const next = {ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: items.length - 1}
        highlight(Math.max(0, Math.min(items.length - 1, next[key])))
    }

    return root
}
