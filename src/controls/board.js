import {showShortcuts} from '../components/shortcuts.jsx'
import {applyCanvasTheme} from '../components/theme'
import {hasVisibleInk, shapeBounds, viewportBounds, visibleIntersection} from './selection'
import {bindTouch} from './touch'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import GenDiamond from '../gen_optimizer/gen_diamond'
import GenLine from '../gen_optimizer/gen_line'
import GenStroke from '../gen_optimizer/gen_stroke'
import {worldPoint} from '../gen_optimizer/rotation'
import {roundedExtent} from '../gen_optimizer/rounded_outline'

import '../public/css/board.css'

const fitPadding = 18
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

    if (shape instanceof GenDiamond && shape.rounded) {
        return [shape.x + shape.w / 2, shape.y + shape.h / 2 - roundedExtent(shape, 0, -1)]
    }

    return [shape.x + shape.w / 2, shape.y]
}

function fitRegion(bounds, area, limit, shapes) {
    const {map, x, y, width, height} = area
    if (!map?.width) {
        return area
    }

    const view = fitView(bounds, area, limit)
    const unit = 100 / view.zoom
    const behind = {
        x: view.x + map.left * unit,
        y: view.y + map.top * unit,
        w: map.width * unit,
        h: map.height * unit,
    }

    if (bounds.x >= behind.x + behind.w || bounds.y + bounds.h <= behind.y) {
        return area
    }

    if (shapes && !shapes.some(shape => hasVisibleInk(shape) && visibleIntersection(shape, behind))) {
        return area
    }

    const above = map.top - fitPadding - (y - height / 2)
    const beside = x + width / 2 - map.right - fitPadding
    if (Math.min(width / bounds.w, above / bounds.h) >= Math.min(beside / bounds.w, height / bounds.h)) {
        return {x, y: y - (height - above) / 2, width, height: above}
    }

    return {x: x + (width - beside) / 2, y, width: beside, height}
}

function fitContent(shapes, area, selectionOnly = false) {
    const bounds = selectionOnly ? shapeBounds(shapes) : viewportBounds(shapes)
    if (!bounds) {
        return null
    }

    const limit = selectionOnly ? 1600 : 100
    const fit = (box, members) => {
        const region = fitRegion(box, area, limit, members)
        if (box.w <= region.width * 100 && box.h <= region.height * 100) {
            return fitView(box, region, limit)
        }
    }

    const all = fit(bounds, shapes)
    if (all) {
        return all
    }

    const first = shapes.find(hasVisibleInk) ?? shapes[0]
    const single = fit(viewportBounds([first]) ?? shapeBounds([first]), [first])
    if (single) {
        return single
    }

    const [x, y] = pointOnShape(first)
    return fitView({...worldPoint(first, x, y), w: 0, h: 0}, area)
}

export function boardOrigin(page) {
    const {view} = page.panel
    // Beyond this point a float loses 1/64 px in the path or the device transform.
    const distance = Math.max(Math.abs(view.x), Math.abs(view.y))
    const needsOffset = distance * Math.max(1, scale() * page.ratio) >= 2 ** 18
    return needsOffset ? view : null
}

export function setBoardTransform(context, page, origin) {
    const {view} = page.panel
    const unit = scale() * page.ratio
    const x = (origin?.x ?? 0) - view.x
    const y = (origin?.y ?? 0) - view.y
    context.setTransform(unit, 0, 0, unit, x * unit, y * unit)
}

export function prepareBoard(page) {
    const {panel, canvasArea, optimizer, context} = page
    const {paper, view} = panel
    const zoom = scale()
    optimizer.updateCanvasHW(Math.max(1, canvasArea.clientHeight), Math.max(1, canvasArea.clientWidth))
    setBoardTransform(context, page)
    const {canvasWrapper} = optimizer
    const style = canvasWrapper.style
    style.backgroundColor = applyCanvasTheme(context, panel, canvasWrapper)
    const grid = paper.grid
    canvasWrapper.classList.toggle('grid', grid)
    if (grid) {
        const spacing = 24 * 2 ** -Math.floor(Math.log2(zoom))
        style.backgroundSize = spacing * zoom + 'px ' + spacing * zoom + 'px'
        const origin = boardOrigin(page)
        const x = origin ? view.x % spacing : view.x
        const y = origin ? view.y % spacing : view.y
        style.backgroundPosition = -x * zoom + 'px ' + -y * zoom + 'px'
    }
}

export default class Viewport {
    covers = []

    constructor(page) {
        const {scene} = page
        this.page = page
        this.area = page.canvasArea
        this.area.classList.add('board')
        this.bindKeys()
        this.cancelSingleTouch = bindTouch(this)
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
            '.attr-container, .tools, .menu-trigger, .commands button, .mobile-panels button, .canvas-zoom, .history, .minimap'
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
                previous.area = this.fitArea()
                this.page.scene.getComponent('footer').updateVisibility()
                return
            }

            const area = this.fitArea()
            const {view, shapes} = this.page.panel
            if (previous && !this.pan && !this.page.optimizer.drawing && view.zoom && shapes.length) {
                const fitted = fitContent(shapes, previous.area)
                if (fitted && view.x === fitted.x && view.y === fitted.y && view.zoom === fitted.zoom) {
                    Object.assign(view, fitContent(shapes, area))
                    this.page.setZoom(view.zoom)
                } else {
                    view.x += (previous.width - width) * 50 / view.zoom
                    view.y += (previous.height - height) * 50 / view.zoom
                }
            }

            previous = {width, height, area}
            this.area.dispatchEvent(new Event('resize'))
            this.refresh()
            this.page.textControl.revealCaret()
        })

        observer.observe(this.area)
        controls.forEach(control => observer.observe(control))
        this.page.scene.lifetime.signal.addEventListener('abort', () => observer.disconnect(), {once: true})
    }

    needsReturn(view) {
        const scale = this.page.panel.view.zoom / 100
        let hasContent = false
        const visible = this.page.panel.shapes.some(shape => {
            if (!hasVisibleInk(shape)) {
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
        const side = Math.max(fitPadding, parseFloat(getComputedStyle(e('.toolbar')).paddingLeft))
        return {
            x: center.left - area.left + center.width / 2,
            y: center.top - area.top + height / 2,
            width: Math.max(1, center.width - 2 * side),
            height: Math.max(1, height - 2 * fitPadding),
        }
    }

    fitArea() {
        const map = e('.minimap:not([hidden])')?.getBoundingClientRect()
        return {...this.visibleArea(), map}
    }

    fit(selectionOnly = false) {
        const {panel, shapeControl} = this.page
        const shapes = selectionOnly ? [...shapeControl.selection.items] : panel.shapes
        if (selectionOnly && !shapes.length) {
            return
        }

        this.applyView(fitContent(shapes, this.fitArea(), selectionOnly) ?? {x: 0, y: 0, zoom: 100})
    }

    fitBounds(bounds, limit = 100, area = this.fitArea()) {
        const region = fitRegion(bounds, area, limit)
        this.applyView(fitView(bounds, region, limit))
    }

    applyView(next) {
        const {view} = this.page.panel
        Object.assign(view, next)
        this.page.setZoom(view.zoom)
        this.refresh()
    }

    refresh(frame) {
        this.page.refreshHover()
        this.page.textControl.updateFloatTextPosition()
        this.page.optimizer.requestDraw(frame)
    }

    zoomAt(percentage, {x, y} = this.visibleArea(), frame) {
        const {view} = this.page.panel
        const before = scale()
        this.page.setZoom(percentage, frame)
        const delta = 1 / before - 1 / scale()
        view.x += x * delta
        view.y += y * delta
        this.refresh(frame)
    }

    wheel(event) {
        event.preventDefault()
        if (this.page.optimizer.drawing || this.pan) {
            return
        }

        const {deltaX, deltaY, shiftKey} = event
        if (!deltaX && !deltaY) {
            return
        }

        const primary = event.ctrlKey || event.metaKey
        if (primary && !shiftKey && deltaY) {
            const rect = this.area.getBoundingClientRect()
            this.zoomAt(zoomStep(Math.exp(-deltaY * 0.005)), {
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
            }, {viewOnly: true})

            return
        }

        let distance = 1
        if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
            distance = 16
        } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
            distance = this.area.clientHeight
        }

        const {view} = this.page.panel
        const step = distance / scale()
        if (shiftKey) {
            const axis = primary ? 'y' : 'x'
            view[axis] += (deltaY || deltaX) * step
        } else {
            view.x += deltaX * step
            view.y += deltaY * step
        }

        this.refresh({viewOnly: true})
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
                showShortcuts(scene.lifetime.signal)
            }
        })

        let pointerControl
        const home = e('.home')
        scene.listen(home, 'click', event => {
            const control = document.activeElement
            if (!event.detail || !control || control.closest('.file-menu, [popover]')) {
                return
            }

            const returnedToZoom = control.hasAttribute('data-zoom-menu') && event.target.closest('#zoom-options .command')
            if (!control.contains(event.target) && !returnedToZoom) {
                return
            }

            if (control.matches('.toolbar button')) {
                control.blur()
            } else if (control.matches('.attr-container [aria-pressed], .opacity-slider input[type=range], .selection-bar button, .canvas-zoom button, .history button')) {
                pointerControl = control
            }
        })

        scene.listen(home, 'focusout', () => {
            pointerControl = null
        })

        const space = (status, event) => {
            if (event.target === pointerControl) {
                pointerControl.blur()
            } else if (event.target.matches('button:focus-visible') && !this.space) {
                return
            }

            event.preventDefault()
            this.space = status === 'down'
            this.updateCursor()
        }

        optimizer.registerAction(' ', space)
        scene.listen(home, 'keydown', event => {
            if (event.key === ' ' && event.target === pointerControl && event.target.type === 'range') {
                space('down', event)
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
            this.page.clearHover()
            const {view} = this.page.panel
            this.pan = {id: event.pointerId, restoreWelcome: false, x: event.clientX, y: event.clientY, left: view.x, top: view.y}

            this.updateCursor()
        }, {capture: true})

        const move = event => {
            const {view} = this.page.panel
            const dx = this.pan.x - event.clientX
            const dy = this.pan.y - event.clientY
            view.x = this.pan.left + dx / scale()
            view.y = this.pan.top + dy / scale()
            this.refresh({viewOnly: true})
        }

        for (const type of ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
            scene.listen(this.area, type, event => {
                if (this.pan?.id !== event.pointerId) {
                    return
                }

                if (type === 'pointermove' || type === 'pointerup') {
                    move(event)
                }

                if (type !== 'pointermove') {
                    this.endPan()
                }
            })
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
