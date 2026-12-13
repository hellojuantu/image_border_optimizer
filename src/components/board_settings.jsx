import {GenComponent} from '@inktack/gen-optimizer'
import {ColorControl} from './color_picker'

export default class BoardSettings extends GenComponent {
    render({scene}) {
        const {paper} = scene.panel
        const set = (name, value) => {
            paper[name] = value
            this.forceUpdate()
            scene.getComponent('welcome')?.forceUpdate()
            scene.optimizer.requestDraw()
        }

        return (
            <div className="board-settings">
                <ColorControl id="board-color" fieldKey="board.color" field={{label: 'Background', value: paper.color}}
                    onChange={value => set('color', value)}/>
                <div className="property-row">
                    <label htmlFor="board-grid">Grid</label>
                    <button id="board-grid" type="button" role="switch" aria-checked={paper.grid}
                        onClick={() => set('grid', !paper.grid)}/>
                </div>
            </div>
        )
    }
}
