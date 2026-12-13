import '../public/css/context_menu.css'

export function showLayerMenu(control, trigger, x, y) {
    const {selection} = control
    const menu = document.createElement('div')
    menu.className = 'layer-menu'
    menu.setAttribute('role', 'menu')
    menu.setAttribute('aria-label', 'Layer actions')
    const listeners = new AbortController()
    const {signal} = listeners
    const close = () => {
        listeners.abort()
        menu.remove()
    }

    const mac = /Mac|iPad|iPhone/.test(navigator.platform)

    function item(label, run, shortcut, disabled = false) {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute('role', 'menuitem')
        button.tabIndex = -1
        button.disabled = disabled
        button.textContent = label
        if (shortcut) {
            const key = document.createElement('kbd')
            key.setAttribute('aria-hidden', 'true')
            key.textContent = shortcut
            button.append(key)
        }

        button.onclick = () => {
            close()
            trigger.focus({preventScroll: true})
            run()
        }

        menu.append(button)
        return button
    }

    const lockKey = mac ? '⇧⌘L' : 'Ctrl+Shift+L'
    let remove
    if (selection.hasLocked) {
        item('Unlock', () => control.toggleLock(), lockKey)
    } else {
        item('Duplicate', () => control.duplicateSelection(), mac ? '⌘D' : 'Ctrl+D')
        if (selection.canGroup) {
            item('Group', () => control.changeGrouping(true), mac ? '⌘G' : 'Ctrl+G')
        }

        if (selection.canUngroup) {
            item('Ungroup', () => control.changeGrouping(false), mac ? '⇧⌘G' : 'Ctrl+Shift+G')
        }

        item('Lock', () => control.toggleLock(), lockKey)
        item('Move up', () => control.moveSelection(-1), null, !control.canMoveSelection(-1))
        item('Move down', () => control.moveSelection(1), null, !control.canMoveSelection(1))
        menu.append(document.createElement('hr'))
        remove = item('Delete', () => control.deleteSelection(), mac ? '⌫' : 'Del')
    }

    document.body.append(menu)
    menu.style.left = Math.max(6, Math.min(x, innerWidth - menu.offsetWidth - 6)) + 'px'
    menu.style.top = Math.max(6, Math.min(y, innerHeight - menu.offsetHeight - 6)) + 'px'
    const buttons = Array.from(menu.querySelectorAll('button:enabled'))
    buttons[0].focus({preventScroll: true})
    menu.oncontextmenu = event => event.preventDefault()
    menu.onkeydown = event => {
        if ((event.metaKey || event.ctrlKey) && ['a', 'd', 'g', 'l', 'z', 'y'].includes(event.key.toLowerCase())) {
            close()
            return
        }

        event.stopPropagation()
        const i = buttons.indexOf(event.target)
        const targets = {ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: buttons.length - 1}
        if (Object.hasOwn(targets, event.key)) {
            event.preventDefault()
            buttons[(targets[event.key] + buttons.length) % buttons.length].focus()
        } else if (event.key === 'Escape' || event.key === 'Tab') {
            close()
            trigger.focus({preventScroll: true})
            if (event.key === 'Escape') {
                event.preventDefault()
            }
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            remove?.click()
        }
    }

    const outside = event => {
        if (!menu.contains(event.target)) {
            close()
        }
    }

    document.addEventListener('pointerdown', outside, {signal, capture: true})
    document.addEventListener('focusin', outside, {signal})
    window.addEventListener('blur', close, {signal})
    window.addEventListener('resize', close, {signal})
    window.addEventListener('wheel', outside, {signal, capture: true, passive: true})
    return close
}
