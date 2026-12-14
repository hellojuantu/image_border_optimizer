import {GenScene} from '@inktack/gen-optimizer'

import {config} from '../config/config'
import {bindExamples} from '../components/examples.jsx'
import Welcome from '../components/welcome'
import GenMessage from '../gen_optimizer/gen_message'
import {restoreDraft} from './draft'
import TextControls from '../controls/text_controls'
import {prepareBoard} from '../controls/board'
import {newId} from '../gen_optimizer/gen_utils'
import ShapeControls from '../controls/shape_controls'
import PageConfigControls from '../controls/page_config_controls'

export default class MainScene extends GenScene {
    constructor(optimizer, run) {
        super(optimizer)
        this.run = run
        this.message = new GenMessage()
        this.panels = [this.createPanel('Whiteboard.png')]
        const shapeControl = ShapeControls.new(this).addElement()
        const textControl = TextControls.new(this, shapeControl).addElement()
        this.page = PageConfigControls.new(this, textControl, shapeControl)
    }

    get panel() {
        return this.panels[config.index.value]
    }

    nextCanvasName() {
        const names = new Set(this.panels.map(panel => panel.name.toLowerCase()))
        let index = this.panels.length + 1
        while (names.has(`canvas ${index}.png`)) {
            index++
        }

        return `Canvas ${index}.png`
    }

    createPanel(name = this.nextCanvasName(), id = newId()) {
        return {
            id,
            name,
            shapes: [],
            view: {x: 0, y: 0, zoom: 100},
            paper: {color: '#ffffff', grid: false},
        }
    }

    draw() {
        prepareBoard(this.page)
        super.draw()
    }

    coordinates(event) {
        const point = this.optimizer.canvasPoint(event)
        const {view} = this.panel
        const zoom = config.zoom.value / 100
        return {x: view.x + point.x / zoom, y: view.y + point.y / zoom}
    }

    blocksDrawing() {
        return !!this.page.viewport.pan
    }

    autosavePaused(reason) {
        this.message.show('error', <>{reason}<button type="button" onClick={this.page.boardFiles.save}>Save board</button></>, 0)
    }

    syncWelcome() {
        const empty = this.panels.length === 1 && !this.panel.shapes.length
        if (!empty || this.tool !== 'select' || this.page.textControl.inputOpen) {
            this.unbindComponent('welcome')
        } else if (this.page.viewport.pan) {
            this.page.viewport.pan.restoreWelcome = true
        } else if (!this.getComponent('welcome')) {
            this.bindComponent('welcome', new Welcome(this)).mount(document.getElementById('onboarding'))
        }
    }

    afterDraw() {
        this.getComponent('footer').refresh()
    }

    afterFrame() {
        this.saveDraft()
    }

    unmount() {
        this.page.cancelGesture()
        this.getComponent('attribute').commitEdit()
        this.saveDraft?.()
        this.page.textControl.closeInput()
        this.message.unmount()
        super.unmount()
    }

    async restore() {
        const example = await bindExamples(this)
        const restored = await restoreDraft(this, example)
        if (this.lifetime.signal.aborted) {
            return
        }

        this.saveDraft = restored.saveDraft
        this.page.switchPanel(restored.index)
        this.page.bindFileInput()
        if (this.initialSelection) {
            this.page.shapeControl.select(this.initialSelection)
            delete this.initialSelection
        }
    }
}
