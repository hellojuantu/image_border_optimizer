import {prepareBoard} from './board'
import {drawingBounds, drawBackground} from '../scene/render'
import GenControls from "../gen_optimizer/gen_controls"

export default class PanelControls extends GenControls {
    delete(index) {
        this.panels.splice(index, 1)
    }

    draw() {
        if (this.panel.view) {
            prepareBoard(this.scene.page)
            return
        }

        const bounds = drawingBounds(this.panel)
        this.optimizer.updateCanvasHW(bounds.h, bounds.w)
        drawBackground(this.context, this.panel, bounds, this.ratio)
    }

    configAttribute() {
        const {image, frame, view} = this.panel
        if (image.file) {
            return Object.fromEntries(Object.entries(frame).map(([key, field]) => ['config.' + key, field]))
        }

        const paper = this.panel.paper ??= {color: '#ffffff', transparent: true, grid: false}
        const background = {label: 'Background', type: 'color', value: paper.color}
        if (view) {
            return {
                'board.color': background,
                'board.grid': {label: 'Grid', options: ['Off', 'Dots'], value: paper.grid ? 'Dots' : 'Off'},
            }
        }

        const fields = {
            'board.transparent': {label: 'Canvas fill', options: ['Transparent', 'Solid'], value: paper.transparent ? 'Transparent' : 'Solid'},
        }
        if (!paper.transparent) {
            fields['board.color'] = background
        }

        return fields
    }
}
