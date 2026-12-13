import {showShortcuts} from '../components/shortcuts'
import {applyCanvasTheme} from '../components/theme'
import {drawingBounds} from '../scene/render'
import {shapeBounds} from './selection'
import {bindTouch} from './touch'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import '../public/css/board.css'

const scale = () => config.zoom.value / 100

function zoomStep(factor) {
    const current = config.zoom.value
    const next = Math.round(current * factor)
    return next === current ? current + Math.sign(factor - 1) : next
}

function fitView(bounds, area, limit = 100) {
    const zoom = Math.max(1, Math.min(limit, Math.floor(100 * Math.min(area.width / bounds.w, area.height / bounds.h))))
    const factor = zoom / 100
    return {
        x: Math.round((bounds.x + bounds.w / 2) * factor - area.x) / factor,
        y: Math.round((bounds.y + bounds.h / 2) * factor - area.y) / factor,
        zoom,
    }
}

function boardBounds(panel) {
    return panel.image.file ? drawingBounds(panel) : shapeBounds(panel.shapes)
}

export function prepareBoard(page) {
    const {panel, canvasArea, optimizer, context, ratio} = page
    const {paper, view} = panel
    const zoom = scale()
    optimizer.updateCanvasHW(Math.max(1, canvasArea.clientHeight), Math.max(1, canvasArea.clientWidth))
    const unit = zoom * ratio
    context.setTransform(unit, 0, 0, unit, -view.x * unit, -view.y * unit)
    const {canvasWrapper} = optimizer
    const style = canvasWrapper.style
    style.backgroundColor = applyCanvasTheme(context, panel, canvasWrapper)
    const grid = !panel.image.file && paper.grid
    canvasWrapper.classList.toggle('grid', grid)
    if (grid) {
        const spacing = 24 * 2 ** -Math.floor(Math.log2(zoom))
        style.backgroundSize = spacing * zoom + 'px ' + spacing * zoom + 'px'
        style.backgroundPosition = -view.x * zoom + 'px ' + -view.y * zoom + 'px'
    }
}

export default class Viewport {
    constructor(page) {
        const {scene} = page
        this.page = page
        this.area = page.canvasArea
        this.area.classList.add('board')
        scene.listen(e('.toolbar'), 'click', event => {
            if (event.detail && !event.target.closest('.file-menu') && event.target.closest('button') === document.activeElement) {
                document.activeElement.blur()
            }
        })

        this.bindKeys()
        bindTouch(this)
        this.bindPan()
        this.area.addEventListener('wheel', event => this.wheel(event), {passive: false, signal: scene.lifetime.signal})
        this.observeSize()
        for (const button of document.querySelectorAll('[data-zoom]')) {
            scene.listen(button, 'click', () => {
                this.zoomAt(zoomStep(button.dataset.zoom === 'in' ? 1.25 : 0.8))
            })
        }

        scene.listen(e('[data-zoom-selection]'), 'click', () => this.fit(true))
        scene.listen(e('[data-zoom-reset]'), 'click', () => this.zoomAt(100))
        const focus = e('[data-focus-mode]')
        scene.listen(focus, 'click', () => {
            const app = e('#app')
            if (app.classList.contains('starting')) {
                scene.unbindComponent('welcome')
                return
            }

            const active = app.classList.toggle('focus-mode')
            focus.setAttribute('aria-pressed', String(active))
        })
    }

    observeSize() {
        let previous
        const observer = new ResizeObserver(() => {
            const width = this.area.clientWidth
            const height = this.area.clientHeight
            if (!width || !height) {
                return
            }

            const area = this.visibleArea()
            if (previous && !this.pan && !this.page.optimizer.drawing) {
                for (const panel of this.page.panels) {
                    const {view} = panel
                    if (!view.zoom || (!panel.image.file && !panel.shapes.length)) {
                        continue
                    }

                    const bounds = boardBounds(panel)
                    const fitted = bounds && fitView(bounds, previous.area)
                    if (fitted && view.x === fitted.x && view.y === fitted.y && view.zoom === fitted.zoom) {
                        Object.assign(view, fitView(bounds, area))
                        if (panel === this.page.panel) {
                            this.page.setZoom(view.zoom)
                        }
                    } else {
                        view.x += (previous.width - width) * 50 / view.zoom
                        view.y += (previous.height - height) * 50 / view.zoom
                    }
                }
            }

            previous = {width, height, area}
            this.refresh()
        })

        observer.observe(this.area)
        this.page.scene.lifetime.signal.addEventListener('abort', () => observer.disconnect(), {once: true})
    }

    sync() {
        const {panel} = this.page
        e('.canvas-hw').hidden = !panel.image.file
        for (const input of document.querySelectorAll('.canvas-hw-input')) {
            input.value = panel[input.dataset.prop]
        }

        if (panel.view.zoom) {
            this.page.setZoom(panel.view.zoom)
        } else {
            this.fit()
        }
    }

    visibleArea() {
        const area = this.area.getBoundingClientRect()
        const center = e('.center').getBoundingClientRect()
        const height = center.height
        return {
            x: center.left - area.left + center.width / 2,
            y: center.top - area.top + height / 2,
            width: Math.max(1, center.width - 36),
            height: Math.max(1, height - 36),
        }
    }

    fit(selectionOnly = false) {
        const {panel, shapeControl} = this.page
        const bounds = selectionOnly ? shapeControl.selection.bounds() : boardBounds(panel)
        if (selectionOnly && !bounds) {
            return
        }

        const {view} = panel
        if (!bounds) {
            view.x = view.y = 0
            this.page.setZoom(100)
            return
        }

        Object.assign(view, fitView(bounds, this.visibleArea(), selectionOnly ? 1600 : 100))
        this.page.setZoom(view.zoom)
        this.refresh()
    }

    refresh() {
        this.page.textControl.updateFloatTextPosition()
        this.page.optimizer.requestDraw()
    }

    zoomAt(percentage, {x, y} = this.visibleArea()) {
        const {view} = this.page.panel
        const before = scale()
        this.page.setZoom(percentage)
        const delta = 1 / before - 1 / scale()
        view.x += x * delta
        view.y += y * delta
        this.refresh()
    }

    wheel(event) {
        event.preventDefault()
        if (this.page.optimizer.drawing || this.pan) {
            return
        }

        if (event.ctrlKey || event.metaKey) {
            const rect = this.area.getBoundingClientRect()
            this.zoomAt(zoomStep(Math.exp(-event.deltaY * 0.005)), {
                x: event.clientX - rect.left, y: event.clientY - rect.top,
            })
        } else {
            const {view} = this.page.panel
            const distance = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.area.clientHeight : 1
            view.x += (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * distance / scale()
            view.y += (event.shiftKey ? 0 : event.deltaY) * distance / scale()
            this.refresh()
        }
    }

    centerItem(width, height) {
        const {x, y} = this.visibleArea()
        const {view} = this.page.panel
        return {
            x: Math.round(view.x + x / scale() - width / 2),
            y: Math.round(view.y + y / scale() - height / 2),
        }
    }

    bindKeys() {
        const {optimizer, scene} = this.page
        for (const button of document.querySelectorAll('.tools [aria-keyshortcuts]')) {
            const keys = button.getAttribute('aria-keyshortcuts').toLowerCase().split(' ')
            for (const key of keys) {
                optimizer.registerAction(key, (status, event) => {
                    if (status === 'down' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey
                        && !event.shiftKey && !event.isComposing && !optimizer.drawing) {
                        button.click()
                    }
                })
            }
        }

        scene.listen(e('[data-shortcuts]'), 'click', showShortcuts)
        optimizer.registerAction('?', (status, event) => {
            if (status === 'down' && !event.defaultPrevented && !event.repeat && !event.isComposing
                && !event.metaKey && !event.altKey && !event.ctrlKey && !optimizer.drawing && !this.pan) {
                showShortcuts()
            }
        })

        optimizer.registerAction(' ', (status, event) => {
            if (event.target.matches('button:focus-visible') && !this.space) {
                return
            }

            event.preventDefault()
            this.space = status === 'down'
            this.updateCursor()
        })

        const zoomKeys = {
            Digit0: () => this.zoomAt(100),
            Digit1: () => this.fit(),
            Digit2: () => this.fit(true),
        }

        scene.listen(window, 'keydown', event => {
            if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing
                && !event.defaultPrevented && !optimizer.drawing && !event.target.closest('input, textarea, [contenteditable], dialog')) {
                zoomKeys[event.code]?.()
            }
        })

        const reset = () => {
            this.space = false
            this.updateCursor()
        }

        scene.listen(window, 'blur', reset)
        scene.listen(window, 'keyup', event => {
            if (event.key === ' ') {
                reset()
            }
        })
    }

    updateCursor() {
        this.area.classList.toggle('hand', this.space || this.page.scene.tool === 'hand')
        this.area.classList.toggle('panning', Boolean(this.pan))
    }

    bindPan() {
        const {scene} = this.page
        scene.listen(this.area, 'pointerdown', event => {
            const hand = this.space || this.page.scene.tool === 'hand'
            if (this.pan || this.page.optimizer.drawing || !event.isPrimary || !(event.button === 1 || (hand && event.button === 0))) {
                return
            }

            event.preventDefault()
            event.stopPropagation()
            this.area.setPointerCapture(event.pointerId)
            const {view} = this.page.panel
            this.pan = {id: event.pointerId, x: event.clientX, y: event.clientY,
                left: view.x, top: view.y}

            this.updateCursor()
        }, true)

        scene.listen(this.area, 'pointermove', event => {
            if (this.pan?.id !== event.pointerId) {
                return
            }

            const {view} = this.page.panel
            const dx = this.pan.x - event.clientX
            const dy = this.pan.y - event.clientY
            view.x = this.pan.left + dx / scale()
            view.y = this.pan.top + dy / scale()
            this.refresh()
        })

        const finish = event => {
            if (this.pan?.id === event.pointerId) {
                this.pan = null
                this.updateCursor()
            }
        }

        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            scene.listen(this.area, type, finish)
        }

        scene.lifetime.signal.addEventListener('abort', () => {
            if (this.pan?.id != null && this.area.hasPointerCapture(this.pan.id)) {
                this.area.releasePointerCapture(this.pan.id)
            }

            this.pan = null
            this.space = false
            this.area.classList.remove('hand', 'panning')
        }, {once: true})
    }
}
