import {GenComponent} from '@inktack/gen-optimizer'

import {zoomCommands, zoomShortcut} from '../controls/zoom'
import {icon} from './icons'
import {config} from '../config/config'
import CommandMenu from './command_menu'
import {compact} from './mobile'
import {applyCanvasTheme} from './theme'
import {hasVisibleInk, viewportBounds} from '../controls/selection'

import '../public/css/minimap.css'

function projection(canvas, view, bounds) {
    let {x, y, w, h} = view
    let right = x + w, bottom = y + h
    if (bounds) {
        x = Math.min(x, bounds.x)
        y = Math.min(y, bounds.y)
        right = Math.max(right, bounds.x + bounds.w)
        bottom = Math.max(bottom, bounds.y + bounds.h)
    }

    const {clientWidth: width, clientHeight: height} = canvas
    const scaleX = (width - 16) / (right - x)
    const scaleY = (height - 16) / (bottom - y)
    const scale = Math.min(scaleX, scaleY)
    const dx = (width - (right + x) * scale) / 2
    const dy = (height - (bottom + y) * scale) / 2
    return {scale, dx, dy}
}

function paint(canvas, panel, {scale, dx, dy}) {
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
    for (let i = panel.shapes.length - 1; i >= 0; i--) {
        const shape = panel.shapes[i]
        if (hasVisibleInk(shape)) {
            shape.render(context)
        }
    }

    context.restore()
}

class ZoomMenu extends CommandMenu {
    inline = compact

    componentDidMount() {
        super.componentDidMount()
        this.listen(window, 'keydown', this.shortcut)
    }

    shortcut = event => {
        const {page} = this.props
        const action = zoomShortcut(event)
        if (!action || page.optimizer.drawing || page.viewport.pan) {
            return
        }

        event.preventDefault()
        if (this.state.open) {
            this.returnToTrigger()
        }

        page.scene.getComponent('footer').release()
        action.run(page.viewport)
    }

    render({page, open, toggle}) {
        return (
            <div className="canvas-zoom" role="group" aria-label="Zoom">
                <button type="button" data-zoom-menu aria-controls="zoom-options" title="Zoom" {...this.triggerProps}>{Math.round(config.zoom.value)}%</button>
                <section id="zoom-options" role="group" aria-label="Zoom controls" onKeyDownCapture={this.shortcut} {...this.menuProps}>
                    {compact.matches ? <InlineZoom page={page}/> : <ZoomOptions page={page}/>}
                </section>
                <button type="button" data-minimap data-icon="map" aria-label="Minimap" aria-pressed={open} aria-controls="minimap" title="Minimap" onClick={toggle}>{icon('map')}</button>
            </div>
        )
    }
}

const ariaModifiers = {Cmd: 'Meta', Ctrl: 'Control'}

function ZoomOptions({page}) {
    return Object.entries(zoomCommands).map(([id, {name, icon: symbol, modifier, key, run}]) => {
        const prefix = ariaModifiers[modifier] ?? modifier
        return (
            <button key={id} type="button" className="command" data-zoom={id} title={name}
                disabled={id === 'selection' && !page.shapeControl.selection.items.size}
                aria-keyshortcuts={prefix + '+' + (key === '+' ? 'Plus' : key)} onClick={() => run(page.viewport)}>
                {icon(symbol)}{name}<kbd aria-hidden="true">{modifier}+{key}</kbd>
            </button>
        )
    })
}

function InlineZoom({page}) {
    const change = ({target}) => {
        if (target.valueAsNumber >= 1) {
            page.viewport.zoomAt(target.valueAsNumber)
        }
    }

    return (
        <>
            <button type="button" className="command" data-zoom="out" onClick={() => zoomCommands.out.run(page.viewport)} title="Zoom out" aria-label="Zoom out">{icon('minus')}</button>
            <label><input value={config.zoom.value} min="1" max="1600" aria-label="Zoom percentage" className="zoom-input" type="number" onInput={change} onChange={event => event.target.value = config.zoom.value}/>%</label>
            <button type="button" className="command" data-zoom="in" onClick={() => zoomCommands.in.run(page.viewport)} title="Zoom in" aria-label="Zoom in">{icon('plus')}</button>
            <button type="button" className="command" onClick={() => zoomCommands.fit.run(page.viewport)}>Fit</button>
        </>
    )
}

export default class Footer extends GenComponent {
    state = {open: false, offscreen: false}
    toggle = () => this.setState(({open}) => ({open: !open}))

    render({page}) {
        const {open} = this.state
        return (
            <>
                <div className="view-controls">
                    <aside className="minimap" id="minimap" aria-label="Canvas overview" hidden={!open}
                        ref={map => this.map = map} onPointerDown={event => this.start(event)}
                        onPointerMove={event => {
                            if (this.drag?.id === event.pointerId) {
                                this.pan(event)
                            }
                        }}
                        onPointerUp={this.finish} onPointerCancel={this.finish} onLostPointerCapture={this.finish}>
                        <canvas ref={canvas => this.canvas = canvas}/>
                        <span className="minimap-viewport" ref={viewport => this.viewport = viewport}/>
                    </aside>
                    <ZoomMenu page={page} open={open} toggle={this.toggle}/>
                    <div className="history" role="group" aria-label="History"/>
                </div>
                {this.state.offscreen && (
                    <button type="button" className="return-to-content" onClick={() => {
                        page.viewport.fit()
                        page.canvas.focus({preventScroll: true})
                    }}>{icon('fit')}Return to content</button>
                )}
            </>
        )
    }

    finish = event => {
        if (this.drag?.id === event.pointerId) {
            if (event.type === 'pointerup') {
                this.pan(event)
            }

            this.release()
            this.refresh()
        }
    }

    componentDidUpdate(_previousProps, previousState) {
        if (!this.state.open) {
            this.release()
        } else if (!previousState.open) {
            this.refresh()
        }
    }

    componentWillUnmount() {
        this.release()
    }

    componentDidMount() {
        this.listen(document, 'keydown', event => {
            if (this.state.open && event.key === 'Escape' && !event.defaultPrevented && !this.scene.optimizer.drawing
                && !this.scene.page.viewport.pan && !event.target.closest('dialog, [contenteditable], input')) {
                event.preventDefault()
                event.stopPropagation()
                this.setState({open: false})
            }
        })

        this.listen(window, 'blur', () => {
            if (this.drag) {
                this.release()
                this.refresh()
            }
        })
    }

    get visibleArea() {
        const {panel, page} = this.scene
        const {x, y, zoom} = panel.view
        const w = page.canvas.width * 100 / zoom / page.ratio
        const h = page.canvas.height * 100 / zoom / page.ratio
        return {x, y, w, h}
    }

    updateVisibility(view = this.visibleArea) {
        const {page} = this.scene
        const offscreen = !page.textControl.inputOpen && page.viewport.needsReturn(view)
        if (offscreen !== this.state.offscreen) {
            this.setState({offscreen})
        }
    }

    refresh() {
        if (this.scene.optimizer.drawing) {
            return
        }

        const view = this.visibleArea
        this.updateVisibility(view)
        if (!this.state.open) {
            return
        }

        if (!this.map.clientWidth) {
            this.setState({open: false})
            return
        }

        const {panel} = this.scene
        const {x, y, w, h} = view
        if (this.drag && this.drag.panel !== panel) {
            this.release()
        }

        if (!this.drag) {
            this.transform = projection(this.canvas, view, viewportBounds(panel.shapes))
            paint(this.canvas, panel, this.transform)
        }

        const {scale, dx, dy} = this.transform
        const width = Math.max(6, w * scale)
        const height = Math.max(6, h * scale)
        const left = (x + w / 2) * scale + dx - width / 2
        const top = (y + h / 2) * scale + dy - height / 2
        Object.assign(this.viewport.style, {
            width: width + 'px',
            height: height + 'px',
            left: left + 'px',
            top: top + 'px',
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
