import {GenComponent} from '@inktack/gen-optimizer'
import {icon} from './icons'
import {config} from '../config/config'
import Sortable from 'sortablejs'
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
            onStart: () => this.control.savePanel(),
            onEnd: ({oldIndex, newIndex}) => {
                if (oldIndex !== newIndex) {
                    this.control.movePanel(oldIndex, newIndex)
                }

                this.control.switchPanel(newIndex)
            },
        })

        this.onCleanup(() => sortable.destroy())
    }

    deleteImageWithDialog(delId) {
        if (this.control.panels.length === 1) {
            return
        }

        const dialog = openDialog('Delete this canvas?', 'Delete', () => {
            const active = config.index.value
            if (delId === active) {
                this.control.textControl.closeInput()
            }

            this.control.panelControl.delete(delId)
            if (delId === active) {
                this.control.switchPanel(Math.max(0, active - 1))
            } else {
                if (delId < active) {
                    config.index.value--
                }

                this.buildWith()
            }

            this.control.optimizer.requestDraw()
            this.scene.message.success('Canvas deleted')
        }, {
            compact: true,
            destructive: true,
            children: <p>{this.control.panels[delId].image.dataset.name}</p>,
        })

        dialog.show()
    }

    renameCanvas(image) {
        let input
        const validate = event => {
            dialog.submit.disabled = !event.target.value.trim().replace(/\.png$/i, '').trim()
        }

        const dialog = openDialog('Rename canvas', 'Rename', () => {
            const value = input.value.trim()
            image.dataset.name = /\.png$/i.test(value) ? value : value + '.png'
            this.buildWith()
        }, {
            compact: true,
            submitValue: 'action.updateConfig',
            children: (
                <input className="gen-input" id="pop-tips-input" aria-label="File name"
                    autoComplete="off" required autoFocus value={image.dataset.name}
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
        const {image} = panel
        const {name} = image.dataset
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
                this.renameCanvas(image)
            }
        }

        return (
            <div key={panel} className={active ? 'image-block image-active' : 'image-block'}
                data-index={index} data-value="config.index" onClick={select}>
                <i className="image-handle" title="Drag to reorder canvases" aria-hidden="true">{icon('grip')}</i>
                <button type="button" className="image-name" aria-keyshortcuts="F2 Enter" aria-current={active}
                    title={name + ' · Double-click or press Enter to rename'} onDoubleClick={rename} onKeyDown={rename}>
                    {name}
                </button>
                <PanelAction label="Export PNG" symbol="download" value="action.download" run={() => control.downloadImages(index)}/>
                <PanelAction label="Copy image" symbol="copy" value="action.copyImage" run={() => control.copyImage(index)}/>
                <PanelAction label="Delete canvas" symbol="delete" value="action.delete" run={() => this.deleteImageWithDialog(index)}/>
            </div>
        )
    }
}

function PanelAction({label, symbol, value, run}) {
    const invoke = event => {
        event.stopPropagation()
        run()
        if (event.detail) {
            event.currentTarget.blur()
        }
    }

    return (
        <button type="button" aria-label={label} title={label} data-value={value} onClick={invoke}>
            {icon(symbol)}
        </button>
    )
}
