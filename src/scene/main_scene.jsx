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
    autosavePaused = false

    constructor(optimizer, run) {
        super(optimizer)
        this.run = run
        this.message = new GenMessage()
        this.panel = {
            id: newId(),
            name: 'Whiteboard.png',
            shapes: [],
            view: {x: 0, y: 0, zoom: 100},
            paper: {color: '#ffffff', grid: false},
        }

        const shapeControl = ShapeControls.new(this).addElement()
        const textControl = TextControls.new(this, shapeControl).addElement()
        this.page = PageConfigControls.new(this, textControl, shapeControl)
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

    pauseAutosave(reason) {
        if (this.autosavePaused) {
            return
        }

        this.autosavePaused = true
        this.message.show('error', <>{reason}<button type="button" onClick={this.page.boardFiles.save}>Save board</button></>, 0)
    }

    syncWelcome() {
        const empty = !this.panel.shapes.length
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

    afterFrame(frame) {
        // During a pan, edits save at their own boundaries without snapshotting every pointer move.
        if (!this.page.viewport.pan || this.page.textControl.inputOpen) {
            this.saveDraft(frame)
        }
    }

    unmount() {
        this.page.cancelGesture()
        this.saveDraft?.()
        this.page.textControl.closeInput()
        this.message.unmount()
        super.unmount()
    }

    async restore() {
        const example = await bindExamples(this)
        const saveDraft = await restoreDraft(this, example)
        if (this.lifetime.signal.aborted) {
            return
        }

        this.saveDraft = saveDraft
        this.page.showBoard(this.panel, this.initialSelection)
        delete this.initialSelection
        this.page.bindFileInput()
    }
}
