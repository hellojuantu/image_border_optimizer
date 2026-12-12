import {shapeBounds} from './selection'
import {config} from '../config/config'
import {e} from '../gen_optimizer/gen_utils'
import '../public/css/board.css'

const scale = () => config.zoom.value / 100

export function createBoard(panel) {
    panel.view = {x: 0, y: 0}
    panel.paper ??= {color: '#ffffff', grid: false, transparent: true}
    return panel
}

function fixSize(panel) {
    delete panel.view
    const bounds = shapeBounds(panel.shapes)
    if (!bounds) {
        return
    }

    const dx = bounds.x < 0 || bounds.x + bounds.w > panel.width ? 20 - bounds.x : 0
    const dy = bounds.y < 0 || bounds.y + bounds.h > panel.height ? 20 - bounds.y : 0
    if (dx || dy) {
        for (const shape of panel.shapes) {
            shape.moveTo(shape.x + dx, shape.y + dy)
        }
        panel.width = Math.max(panel.width, Math.ceil(bounds.w + 40))
        panel.height = Math.max(panel.height, Math.ceil(bounds.h + 40))
    }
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
    style.backgroundColor = paper.color
    canvasWrapper.classList.toggle('grid', paper.grid)
    if (paper.grid) {
        const spacing = 24 * 2 ** -Math.floor(Math.log2(zoom))
        style.backgroundSize = spacing * zoom + 'px ' + spacing * zoom + 'px'
        style.backgroundPosition = -view.x * zoom + 'px ' + -view.y * zoom + 'px'
    }
}

export default class Viewport {
    constructor(page) {
        this.page = page
        this.area = page.canvasArea
        document.addEventListener('click', event => {
            if (event.detail && event.target.closest('button') === document.activeElement) {
                document.activeElement.blur()
            }
        })
        this.bindKeys()
        this.bindPan()
        this.area.addEventListener('wheel', event => this.wheel(event), {passive: false})
        new ResizeObserver(() => {
            if (page.panel?.view) {
                page.optimizer.requestDraw()
            }
        }).observe(this.area)
        for (const button of document.querySelectorAll('[data-zoom]')) {
            button.onclick = () => this.zoomAt(button.dataset.zoom === 'in' ? 1.25 : 0.8)
        }
        const focus = e('[data-focus-mode]')
        focus.onclick = () => {
            const active = e('#app').classList.toggle('focus-mode')
            focus.setAttribute('aria-pressed', String(active))
        }
        e('[data-board-mode]').onclick = () => {
            page.setTool('select')
            page.optimizer.update()
            const {panel} = page
            if (panel.view) {
                fixSize(panel)
            } else {
                createBoard(panel)
            }

            page.switchPanel(config.index.value)
            if (panel.shapes.length) {
                page.optimizer.updateAndDraw()
                this.fit()
            }
        }
    }

    sync() {
        const {panel, optimizer} = this.page
        const board = Boolean(panel.view)
        const toggle = e('[data-board-mode]')
        toggle.hidden = Boolean(panel.image.file)
        toggle.setAttribute('aria-pressed', String(board))
        e('.canvas-hw').hidden = board
        for (const input of document.querySelectorAll('.canvas-hw-input')) {
            input.value = panel[input.dataset.prop]
        }
        this.area.classList.toggle('board', board)
        if (!board) {
            optimizer.canvasWrapper.classList.remove('grid')
            optimizer.canvasWrapper.style.removeProperty('background-color')
        }

        optimizer.setupWrapper()
        optimizer.requestDraw()
    }

    fit() {
        const {panel, canvas, ratio} = this.page
        const width = this.area.clientWidth - 36
        const height = this.area.clientHeight - 36
        if (!panel.view) {
            this.page.setZoom(Math.floor(100 * Math.min(1, width * ratio / canvas.width, height * ratio / canvas.height)))
            return
        }

        const bounds = shapeBounds(panel.shapes)
        if (!bounds) {
            panel.view = {x: 0, y: 0}
            this.page.setZoom(100)
            return
        }

        this.page.setZoom(Math.floor(100 * Math.min(1, width / bounds.w, height / bounds.h)))
        panel.view.x = bounds.x + (bounds.w - this.area.clientWidth / scale()) / 2
        panel.view.y = bounds.y + (bounds.h - this.area.clientHeight / scale()) / 2
        this.refresh()
    }

    refresh() {
        this.page.textControl.updateFloatTextPosition()
        this.page.optimizer.requestDraw()
    }

    zoomAt(factor, x = this.area.clientWidth / 2, y = this.area.clientHeight / 2) {
        const {view} = this.page.panel
        const before = scale()
        const {scrollLeft, scrollTop} = this.area
        this.page.setZoom(Math.round(config.zoom.value * factor))
        if (view) {
            const delta = 1 / before - 1 / scale()
            view.x += x * delta
            view.y += y * delta
            this.refresh()
        } else {
            this.area.scrollLeft = (scrollLeft + x) * scale() / before - x
            this.area.scrollTop = (scrollTop + y) * scale() / before - y
        }
    }

    wheel(event) {
        const {view} = this.page.panel
        if (this.page.optimizer.drawing) {
            return
        }

        if (event.ctrlKey || event.metaKey) {
            event.preventDefault()
            const rect = this.area.getBoundingClientRect()
            this.zoomAt(Math.exp(-event.deltaY * 0.005), event.clientX - rect.left, event.clientY - rect.top)
        } else if (view) {
            event.preventDefault()
            const distance = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.area.clientHeight : 1
            view.x += (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * distance / scale()
            view.y += (event.shiftKey ? 0 : event.deltaY) * distance / scale()
            this.refresh()
        }
    }

    centerImage(image) {
        const {panel, canvas} = this.page
        const zoom = scale()
        const area = this.area.getBoundingClientRect()
        const rect = canvas.getBoundingClientRect()
        const x = ((Math.max(area.left, rect.left) + Math.min(area.right, rect.right)) / 2 - rect.left) / zoom
        const y = ((Math.max(area.top, rect.top) + Math.min(area.bottom, rect.bottom)) / 2 - rect.top) / zoom
        return {
            x: Math.round(x - image.width / 2 + (panel.view?.x || 0)),
            y: Math.round(y - image.height / 2 + (panel.view?.y || 0)),
        }
    }

    bindKeys() {
        const {optimizer} = this.page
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
        window.addEventListener('blur', reset)
        window.addEventListener('keyup', event => {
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
        this.area.addEventListener('pointerdown', event => {
            const hand = this.space || this.page.scene.tool === 'hand'
            if (!event.isPrimary || !(event.button === 1 || (hand && event.button === 0))) {
                return
            }

            event.preventDefault()
            event.stopPropagation()
            this.area.setPointerCapture(event.pointerId)
            const {view} = this.page.panel
            this.pan = {id: event.pointerId, x: event.clientX, y: event.clientY,
                left: view?.x ?? this.area.scrollLeft, top: view?.y ?? this.area.scrollTop}
            this.updateCursor()
        }, true)
        this.area.addEventListener('pointermove', event => {
            if (this.pan?.id !== event.pointerId) {
                return
            }

            const {view} = this.page.panel
            const dx = this.pan.x - event.clientX
            const dy = this.pan.y - event.clientY
            if (view) {
                view.x = this.pan.left + dx / scale()
                view.y = this.pan.top + dy / scale()
                this.refresh()
            } else {
                this.area.scrollTo(this.pan.left + dx, this.pan.top + dy)
            }
        })
        const finish = event => {
            if (this.pan?.id === event.pointerId) {
                this.pan = null
                this.updateCursor()
            }
        }
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            this.area.addEventListener(type, finish)
        }
    }
}
