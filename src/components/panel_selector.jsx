import {GenComponent} from '@inktack/gen-optimizer'
import Sortable from 'sortablejs'

import {icon} from './icons'
import {config} from '../config/config'
import {openDialog} from './dialog.jsx'

export default class PanelSelector extends GenComponent {
    constructor(control) {
        super(control.scene)
        this.control = control
        this.list = document.querySelector('.image-list')
    }

    mount() {
        return super.mount(this.list)
    }

    componentDidMount() {
        const sortable = Sortable.create(this.list, {
            draggable: '.image-block',
            handle: '.image-handle',
            ghostClass: 'image-ghost',
            swapThreshold: 1,
            fallbackTolerance: 3,
            onEnd: ({oldIndex, newIndex}) => {
                if (oldIndex !== newIndex) {
                    this.control.savePanel()
                    this.control.movePanel(oldIndex, newIndex)
                    this.control.switchPanel(newIndex)
                }
            },
        })

        this.onCleanup(() => sortable.destroy())
    }

    deleteCanvasWithDialog(delId) {
        if (this.control.panels.length === 1) {
            return
        }

        const dialog = openDialog('Delete this canvas?', 'Delete', () => {
            const active = config.index.value
            if (delId === active) {
                this.control.textControl.closeInput()
            }

            this.control.panels.splice(delId, 1)
            if (delId === active) {
                this.control.switchPanel(Math.max(0, active - 1))
            } else {
                if (delId < active) {
                    config.index.value--
                }

                this.buildWith()
                this.scene.syncWelcome()
                this.control.views.toolbar()
            }

            this.control.optimizer.requestDraw()
            this.scene.message.success('Canvas deleted')
        }, {
            compact: true,
            destructive: true,
            children: <p>{this.control.panels[delId].name}</p>,
        })

        dialog.show()
    }

    renameCanvas(panel) {
        let input
        const validate = event => {
            dialog.submit.disabled = !event.target.value.trim().replace(/\.png$/i, '').trim()
        }

        const dialog = openDialog('Rename canvas', 'Rename', () => {
            const value = input.value.trim()
            panel.name = /\.png$/i.test(value) ? value : value + '.png'
            this.buildWith()
        }, {
            compact: true,
            submitValue: 'action.updateConfig',
            children: (
                <input className="gen-input" id="pop-tips-input" aria-label="File name"
                    autoComplete="off" required autoFocus value={panel.name}
                    ref={node => input = node} onInput={validate}/>
            ),
        })

        dialog.show()
        input.setSelectionRange(0, input.value.replace(/\.png$/i, '').length)
    }

    render() {
        return this.control.panels.map((panel, index) => this.row(panel, index))
    }

    row(panel, index) {
        const {control} = this
        const {name} = panel
        const active = index === config.index.value
        const select = () => {
            if (!active) {
                control.savePanel()
                control.switchPanel(index)
            }
        }

        const rename = event => {
            if (event.type === 'dblclick' || event.key === 'Enter' || event.key === 'F2') {
                event.preventDefault()
                this.renameCanvas(panel)
            }
        }

        return (
            <div key={panel} className={'panel-row image-block' + (active ? ' image-active' : '')}
                data-index={index} data-value="config.index" onClick={select}>
                <i className="image-handle" title="Drag to reorder canvases" aria-hidden="true">{icon('grip')}</i>
                <button type="button" className="image-name" aria-keyshortcuts="F2 Enter" aria-current={active}
                    title={name + ' · Double-click or press Enter to rename'} onDoubleClick={rename} onKeyDown={rename}>
                    {name}
                </button>
                <button type="button" aria-label="Export canvas" title="Export canvas"
                    onClick={event => {
                        event.stopPropagation()
                        control.boardFiles.exportImage(event, panel)
                    }}>
                    {icon('download')}
                </button>
                <button type="button" aria-label="Delete canvas" title="Delete canvas" data-value="action.delete"
                    onClick={event => {
                        event.stopPropagation()
                        this.deleteCanvasWithDialog(index)
                    }}>
                    {icon('delete')}
                </button>
            </div>
        )
    }
}
