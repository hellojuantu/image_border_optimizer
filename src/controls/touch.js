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
    let selection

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

    scene.listen(area, 'pointerdown', event => {
        if (event.pointerType !== 'touch' || event.target !== page.canvas) {
            return
        }

        if (!touches.size) {
            if (optimizer.drawing || viewport.pan || !event.isPrimary) {
                consume(event)
                return
            }

            selection = {
                items: new Set(shapeControl.selection.items),
                editingGroup: shapeControl.selection.editingGroup,
            }

            remember(event)
            return
        }

        consume(event)
        remember(event)
        page.canvas.setPointerCapture(event.pointerId)
        if (!viewport.pan?.pinch) {
            viewport.pan = {pinch: true}
            viewport.updateCursor()
            page.cancelGesture()
            optimizer.drawing = false
            if (!page.textControl.inputOpen) {
                Object.assign(shapeControl.selection, selection)
                shapeControl.showProperties()
            }
        }

        if (touches.size === 2) {
            begin()
        }
    }, true)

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

        page.setZoom(Math.round(anchor.zoom * distance / anchor.distance))
        const {view} = page.panel
        view.x = anchor.x - x * 100 / view.zoom
        view.y = anchor.y - y * 100 / view.zoom
        viewport.refresh()
    }, true)

    function reset() {
        touches.clear()
        selection = null
        anchor = null
        viewport.pan = null
        viewport.updateCursor()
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
            selection = null
        }
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        scene.listen(area, type, finish, true)
    }

    scene.listen(window, 'blur', () => {
        if (touches.size || viewport.pan) {
            optimizer.drawing = false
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
}
