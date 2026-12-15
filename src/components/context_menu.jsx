import {element} from '@inktack/gen-optimizer'

import {isFindShortcut, layerCommands, layerShortcut, shortcutLabel} from '../controls/shortcuts'

import '../public/css/context_menu.css'

const menuLayerCommands = layerCommands.toSorted((a, b) => a.toEdge - b.toEdge)

export function showContextMenu(page, trigger, x, y, position) {
    const {shapeControl: control, clipboard} = page
    const {selection} = control
    const listeners = new AbortController()
    const {signal} = listeners
    const close = () => {
        listeners.abort()
        menu.remove()
    }

    const dismiss = () => {
        close()
        trigger.focus({preventScroll: true})
    }

    const openedSelection = Array.from(selection.items)
    const selected = openedSelection.length > 0
    const run = action => {
        if (signal.aborted) {
            return
        }

        if (openedSelection.length !== selection.items.size || !openedSelection.every(shape => selection.items.has(shape))) {
            close()
            return
        }

        dismiss()
        action()
    }

    function MenuItem({label, action, shortcut, disabled, danger}) {
        return (
            <button type="button" role="menuitem" tabIndex={-1} disabled={disabled}
                className={danger ? 'danger' : null} onClick={() => run(action)}>
                {label}
                {shortcut && <kbd aria-hidden="true">{shortcutLabel(shortcut)}</kbd>}
            </button>
        )
    }

    const remove = () => control.deleteSelection()
    function navigate(event) {
        if (page.boardFiles.shortcut(event) || isFindShortcut(event) || (selected && !selection.hasLocked && layerShortcut(event))) {
            dismiss()
            return
        }

        if ((event.metaKey || event.ctrlKey) && (['a', 'd', 'g', 'l', 'z', 'y'].includes(event.key.toLowerCase())
            || ['KeyC', 'KeyV', 'KeyX'].includes(event.code))) {
            dismiss()
            return
        }

        event.stopPropagation()
        const i = buttons.indexOf(event.target)
        const targets = {ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: buttons.length - 1}
        if (Object.hasOwn(targets, event.key)) {
            event.preventDefault()
            buttons[(targets[event.key] + buttons.length) % buttons.length].focus()
        } else if (event.key === 'Escape' || event.key === 'Tab') {
            dismiss()
            if (event.key === 'Escape') {
                event.preventDefault()
            }
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault()
            if (selected && !selection.hasLocked) {
                run(remove)
            }
        }
    }

    function layerActions() {
        if (selection.hasLocked) {
            return <MenuItem label="Unlock" action={() => control.toggleLock()} shortcut="lock"/>
        }

        return (
            <>
                <MenuItem label="Duplicate" action={() => control.duplicateSelection()} shortcut="duplicate"/>
                {selection.canGroup && <MenuItem label="Group" action={() => control.changeGrouping(true)} shortcut="group"/>}
                {selection.canUngroup && <MenuItem label="Ungroup" action={() => control.changeGrouping(false)} shortcut="ungroup"/>}
                <MenuItem label="Lock" action={() => control.toggleLock()} shortcut="lock"/>
                <hr/>
                {menuLayerCommands.map(command => (
                    <MenuItem key={command.symbol} label={command.name} shortcut={command.symbol}
                        action={() => control.moveSelection(command)}/>
                ))}
                <hr/>
                <MenuItem label="Export selection…" action={page.boardFiles.exportImage} shortcut="exportImage"/>
                <MenuItem label="Copy style" action={clipboard.copyStyle} shortcut="copyStyle"/>
                <MenuItem label="Paste style" action={clipboard.pasteStyle} shortcut="pasteStyle" disabled={!clipboard.hasStyle}/>
                <hr/>
                <MenuItem label="Delete" action={remove} shortcut="delete" danger/>
            </>
        )
    }

    function boardActions() {
        const {grid} = page.panel.paper
        return (
            <>
                {clipboard.hasLayers && <MenuItem label="Paste copied layers" action={() => clipboard.pasteLayers(position)}/>}
                <MenuItem label={clipboard.hasLayers ? 'Paste from clipboard' : 'Paste'} action={() => clipboard.paste(position)}
                    shortcut="paste" disabled={!navigator.clipboard?.read}/>
                <MenuItem label="Select all" action={() => control.selectAll()} shortcut="selectAll"
                    disabled={!control.shapes.some(shape => !shape.locked)}/>
                <hr/>
                <MenuItem label={grid ? 'Hide grid' : 'Show grid'} action={() => page.setPaper('grid', !grid)}/>
            </>
        )
    }

    const menu = element(
        <div className="layer-menu" role="menu" aria-label={selected ? 'Layer actions' : 'Canvas actions'}
            onContextMenu={event => event.preventDefault()} onKeyDown={navigate}>
            {selected ? layerActions() : boardActions()}
        </div>
    )

    document.body.append(menu)
    const view = window.visualViewport
    const left = (view?.offsetLeft ?? 0) + 6
    const top = (view?.offsetTop ?? 0) + 6
    const width = (view?.width ?? innerWidth) - 12
    const height = (view?.height ?? innerHeight) - 12
    menu.style.maxWidth = width + 'px'
    menu.style.maxHeight = height + 'px'
    menu.style.left = Math.max(left, Math.min(x, left + width - menu.offsetWidth)) + 'px'
    menu.style.top = Math.max(top, Math.min(y, top + height - menu.offsetHeight)) + 'px'
    const buttons = Array.from(menu.querySelectorAll('button:enabled'))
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
    view?.addEventListener('resize', close, {signal})
    view?.addEventListener('scroll', close, {signal})
    window.addEventListener('wheel', outside, {signal, capture: true, passive: true})
    return close
}
