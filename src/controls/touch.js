import {config} from '../config/config'

function measure(touches, area) {
    const [first, second] = touches.values()
    const rect = area.getBoundingClientRect()
    return {
        x: (first.x + second.x) / 2 - rect.left,
        y: (first.y + second.y) / 2 - rect.top,
        distance: Math.hypot(first.x - second.x, first.y - second.y),
    }
}

export function bindTouch(viewport) {
    const {area, page} = viewport
    const {optimizer, shapeControl, scene} = page
    const touches = new Map()
    let anchor
    let beforeTouch

    function remember(event) {
        touches.set(event.pointerId, {x: event.clientX, y: event.clientY})
    }

    function begin() {
        const {x, y, distance} = measure(touches, area)
        const zoom = config.zoom.value
        const {view} = page.panel
        anchor = {x: view.x + x * 100 / zoom, y: view.y + y * 100 / zoom, zoom, distance}
    }

    function consume(event) {
        event.preventDefault()
        event.stopImmediatePropagation()
    }

    function restoreSelection() {
        const previous = beforeTouch
        beforeTouch = null
        // A one-finger pan leaves selection edits made with the keyboard intact.
        if (!previous || !optimizer.drawing || page.textControl.inputOpen) {
            return
        }

        const {items, editingGroup} = previous
        const {shapes, selection} = shapeControl
        selection.items = new Set(shapes.filter(shape => items.has(shape) && !shape.isDeleted()))
        selection.editingGroup = editingGroup
        if (editingGroup && !shapes.some(shape => selection.contains(shape) && !shape.isDeleted())) {
            selection.editingGroup = null
        }

        shapeControl.showProperties()
    }

    scene.listen(area, 'pointerdown', event => {
        if (event.target !== page.canvas) {
            return
        }

        if (event.pointerType === 'pen' && event.isPrimary && event.button === 0 && touches.size === 1 && !viewport.pan) {
            page.cancelGesture()
        }

        if (event.pointerType !== 'touch') {
            return
        }

        if (!touches.size) {
            if (optimizer.drawing || viewport.pan || !event.isPrimary) {
                consume(event)
                return
            }

            if (scene.tool === 'select' && !page.textControl.inputOpen) {
                const {items, editingGroup} = shapeControl.selection
                beforeTouch = {items: new Set(items), editingGroup}
            }

            remember(event)
            return
        }

        consume(event)
        remember(event)
        page.canvas.setPointerCapture(event.pointerId)
        if (!viewport.pan?.pinch) {
            viewport.pan = {pinch: true, restoreWelcome: viewport.pan?.restoreWelcome}
            viewport.updateCursor()
            page.cancelGesture('pinch')
            scene.saveDraft?.()
        }

        if (touches.size === 2) {
            begin()
        }
    }, {capture: true})

    scene.listen(area, 'pointermove', event => {
        if (!touches.has(event.pointerId)) {
            return
        }

        remember(event)
        if (!viewport.pan?.pinch) {
            return
        }

        consume(event)
        if (touches.size !== 2) {
            return
        }

        const {x, y, distance} = measure(touches, area)
        if (!anchor.distance) {
            begin()
            return
        }

        page.setZoom(Math.round(anchor.zoom * distance / anchor.distance), {viewOnly: true})
        const {view} = page.panel
        view.x = anchor.x - x * 100 / view.zoom
        view.y = anchor.y - y * 100 / view.zoom
        viewport.refresh({viewOnly: true})
    }, {capture: true})

    function reset() {
        touches.clear()
        beforeTouch = null
        anchor = null
        viewport.endPan()
        optimizer.requestDraw()
    }

    function finish(event) {
        if (!touches.delete(event.pointerId)) {
            return
        }

        if (viewport.pan?.pinch) {
            consume(event)
            if (touches.size === 2) {
                begin()
            } else if (!touches.size) {
                reset()
            }
        } else {
            if (event.type !== 'pointerup') {
                page.cancelGesture()
            }

            beforeTouch = null
        }
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        scene.listen(area, type, finish, {capture: true})
    }

    scene.listen(window, 'blur', () => {
        if (viewport.pan) {
            reset()
        }
    })

    scene.lifetime.signal.addEventListener('abort', () => {
        for (const id of touches.keys()) {
            for (const target of [area, page.canvas]) {
                if (target.hasPointerCapture(id)) {
                    target.releasePointerCapture(id)
                }
            }
        }
    }, {once: true})

    return function cancelSingleTouch() {
        restoreSelection()
        if (touches.size !== 1 || viewport.pan) {
            return
        }

        const [id] = touches.keys()
        touches.clear()
        if (page.canvas.hasPointerCapture(id)) {
            page.canvas.releasePointerCapture(id)
        }
    }
}
