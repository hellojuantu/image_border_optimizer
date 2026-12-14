import {GenComponent} from '@inktack/gen-optimizer'

import {shortcutLabel} from '../controls/shortcuts'
import {icon} from './icons'

import '../public/css/selection.css'

export class UnlockButton extends GenComponent {
    refresh(bounds) {
        if (bounds || this.props) {
            this.buildWith(bounds)
        }
    }

    unlock = () => {
        const {shapeControl, canvas} = this.scene.page
        if (shapeControl.selection.hasLocked) {
            shapeControl.toggleLock()
            canvas.focus({preventScroll: true})
        }
    }

    render(bounds) {
        if (!bounds) {
            return null
        }

        const {view} = this.scene.panel
        const {viewport, canvasArea} = this.scene.page
        const scale = view.zoom / 100
        const x = (bounds.x - view.x) * scale
        const y = (bounds.y - view.y) * scale
        const bottom = y + bounds.h * scale
        if (x > canvasArea.clientWidth || y > canvasArea.clientHeight || x + bounds.w * scale < 0 || bottom < 0) {
            return null
        }

        const area = viewport.visibleArea()
        const size = 40
        const minY = area.y - area.height / 2
        const maxY = area.y + area.height / 2 - size
        const above = y - size - 8
        const left = Math.max(area.x - area.width / 2, Math.min(x, area.x + area.width / 2 - size))
        const top = Math.max(minY, Math.min(maxY, above >= minY ? above : bottom + 8))
        return (
            <button type="button" className="canvas-unlock" title="Unlock selection" aria-label="Unlock selection"
                style={{left: left + 'px', top: top + 'px', width: size + 'px'}} onClick={this.unlock}>
                {icon('lock')}
            </button>
        )
    }
}

const arrangement = [
    ['start', 'Align left', 'Align top', 'M3 3v18M7 6h14v4H7zM7 14h9v4H7z'],
    ['center', 'Align horizontal centers', 'Align vertical centers', 'M12 2v4m0 4v4m0 4v4M3 6h18v4H3zM7 14h10v4H7z'],
    ['end', 'Align right', 'Align bottom', 'M21 3v18M3 6h14v4H3zM8 14h9v4H8z'],
    ['distribute', 'Distribute horizontally', 'Distribute vertically', 'M3 4v16M21 4v16M9 6h6v12H9z'],
]

function Arrangement({axis, count, arrange}) {
    const horizontal = axis === 'x'
    return (
        <div className="arrangement" role="group" aria-label={horizontal ? 'Horizontal arrangement' : 'Vertical arrangement'}>
            {arrangement.map(([action, x, y, path]) => {
                if (action === 'distribute' && count < 3) {
                    return null
                }

                const title = horizontal ? x : y
                return (
                    <button key={action} type="button" title={title} aria-label={title} onClick={() => arrange(axis, action)}>
                        <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
                            <path transform={horizontal ? null : 'rotate(90 12 12)'} d={path}/>
                        </svg>
                    </button>
                )
            })}
        </div>
    )
}

function ActionButton({label, symbol, shortcut, ...props}) {
    const title = shortcut ? label + ' (' + shortcutLabel(shortcut) + ')' : label
    return <button type="button" title={title} aria-label={label} {...props}>{icon(symbol)}</button>
}

function Layers({control}) {
    const back = control.canMoveSelection(1)
    const front = control.canMoveSelection(-1)
    return (
        <div role="group" aria-label="Layers">
            Layers
            <div className="image-buttons">
                <ActionButton label="Send to back" symbol="back" disabled={!back} onClick={() => control.moveSelection(1, {toEdge: true})}/>
                <ActionButton label="Send backward" symbol="backward" disabled={!back} onClick={() => control.moveSelection(1)}/>
                <ActionButton label="Bring forward" symbol="forward" disabled={!front} onClick={() => control.moveSelection(-1)}/>
                <ActionButton label="Bring to front" symbol="front" disabled={!front} onClick={() => control.moveSelection(-1, {toEdge: true})}/>
            </div>
        </div>
    )
}

export function SelectionBar({control, children}) {
    const {selection} = control
    const groups = selection.groups.size
    const locked = selection.hasLocked
    const arrange = (axis, action) => {
        selection.arrange(axis, action)
        control.optimizer.requestDraw()
    }

    return (
        <section className="selection-bar">
            {!locked && groups > 1 && (
                <div role="group" aria-label="Align">
                    Align
                    {['x', 'y'].map(axis => <Arrangement key={axis} axis={axis} count={groups} arrange={arrange}/>)}
                </div>
            )}
            {!locked && <Layers control={control}/>}
            <div role="group" aria-label="Actions">
                Actions
                <div className="image-buttons">
                    {!locked && <ActionButton label="Duplicate" symbol="copy" shortcut="duplicate" onClick={() => control.duplicateSelection()}/>}
                    {!locked && selection.canGroup && (
                        <ActionButton label="Group" symbol="group" shortcut="group" onClick={() => control.changeGrouping(true)}/>
                    )}
                    {!locked && selection.canUngroup && (
                        <ActionButton label="Ungroup" symbol="ungroup" shortcut="ungroup" onClick={() => control.changeGrouping(false)}/>
                    )}
                    <ActionButton label={locked ? 'Unlock' : 'Lock'} symbol={locked ? 'unlock' : 'lock'}
                        shortcut="lock" onClick={() => control.toggleLock()}/>
                    {!locked && <ActionButton label="Delete" symbol="delete" shortcut="delete" onClick={() => control.deleteSelection()}/>}
                </div>
                {children && <div className="image-actions">{children}</div>}
            </div>
        </section>
    )
}
