import {GenComponent} from '@inktack/gen-optimizer'
import {applyCanvasTheme} from './theme'
import {shapeBounds} from '../controls/selection'
import {drawingBounds, drawBackground} from '../scene/render'
import '../public/css/minimap.css'

function projection(canvas, view, frame, bounds) {
    let {x, y, w, h} = view
    let right = x + w, bottom = y + h
    for (const area of [frame, bounds]) {
        if (area) {
            x = Math.min(x, area.x)
            y = Math.min(y, area.y)
            right = Math.max(right, area.x + area.w)
            bottom = Math.max(bottom, area.y + area.h)
        }
    }

    const {clientWidth: width, clientHeight: height} = canvas
    const scale = Math.min((width - 16) / (right - x), (height - 16) / (bottom - y))
    return {scale, dx: (width - (right + x) * scale) / 2, dy: (height - (bottom + y) * scale) / 2}
}

function paint(canvas, panel, frame, {scale, dx, dy}) {
    const ratio = window.devicePixelRatio
    const width = Math.round(canvas.clientWidth * ratio)
    const height = Math.round(canvas.clientHeight * ratio)
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
    }

    const context = canvas.getContext('2d')
    context.save()
    context.fillStyle = applyCanvasTheme(context, panel)
    context.fillRect(0, 0, width, height)
    context.scale(ratio, ratio)
    context.translate(dx, dy)
    context.scale(scale, scale)
    if (frame) {
        context.save()
        context.fillStyle = 'white'
        context.fillRect(0, 0, frame.w, frame.h)
        context.beginPath()
        context.rect(0, 0, frame.w, frame.h)
        context.clip()
        drawBackground(context, panel, frame, scale * ratio)
        context.restore()
    }

    for (let i = panel.shapes.length - 1; i >= 0; i--) {
        const shape = panel.shapes[i]
        if (!shape.isDeleted()) {
            shape.render(context)
        }
    }

    context.restore()
}

export default class Minimap extends GenComponent {
    state = {open: false}
    button = document.querySelector('[data-minimap]')
    map = document.createElement('aside')
    canvas = document.createElement('canvas')
    viewport = document.createElement('span')

    render() {
        this.button.setAttribute('aria-pressed', String(this.state.open))
        this.map.hidden = !this.state.open
    }

    componentDidUpdate() {
        if (this.state.open) {
            this.refresh()
        } else {
            this.release()
        }
    }

    componentWillUnmount() {
        this.state = {open: false}
        this.release()
        this.button.setAttribute('aria-pressed', 'false')
        this.button.removeAttribute('aria-controls')
        this.map.remove()
    }

    componentDidMount() {
        this.map.className = this.map.id = 'minimap'
        this.map.setAttribute('aria-label', 'Canvas overview')
        this.button.setAttribute('aria-controls', this.map.id)
        this.viewport.className = 'minimap-viewport'
        this.map.append(this.canvas, this.viewport)
        this.button.closest('.view-controls').append(this.map)
        this.listen(this.button, 'click', () => this.setState(({open}) => ({open: !open})))
        this.listen(document, 'keydown', event => {
            if (this.state.open && event.key === 'Escape' && !event.defaultPrevented && !this.scene.optimizer.drawing
                && !this.scene.page.viewport.pan && !event.target.closest('dialog, [contenteditable], input')) {
                event.preventDefault()
                event.stopPropagation()
                this.setState({open: false})
            }
        })

        this.listen(this.map, 'pointerdown', event => this.start(event))
        this.listen(this.map, 'pointermove', event => {
            if (this.drag?.id === event.pointerId) {
                this.pan(event)
            }
        })

        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            this.listen(this.map, type, event => {
                if (this.drag?.id === event.pointerId) {
                    this.release()
                    this.refresh()
                }
            })
        }

        this.listen(window, 'blur', () => {
            if (this.drag) {
                this.release()
                this.refresh()
            }
        })
    }

    refresh() {
        if (!this.state.open || this.scene.optimizer.drawing) {
            return
        }

        if (!this.map.clientWidth) {
            this.setState({open: false})
            return
        }

        const {panel, page} = this.scene
        const {x, y, zoom} = panel.view
        const w = page.canvasArea.clientWidth * 100 / zoom
        const h = page.canvasArea.clientHeight * 100 / zoom
        if (this.drag && this.drag.panel !== panel) {
            this.release()
        }

        if (!this.drag) {
            const frame = panel.image.file ? drawingBounds(panel) : null
            this.transform = projection(this.canvas, {x, y, w, h}, frame, shapeBounds(panel.shapes))
            paint(this.canvas, panel, frame, this.transform)
        }

        const {scale, dx, dy} = this.transform
        const width = Math.max(6, w * scale)
        const height = Math.max(6, h * scale)
        const left = (x + w / 2) * scale + dx - width / 2
        const top = (y + h / 2) * scale + dy - height / 2
        Object.assign(this.viewport.style, {
            width: width + 'px', height: height + 'px', left: left + 'px', top: top + 'px',
        })
    }

    start(event) {
        const {page, panel, optimizer} = this.scene
        if (this.drag || !event.isPrimary || event.button || optimizer.drawing || page.viewport.pan) {
            return
        }

        event.preventDefault()
        const {clientX, clientY, pointerId} = event
        const {scale, dx, dy} = this.transform
        const rect = this.map.getBoundingClientRect()
        const {view} = panel
        if (event.target !== this.viewport) {
            view.x = (clientX - rect.left - dx) / scale - page.canvasArea.clientWidth * 50 / view.zoom
            view.y = (clientY - rect.top - dy) / scale - page.canvasArea.clientHeight * 50 / view.zoom
        }

        this.map.setPointerCapture(pointerId)
        this.drag = {panel, id: pointerId, x: clientX, y: clientY, left: view.x, top: view.y}
        this.map.classList.add('dragging')
        page.viewport.refresh()
    }

    pan(event) {
        const {panel, left, top, x, y} = this.drag
        panel.view.x = left + (event.clientX - x) / this.transform.scale
        panel.view.y = top + (event.clientY - y) / this.transform.scale
        this.scene.page.viewport.refresh()
    }

    release() {
        if (!this.drag) {
            return
        }

        const {id} = this.drag
        this.drag = null
        this.map.classList.remove('dragging')
        if (this.map.hasPointerCapture(id)) {
            this.map.releasePointerCapture(id)
        }
    }
}
