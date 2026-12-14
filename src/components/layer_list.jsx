import {GenComponent, PureComponent} from '@inktack/gen-optimizer'
import {showContextMenu} from './context_menu'
import {icon} from './icons'
import Sortable from 'sortablejs'
import {layerId, layers} from '../scene/layers'

export default class LayerList extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.list = document.querySelector('.layer-list')
        this.labels = new WeakMap()
    }

    mount() {
        return super.mount(this.list)
    }

    componentDidMount() {
        const {canvas, shapeControl} = this.control
        this.listen(canvas, 'contextmenu', event => {
            const {x, y} = this.scene.coordinates(event)
            this.openMenu(event, shapeControl.selectionTarget(x, y), canvas)
        })

        this.listen(document, 'keydown', event => {
            if (event.target !== canvas && event.target !== document.body) {
                return
            }

            this.openMenu(event, shapeControl.selection.items.values().next().value, canvas)
        })

        const sortable = Sortable.create(this.list, {
            handle: '.layer-handle',
            onEnd: ({item, newIndex}) => {
                const {shapes} = shapeControl
                const index = shapes.findIndex(layer => this.labelFor(layer)?.parentElement === item)
                if (index >= 0 && index !== newIndex) {
                    this.move(shapes[index], newIndex)
                }
            },
        })

        this.syncSelection()
        this.onCleanup(() => {
            this.closeMenu?.()
            sortable.destroy()
            this.list.parentElement.hidden = true
            canvas.removeAttribute('aria-haspopup')
        })
    }

    openMenu(event, shape, trigger) {
        const keyboard = event.type === 'keydown'
        if (keyboard && event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) {
            return
        }

        const {shapeControl, optimizer, exporting} = this.control
        if (optimizer.drawing || exporting || shape?.isDeleted()) {
            return
        }

        event.preventDefault()
        if (shapeControl.crop) {
            shapeControl.finishCrop(true)
        }

        if (shape) {
            if (!this.select(shape, {preserve: true})) {
                return
            }

            if (!trigger.isConnected) {
                trigger = this.labelFor(shape)
            }
        } else if (this.control.textControl.inputOpen || shapeControl.selection.items.size) {
            this.control.setTool('select')
        }

        const rect = trigger.getBoundingClientRect()
        const anchored = keyboard || event.type === 'click'
        const x = anchored ? rect.left + rect.width / 2 : event.clientX
        const y = anchored ? rect.top + rect.height / 2 : event.clientY
        this.closeMenu?.()
        const canvasPointer = !shape && !keyboard
        const position = canvasPointer ? this.scene.coordinates(event) : null
        this.closeMenu = showContextMenu(this.control, trigger, x, y, position)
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

    move(shape, index) {
        if (!this.select(shape)) {
            return
        }

        this.control.shapeControl.moveLayer(shape, index)
        this.labelFor(shape)?.focus()
    }

    labelFor(shape) {
        return this.labels.get(shape)
    }

    componentDidUpdate() {
        this.syncSelection()
    }

    syncSelection() {
        const {shapes, selection} = this.control.shapeControl
        const empty = shapes.length === 0
        if (this.list.parentElement.hidden !== empty) {
            this.list.parentElement.hidden = empty
            this.control.views.toolbar()
        }

        if (selection.items.size === 1) {
            const active = this.labelFor(selection.items.values().next().value)
            if (this.list.contains(document.activeElement) && document.activeElement.matches('.layer-label')) {
                active?.focus({preventScroll: true})
            }

            active?.scrollIntoView({block: 'nearest'})
        }
    }

    render() {
        const {shapes, selection} = this.control.shapeControl
        const rows = []
        let first = 0
        while (first < shapes.length) {
            const group = selection.groupKey(shapes[first])
            let end = first + 1
            while (end < shapes.length && selection.groupKey(shapes[end]) === group) {
                end++
            }

            for (let index = first; index < end; index++) {
                rows.push(this.row(shapes[index], first - 1, end))
            }

            first = end
        }

        return rows
    }

    row(shape, above, below) {
        const {shapes, selection} = this.control.shapeControl
        const symbol = layerId(shape)
        const name = shape.image?.dataset.name || shape.label?.text || shape.text || layers[symbol].name
        const locked = !!shape.locked
        const target = index => {
            if (locked || !shapes[index] || (selection.contains(shape) && !selection.contains(shapes[index]))) {
                return null
            }

            return index
        }

        return (
            <LayerRow key={shape} list={this} shape={shape} symbol={symbol} name={name} locked={locked}
                selected={selection.items.has(shape)} grouped={!!shape.groupId} above={target(above)} below={target(below)}/>
        )
    }
}

class LayerRow extends PureComponent {
    componentDidUpdate(previous) {
        const {list, shape, name} = this.props
        if (previous.name !== name) {
            const button = list.labelFor(shape)
            if (button?.matches(':hover')) {
                this.updateTitle(button)
            }
        }
    }

    updateTitle(button) {
        const {name} = this.props
        const label = button.querySelector('span')
        const truncated = name.includes('\n') || label.scrollWidth > label.clientWidth
        button.title = truncated ? name : ''
    }

    render({list, shape, name, symbol, locked, grouped, selected, above, below}) {
        const lockTitle = locked ? 'Unlock layer' : 'Lock layer'
        const className = 'panel-row layer-row' + (grouped ? ' grouped' : '') + (locked ? ' locked' : '')
        const open = event => list.openMenu(event, shape, list.labelFor(shape))

        const toggle = event => {
            if (list.select(shape)) {
                list.control.shapeControl.toggleLock()
                event.currentTarget.focus({preventScroll: true})
            }
        }

        return (
            <div className={className} onContextMenu={open} onKeyDown={open}>
                <i className={locked ? null : 'layer-handle'} aria-hidden="true">{icon('grip')}</i>
                <button type="button" className="layer-label" aria-haspopup="menu"
                    ref={node => list.labels.set(shape, node)} onMouseEnter={event => this.updateTitle(event.currentTarget)}
                    aria-pressed={selected}
                    onClick={event => list.select(shape, {additive: event.shiftKey})}>
                    {icon(symbol)}<span>{name}</span>
                </button>
                <button type="button" className="layer-lock" title={lockTitle} aria-label={lockTitle} onClick={toggle}>
                    {icon(locked ? 'lock' : 'unlock')}
                </button>
                <button type="button" className="layer-move" aria-label="Move up" title="Move up"
                    disabled={above == null} onClick={() => list.move(shape, above)}>{icon('up')}</button>
                <button type="button" className="layer-move" aria-label="Move down" title="Move down"
                    disabled={below == null} onClick={() => list.move(shape, below)}>{icon('down')}</button>
                <button type="button" className="layer-actions" aria-label="Layer actions" aria-haspopup="menu"
                    onClick={event => list.openMenu(event, shape, event.currentTarget)}>
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.5"/>
                    </svg>
                </button>
            </div>
        )
    }
}
