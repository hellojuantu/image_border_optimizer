import {element} from '@inktack/gen-optimizer'
import '../public/css/context_menu.css'

export function showLayerMenu(control, trigger, x, y) {
    const {selection} = control
    const listeners = new AbortController()
    const {signal} = listeners
    const close = () => {
        listeners.abort()
        menu.remove()
    }

    const mac = /Mac|iPad|iPhone/.test(navigator.platform)
    const lockKey = mac ? '⇧⌘L' : 'Ctrl+Shift+L'
    const run = action => {
        if (signal.aborted) {
            return
        }

        close()
        trigger.focus({preventScroll: true})
        action()
    }

    function MenuItem({label, action, shortcut}) {
        return (
            <button type="button" role="menuitem" tabIndex={-1} onClick={() => run(action)}>
                {label}
                {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
            </button>
        )
    }

    const remove = () => control.deleteSelection()
    function navigate(event) {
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
            if (!selection.hasLocked) {
                run(remove)
            }
        }
    }

    const menu = element(
        <div className="layer-menu" role="menu" aria-label="Layer actions"
            onContextMenu={event => event.preventDefault()} onKeyDown={navigate}>
            {selection.hasLocked ? (
                <MenuItem label="Unlock" action={() => control.toggleLock()} shortcut={lockKey}/>
            ) : <>
                <MenuItem label="Duplicate" action={() => control.duplicateSelection()} shortcut={mac ? '⌘D' : 'Ctrl+D'}/>
                {selection.canGroup && <MenuItem label="Group" action={() => control.changeGrouping(true)} shortcut={mac ? '⌘G' : 'Ctrl+G'}/>}
                {selection.canUngroup && <MenuItem label="Ungroup" action={() => control.changeGrouping(false)} shortcut={mac ? '⇧⌘G' : 'Ctrl+Shift+G'}/>}
                <MenuItem label="Lock" action={() => control.toggleLock()} shortcut={lockKey}/>
                {control.canMoveSelection(-1) && <MenuItem label="Move up" action={() => control.moveSelection(-1)}/>}
                {control.canMoveSelection(1) && <MenuItem label="Move down" action={() => control.moveSelection(1)}/>}
                <hr/>
                <MenuItem label="Delete" action={remove} shortcut={mac ? '⌫' : 'Del'}/>
            </>}
        </div>
    )

    document.body.append(menu)
    menu.style.left = Math.max(6, Math.min(x, innerWidth - menu.offsetWidth - 6)) + 'px'
    menu.style.top = Math.max(6, Math.min(y, innerHeight - menu.offsetHeight - 6)) + 'px'
    const buttons = Array.from(menu.querySelectorAll('button'))
    buttons[0].focus({preventScroll: true})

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
