import GenComponent from '../gen_optimizer/gen_component'
import {createChoice} from './choice'
import {colorControl} from './color_picker'

export default class BoardSettings extends GenComponent {
    setupEvents() {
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
            <div class="property-row"><label for="board-grid">Grid</label></div>`

        colorControl('board.color', {label: 'Background', value: paper.color}, root.firstElementChild, root, 'board-color')
        const grid = createChoice({
            label: 'Grid', name: 'grid', value: paper.grid ? 'Dots' : 'Off',
            options: [['Off', 'Off'], ['Dots', 'Dots']],
        })

        grid.querySelector('button').id = 'board-grid'
        root.lastElementChild.append(grid)
        this.listen(root, 'input', ({target}) => {
            if (target.name === 'color') {
                paper.color = target.value
            } else if (target.name === 'grid') {
                paper.grid = target.value === 'Dots'
            } else {
                return
            }

            this.scene.optimizer.requestDraw()
        })
    }
}
