import {createRoot, GenComponent} from '@inktack/gen-optimizer'
import {ColorControl} from './color_picker'

export default class BoardSettings extends GenComponent {
    host = document.querySelector('.board-settings')
    root = createRoot(this.host)

    componentDidMount() {
        this.host.hidden = false
        this.onCleanup(() => {
            this.host.querySelector(':popover-open')?.hidePopover()
            this.root.unmount()
            this.host.hidden = true
        })
    }

    render() {
        const {paper} = this.scene.panel
        const set = (name, value) => {
            paper[name] = value
            this.forceUpdate()
            this.scene.optimizer.requestDraw()
        }

        this.root.render(
            <>
                <ColorControl id="board-color" fieldKey="board.color" field={{label: 'Background', value: paper.color}}
                    onChange={value => set('color', value)}/>
                <div className="property-row">
                    <label htmlFor="board-grid">Grid</label>
                    <button id="board-grid" type="button" role="switch" aria-checked={paper.grid}
                        onClick={() => set('grid', !paper.grid)}/>
                </div>
            </>
        )
    }
}
