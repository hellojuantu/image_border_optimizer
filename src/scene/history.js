const historyLimit = 50
const assetIds = new WeakMap()
let nextAssetId = 0

function documentKey({panels}) {
    return JSON.stringify(panels, (key, value) => {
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

function navigationKey({index, panels}) {
    return JSON.stringify([index, panels.map(panel => panel.view)])
}

export function setupHistory(scene, capture, restore, persist) {
    const undo = document.querySelector('[data-history="undo"]')
    const redo = document.querySelector('[data-history="redo"]')
    const past = []
    const future = []
    let current = capture()
    let key = documentKey(current)
    let editing
    let navigation
    const busy = () => scene.optimizer.drawing || scene.page.exporting || scene.page.viewport?.pan

    function update() {
        undo.disabled = !past.length
        redo.disabled = !future.length
    }

    function save() {
        if (busy()) {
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
            const field = document.activeElement.closest('#id-text, .gen-attribute input, .canvas-hw input')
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

        current = data
        key = next
        navigation = view
        persist?.(data, edited)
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
        persist?.(current, true)
    }

    scene.listen(undo, 'click', () => move(past, future))
    scene.listen(redo, 'click', () => move(future, past))
    scene.listen(window, 'keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)
            || event.target.closest('input, textarea, select, dialog, [contenteditable]')) {
            return
        }

        const key = event.key.toLowerCase()
        if (key === 'z' || key === 'y') {
            event.preventDefault()
            if (key === 'y' || event.shiftKey) {
                move(future, past)
            } else {
                move(past, future)
            }
        }
    })

    scene.saveDraft = save
    scene.listen(window, 'pagehide', event => {
        if (event.persisted) {
            save()
        } else {
            scene.optimizer.destroy()
        }
    })

    scene.listen(document, 'focusout', () => {
        editing = null
    })

    for (const type of ['input', 'submit', 'click', 'pointerup', 'dragend', 'keyup']) {
        scene.listen(document, type, save)
    }
}
