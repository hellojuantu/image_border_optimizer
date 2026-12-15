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
    let savedKey = key
    let editing
    let navigation
    let pendingView
    scene.hasUnsavedChanges = () => !!scene.pendingDraft || key !== savedKey
    scene.allowUnload = () => window.removeEventListener('beforeunload', warnBeforeUnload)

    function warnBeforeUnload(event) {
        event.preventDefault()
        event.returnValue = true
    }

    function syncUnloadWarning() {
        if (scene.hasUnsavedChanges()) {
            scene.listen(window, 'beforeunload', warnBeforeUnload)
        } else {
            scene.allowUnload()
        }
    }

    scene.listen(window, 'pageshow', syncUnloadWarning)

    function update() {
        const canUndo = !!editing || past.length > 0
        const canRedo = !editing && future.length > 0
        root.render(<HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo}/>)
    }

    function record(before) {
        past.push(before)
        if (past.length > historyLimit) {
            past.shift()
        }

        future.length = 0
    }

    function finishEditing() {
        if (editing) {
            record(editing.before)
            editing = null
        }
    }

    function write(edited) {
        clearTimeout(pendingView)
        pendingView = null
        const result = persist?.(current, edited)
        if (!edited) {
            return
        }

        const writing = key
        scene.pendingDraft = result
        syncUnloadWarning()
        result?.then(saved => {
            if (saved) {
                savedKey = writing
            }

            if (scene.pendingDraft === result) {
                scene.pendingDraft = null
                syncUnloadWarning()
            }
        })
    }

    function save({separate = false, viewOnly = false} = {}) {
        if (scene.optimizer.drawing && !scene.page.textControl.inputOpen) {
            return
        }

        const reuseLayers = viewOnly && current.id === scene.panel.id && !scene.page.textControl.inputOpen
        const data = reuseLayers ? {...current, view: {...scene.panel.view}} : capture()
        const next = reuseLayers ? key : documentKey(data)
        const view = navigationKey(data)
        const edited = next !== key
        if (!edited && navigation === view) {
            return
        }

        if (edited) {
            const field = separate ? null : document.activeElement.closest('#id-text, .gen-attribute input')
            if (field !== editing?.field) {
                finishEditing()
            }

            if (!field) {
                record(current)
            } else if (next === editing?.key) {
                editing = null
            } else {
                editing ??= {field, before: current, key}
            }

            update()
        }

        const navigated = !edited && navigation !== undefined
        current = data
        key = next
        navigation = view
        if (navigated && persist && scene.optimizer.scene) {
            // Each IndexedDB write clones every layer. Sample continuous panning and zooming.
            pendingView ??= setTimeout(() => write(false), 120)
        } else {
            write(edited)
        }
    }

    function move(from, to) {
        if (scene.optimizer.drawing || scene.page.viewport.pan) {
            return
        }

        save()
        finishEditing()
        if (!from.length) {
            return
        }

        to.push(current)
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
            || event.target.closest('input:not([type=radio], [type=range]), textarea, select, dialog, [contenteditable]')) {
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
        if (editing?.field.id !== 'id-text' || !scene.page.textControl.inputOpen) {
            finishEditing()
        }
    })

    scene.listen(document, 'change', event => {
        if (event.target.type === 'range' && editing?.field === event.target) {
            finishEditing()
        }
    })

    for (const type of ['input', 'submit', 'click', 'pointerup', 'dragend', 'keyup']) {
        scene.listen(document, type, save)
    }

    return save
}
