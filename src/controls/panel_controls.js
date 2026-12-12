import {prepareBoard} from './board'
import {drawingBounds, drawBackground} from '../scene/render'
import GenControls from "../gen_optimizer/gen_controls"

export default class PanelControls extends GenControls {
    delete(index) {
        this.panels.splice(index, 1)
    }

    draw() {
        prepareBoard(this.scene.page)
        if (!this.panel.image.file) {
            return
        }

        const {context, panel} = this
        const bounds = drawingBounds(panel)
        context.save()
        context.beginPath()
        context.rect(0, 0, bounds.w, bounds.h)
        context.clip()
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, bounds.w, bounds.h)
        drawBackground(context, panel, bounds, context.getTransform().a)
        context.restore()
    }

    configAttribute() {
        const {image, frame, paper} = this.panel
        if (image.file) {
            return Object.fromEntries(Object.entries(frame).map(([key, field]) => ['config.' + key, field]))
        }

        return {
            'board.color': {label: 'Background', type: 'color', value: paper.color},
            'board.grid': {label: 'Grid', options: ['Off', 'Dots'], value: paper.grid ? 'Dots' : 'Off'},
        }
    }
}
