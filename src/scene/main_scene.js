import {config, createFrame} from '../config/config'
import {bindExamples} from '../components/examples'
import BoardSettings from '../components/board_settings'
import Welcome from '../components/welcome'
import CommandMenu from '../components/command_menu'
import Minimap from '../components/minimap'
import MobilePanels from '../components/mobile'
import {childSlot, GenScene} from '@inktack/gen-optimizer'
import GenMessage from '../gen_optimizer/gen_message'
import {restoreDraft} from "./draft"
import TextControls from "../controls/text_controls"
import PanelControls from "../controls/panel_controls"
import ShapeControls from "../controls/shape_controls"
import PageConfigControls from "../controls/page_config_controls"

export default class MainScene extends GenScene {
    constructor(optimizer) {
        super(optimizer)
        this.message = new GenMessage()
        const board = this.createPanel()
        board.image.dataset.name = 'Whiteboard.png'
        this.panels = [board]
        const imageControl = PanelControls.new(this).addElement()
        const shapeControl = ShapeControls.new(this).addElement()
        const textControl = TextControls.new(this, shapeControl).addElement()
        this.page = PageConfigControls.new(this, imageControl, textControl, shapeControl)
        const mobile = this.bindComponent('mobile', new MobilePanels(this)).buildWith()
        const menu = this.bindComponent('menu', new CommandMenu(this, '.menu-trigger', {
            beforeOpen: () => {
                document.querySelector('[data-value="config.penClearButton"]').hidden = !this.panel.shapes.length && !textControl.inputOpen
            },
        })).buildWith()

        this.renderBoardSettings = childSlot(menu, () => new BoardSettings(this))
        this.bindComponent('zoom', new CommandMenu(this, '[data-zoom-menu]', {
            inline: mobile.compact,
            beforeOpen: () => {
                document.querySelector('[data-zoom-selection]').disabled = !shapeControl.selection.items.size
            },
        })).buildWith()

        this.bindComponent('minimap', new Minimap(this)).buildWith()
    }

    bindActions(selector, type, actions, signal = this.lifetime.signal) {
        for (const element of document.querySelectorAll(selector)) {
            element.addEventListener(type, event => {
                const target = event.target.closest('[data-value]')
                if (target && element.contains(target) && Object.hasOwn(actions, target.dataset.value)) {
                    actions[target.dataset.value](target, event)
                    this.optimizer.requestDraw()
                }
            }, {signal})
        }
    }

    get panel() {
        return this.panels[config.index.value]
    }

    createPanel(image, preset) {
        if (!image) {
            image = new Image(config.canvasWidth.default, config.canvasHeight.default)
            image.dataset.type = 'default_blank'
            image.dataset.name = `Canvas ${(this.panels?.length || 0) + 1}.png`
        }

        return {
            image, width: image.width, height: image.height, frame: createFrame(preset), shapes: [],
            view: {x: 0, y: 0, zoom: image.file ? null : 100},
            paper: {color: '#ffffff', grid: false},
        }
    }

    coordinates(event) {
        const {view} = this.panel
        const zoom = config.zoom.value / 100
        return {x: view.x + event.offsetX / zoom, y: view.y + event.offsetY / zoom}
    }

    blocksDrawing() {
        return !!this.page.viewport.pan
    }

    autosavePaused(reason) {
        const alert = this.message.show('error', reason, 0)
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = 'Save board'
        this.listen(button, 'click', this.page.boardFiles.save)
        alert.append(button)
    }

    syncWelcome() {
        const empty = !this.panel.image.file && !this.panel.shapes.length
        if (empty && !this.getComponent('welcome') && this.tool === 'select' && !this.page.textControl.inputOpen) {
            this.bindComponent('welcome', new Welcome(this)).buildWith()
        } else if (!empty) {
            this.unbindComponent('welcome')
        }
    }

    afterDraw() {
        this.getComponent('minimap').refresh()
    }

    afterFrame() {
        this.saveDraft?.()
    }

    unmount() {
        this.page.cancelGesture()
        this.saveDraft?.()
        this.page.textControl.closeInput()
        this.message.stack.remove()
        super.unmount()
    }

    async restore() {
        const example = await bindExamples(this)
        const index = await restoreDraft(this, example)
        if (this.lifetime.signal.aborted) {
            return
        }

        this.page.switchPanel(index)
        if (this.initialSelection) {
            this.page.shapeControl.select(this.initialSelection)
            delete this.initialSelection
        }
    }
}
