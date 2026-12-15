import {GenComponent} from '@inktack/gen-optimizer'

import {showContextMenu} from './context_menu'
import {layerName} from '../scene/layers'

export default class CanvasObjects extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.list = document.querySelector('.canvas-objects')
    }

    mount() {
        return super.mount(this.list)
    }

    componentDidMount() {
        const {canvas, canvasArea, shapeControl} = this.control
        let sampling = false
        this.listen(window, 'pointerdown', event => {
            sampling = event.button === 2 && canvasArea.contains(event.target) && event.target.classList.contains('eye-dropper')
        }, {capture: true})

        this.listen(canvasArea, 'contextmenu', event => {
            if (sampling && event.button === 2 && event.target === canvas) {
                sampling = false
                event.preventDefault()
                return
            }

            // Panning captures the pointer on the area instead of the canvas.
            if (event.target === canvas || (event.target === canvasArea && this.control.viewport.pan)) {
                this.openMenu(event, null, canvas)
            }
        }, {capture: true})

        this.listen(document, 'keydown', event => {
            if (event.target !== canvas && event.target !== document.body) {
                return
            }

            this.openMenu(event, shapeControl.selection.items.values().next().value, canvas)
        })

        this.listen(this.list, 'keydown', event => {
            const {target, key} = event
            if (key === 'ArrowDown' || key === 'ArrowUp') {
                event.preventDefault()
                event.stopPropagation()
                const next = key === 'ArrowDown' ? target.nextElementSibling : target.previousElementSibling
                next?.focus({preventScroll: true})
            }
        })

        this.onCleanup(() => {
            this.closeMenu?.()
            canvas.removeAttribute('aria-haspopup')
        })
    }

    openMenu(event, shape, trigger) {
        const keyboard = event.type === 'keydown'
        if (keyboard && event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) {
            return
        }

        event.preventDefault()
        const {shapeControl, optimizer, viewport} = this.control
        if (optimizer.drawing || viewport.pan) {
            return
        }

        const cropping = !!shapeControl.crop
        if (cropping) {
            shapeControl.finishCrop(true)
        }

        const point = keyboard ? null : this.scene.coordinates(event)
        if (point) {
            shape = shapeControl.selectionTarget(point.x, point.y, {preferSelected: !cropping})
        }

        if (shape?.isDeleted()) {
            return
        }

        if (shape) {
            if (!this.select(shape, {preserve: true})) {
                return
            }

            if (!trigger.isConnected) {
                trigger = this.control.canvas
            }
        } else if (this.control.textControl.inputOpen || shapeControl.selection.items.size) {
            this.control.setTool('select')
        }

        const rect = trigger.getBoundingClientRect()
        const anchored = keyboard
        const x = anchored ? rect.left + rect.width / 2 : event.clientX
        const y = anchored ? rect.top + rect.height / 2 : event.clientY
        this.closeMenu?.()
        this.closeMenu = showContextMenu(this.control, trigger, x, y, shape ? null : point)
    }

    select(shape, {additive = false, preserve = false} = {}) {
        const {textControl, shapeControl} = this.control
        if (textControl.inputOpen) {
            textControl.closeInputAndAddText()
            shapeControl.update()
            if (shape.isDeleted()) {
                shapeControl.showProperties()
                return false
            }
        }

        if (this.scene.tool !== 'select') {
            this.control.setTool('select')
        }

        if (!preserve || !shapeControl.selection.items.has(shape)) {
            shapeControl.select(shape, additive)
        }

        return true
    }

    render() {
        const {shapes, selection} = this.control.shapeControl
        const active = shapes.find(shape => selection.items.has(shape)) ?? shapes[0]
        return shapes.map(shape => (
            <button type="button" key={shape} tabIndex={shape === active ? 0 : -1} aria-pressed={selection.items.has(shape)}
                aria-description={shape.locked ? 'Locked' : null} aria-haspopup="menu"
                onKeyDown={event => this.openMenu(event, shape, event.currentTarget)}
                onClick={event => {
                    if (this.select(shape, {additive: event.shiftKey})) {
                        this.control.canvas.focus({preventScroll: true})
                    }
                }}><span>{layerName(shape)}</span></button>
        ))
    }
}
