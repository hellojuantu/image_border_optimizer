import GenScene from "../gen_optimizer/gen_scene"
import {restoreDraft} from "./draft"
import TextControls from "../controls/text_controls"
import PanelControls from "../controls/panel_controls"
import ShapeControls from "../controls/shape_controls"
import PageConfigControls from "../controls/page_config_controls"

export default class MainScene extends GenScene {
    constructor(optimizer) {
        super(optimizer)
        this.setup()
    }

    setup() {
        let imageControl = PanelControls.new(this).addElement()
        let shapeControl = ShapeControls.new(this).addElement()
        let textControl = TextControls.new(this, shapeControl).addElement()
        this.page = PageConfigControls.new(this, imageControl, textControl, shapeControl)
    }

    async restore() {
        const index = await restoreDraft(this)
        this.page.switchPanel(index)
    }
}
