import {GenComponent} from '@inktack/gen-optimizer'
import {colorControl} from './color_picker'

export default class BoardSettings extends GenComponent {
    componentDidMount() {
        const root = document.querySelector('.board-settings')
        const {paper} = this.scene.panel
        root.hidden = false
        this.onCleanup(() => {
            root.querySelector(':popover-open')?.hidePopover()
            root.replaceChildren()
            root.hidden = true
        })

        root.innerHTML = `
            <div class="property-row"><label for="board-color">Background</label></div>
            <div class="property-row">
                <label for="board-grid">Grid</label>
                <button id="board-grid" type="button" role="switch" aria-checked="${paper.grid}"></button>
            </div>`

        colorControl('board.color', {label: 'Background', value: paper.color}, root.firstElementChild, root, 'board-color')
        const grid = root.querySelector('#board-grid')
        this.listen(grid, 'click', () => {
            paper.grid = !paper.grid
            grid.setAttribute('aria-checked', String(paper.grid))
            this.scene.optimizer.requestDraw()
        })

        this.listen(root, 'input', ({target}) => {
            if (target.name === 'color') {
                paper.color = target.value
                this.scene.optimizer.requestDraw()
            }
        })
    }
}
