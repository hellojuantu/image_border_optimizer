import {showShortcuts} from '../components/shortcuts.jsx'
import {applyCanvasTheme} from '../components/theme'
import {shapeBounds, visibleBounds, visibleIntersection} from './selection'
import {bindTouch} from './touch'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import GenLine from '../gen_optimizer/gen_line'
import GenStroke from '../gen_optimizer/gen_stroke'
import {worldPoint} from '../gen_optimizer/rotation'

import '../public/css/board.css'

const scale = () => config.zoom.value / 100

function zoomStep(factor) {
    const current = config.zoom.value
    const next = Math.round(current * factor)
    return next === current ? current + Math.sign(factor - 1) : next
}

function fitView(bounds, area, limit = 100) {
    const fit = Math.min(area.width / bounds.w, area.height / bounds.h)
    const zoom = Math.max(1, Math.min(limit, Math.floor(100 * fit)))
    const factor = zoom / 100
    const centerX = bounds.x + bounds.w / 2
    const centerY = bounds.y + bounds.h / 2
    return {
        x: Math.round(centerX * factor - area.x) / factor,
        y: Math.round(centerY * factor - area.y) / factor,
        zoom,
    }
}

function pointOnShape(shape) {
    if (shape instanceof GenLine) {
        return shape.segments()[0]
    }

    if (shape instanceof GenStroke) {
        return shape.points()[0]
    }

    return [shape.x + shape.w / 2, shape.y]
}

function fitContent(shapes, area) {
    const bounds = visibleBounds(shapes)
    if (!bounds) {
        return null
    }

    const fits = box => box.w <= area.width * 100 && box.h <= area.height * 100
    if (fits(bounds)) {
        return fitView(bounds, area)
    }

    const first = shapes.find(shape => shape.opacity !== 0)
    const frame = shapeBounds([first])
    if (fits(frame)) {
        return fitView(frame, area)
    }

    const [x, y] = pointOnShape(first)
    return fitView({...worldPoint(first, x, y), w: 0, h: 0}, area)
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
    const grid = paper.grid
    canvasWrapper.classList.toggle('grid', grid)
    if (grid) {
        const spacing = 24 * 2 ** -Math.floor(Math.log2(zoom))
        style.backgroundSize = spacing * zoom + 'px ' + spacing * zoom + 'px'
        style.backgroundPosition = -view.x * zoom + 'px ' + -view.y * zoom + 'px'
    }
}

export default class Viewport {
    covers = []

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
    }

    step(factor) {
        this.zoomAt(zoomStep(factor))
    }

    observeSize() {
        let previous
        const controls = Array.from(document.querySelectorAll(
            '.canvas-panel, .attr-container, .tools, .menu-trigger, .commands button, .mobile-panels button, .canvas-zoom, .history, .minimap'
        ))

        const observer = new ResizeObserver(() => {
            const width = this.area.clientWidth
            const height = this.area.clientHeight
            if (!width || !height) {
                return
            }

            this.covers = controls.map(control => control.getBoundingClientRect()).filter(rect => rect.width && rect.height)
            const crop = document.querySelector('.home > .image-crop')
            if (crop) {
                this.covers.push(crop.getBoundingClientRect())
            }

            if (previous && width === previous.width && height === previous.height) {
                this.page.scene.getComponent('footer').updateVisibility()
                return
            }

            const area = this.visibleArea()
            if (previous && !this.pan && !this.page.optimizer.drawing) {
                for (const panel of this.page.panels) {
                    const {view} = panel
                    if (!view.zoom || !panel.shapes.length) {
                        continue
                    }

                    const fitted = fitContent(panel.shapes, previous.area)
                    if (fitted && view.x === fitted.x && view.y === fitted.y && view.zoom === fitted.zoom) {
                        Object.assign(view, fitContent(panel.shapes, area))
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
            this.area.dispatchEvent(new Event('resize'))
            this.refresh()
        })

        observer.observe(this.area)
        controls.forEach(control => observer.observe(control))
        this.page.scene.lifetime.signal.addEventListener('abort', () => observer.disconnect(), {once: true})
    }

    needsReturn(view) {
        const scale = this.page.panel.view.zoom / 100
        let hasContent = false
        const visible = this.page.panel.shapes.some(shape => {
            if (shape.opacity === 0) {
                return false
            }

            hasContent = true
            const visiblePart = visibleIntersection(shape, view)
            if (!visiblePart) {
                return false
            }

            const {x, y, w, h} = visiblePart
            const left = (x - view.x) * scale, top = (y - view.y) * scale
            return !this.covers.some(rect => left >= rect.left && top >= rect.top
                && left + w * scale <= rect.right && top + h * scale <= rect.bottom)
        })

        return hasContent && !visible
    }

    sync() {
        const {panel} = this.page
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
        if (selectionOnly) {
            const bounds = shapeControl.selection.bounds()
            if (bounds) {
                this.fitBounds(bounds, 1600)
            }

            return
        }

        this.applyView(fitContent(panel.shapes, this.visibleArea()) ?? {x: 0, y: 0, zoom: 100})
    }

    fitBounds(bounds, limit = 100, area = this.visibleArea()) {
        this.applyView(fitView(bounds, area, limit))
    }

    applyView(next) {
        const {view} = this.page.panel
        Object.assign(view, next)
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
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
            })
        } else {
            const {view} = this.page.panel
            let distance = 1
            if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
                distance = 16
            } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
                distance = this.area.clientHeight
            }

            view.x += (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * distance / scale()
            view.y += (event.shiftKey ? 0 : event.deltaY) * distance / scale()
            this.refresh()
        }
    }

    centerItem(width, height) {
        const {x, y} = this.visibleArea()
        const {view} = this.page.panel
        const factor = scale()
        const centerX = view.x + x / factor
        const centerY = view.y + y / factor
        return {
            x: Math.round(centerX - width / 2),
            y: Math.round(centerY - height / 2),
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

    endPan() {
        const pan = this.pan
        this.pan = null
        this.updateCursor()
        if (pan?.restoreWelcome) {
            this.page.scene.syncWelcome()
        }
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
            this.pan = {id: event.pointerId, restoreWelcome: false, x: event.clientX, y: event.clientY, left: view.x, top: view.y}

            this.updateCursor()
        }, {capture: true})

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
                this.endPan()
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
