import {createRoot} from '@inktack/gen-optimizer'

import {icon} from '../components/icons'

const historyLimit = 50
const assetIds = new WeakMap()
let nextAssetId = 0

function documentKey(board) {
    return JSON.stringify(board, (key, value) => {
        if (key === 'view') {
            return undefined
        }

        if ((key === 'file' || key === 'vertices') && value) {
            if (!assetIds.has(value)) {
                assetIds.set(value, ++nextAssetId)
            }

            return assetIds.get(value)
        }

        return value
    })
}

function navigationKey({view}) {
    return JSON.stringify(view)
}

function HistoryButtons({canUndo, canRedo, onUndo, onRedo}) {
    return (
        <>
            <button type="button" data-history="undo" data-icon="undo" title="Undo" aria-label="Undo"
                aria-keyshortcuts="Control+Z Meta+Z" disabled={!canUndo} onClick={onUndo}>{icon('undo')}</button>
            <button type="button" data-history="redo" data-icon="redo" title="Redo" aria-label="Redo"
                aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y" disabled={!canRedo} onClick={onRedo}>{icon('redo')}</button>
        </>
    )
}

export function setupHistory(scene, capture, restore, persist) {
    const root = scene.bindComponent('history', createRoot(document.querySelector('.history')))
    const past = []
    const future = []
    const undo = () => move(past, future)
    const redo = () => move(future, past)
    let current = capture()
    let key = documentKey(current)
    let editing
    let navigation
    let pendingView
    const busy = () => scene.optimizer.drawing || scene.page.viewport.pan

    function update() {
        root.render(<HistoryButtons canUndo={past.length > 0} canRedo={future.length > 0} onUndo={undo} onRedo={redo}/>)
    }

    function write(edited) {
        clearTimeout(pendingView)
        pendingView = null
        persist?.(current, edited)
    }

    function save({separate = false} = {}) {
        if (busy() && !scene.page.textControl.inputOpen) {
            return
        }

        const data = capture()
        const next = documentKey(data)
        const view = navigationKey(data)
        const edited = next !== key
        if (!edited && navigation === view) {
            return
        }

        if (edited) {
            const field = separate ? null : document.activeElement.closest('#id-text, .gen-attribute input')
            if (!field || field !== editing) {
                past.push(current)
                if (past.length > historyLimit) {
                    past.shift()
                }
            }

            editing = field
            future.length = 0
            update()
        }

        const viewOnly = !edited && navigation !== undefined
        current = data
        key = next
        navigation = view
        if (viewOnly && persist && scene.optimizer.scene) {
            // Each IndexedDB write clones every layer. Sample continuous panning and zooming.
            pendingView ??= setTimeout(() => write(false), 120)
        } else {
            write(edited)
        }
    }

    function move(from, to) {
        if (busy()) {
            return
        }

        save()
        if (!from.length) {
            return
        }

        to.push(current)
        editing = null
        restore(from.pop())
        current = capture()
        key = documentKey(current)
        navigation = navigationKey(current)
        update()
        write(true)
    }

    update()
    scene.listen(window, 'keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)
            || event.target.closest('input:not([type=radio]), textarea, select, dialog, [contenteditable]')) {
            return
        }

        const key = event.key.toLowerCase()
        if (key === 'z' || key === 'y') {
            event.preventDefault()
            if (key === 'y' || event.shiftKey) {
                redo()
            } else {
                undo()
            }
        }
    })

    scene.lifetime.signal.addEventListener('abort', () => clearTimeout(pendingView), {once: true})
    scene.listen(window, 'pagehide', event => {
        if (event.persisted) {
            save()
        }

        if (pendingView != null) {
            write(false)
        }

        if (!event.persisted) {
            scene.optimizer.destroy()
        }
    })

    scene.listen(document, 'focusout', () => {
        // Canvas pointerdown briefly blurs the same live text editor.
        if (editing?.id !== 'id-text' || !scene.page.textControl.inputOpen) {
            editing = null
        }
    })

    for (const type of ['input', 'submit', 'click', 'pointerup', 'dragend', 'keyup']) {
        scene.listen(document, type, save)
    }

    return save
}
