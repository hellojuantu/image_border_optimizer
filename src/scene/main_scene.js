import GenScene from "../gen_optimizer/gen_scene"
import {restoreDraft} from "./draft"
import TextControls from "../controls/text_controls"
import PanelControls from "../controls/panel_controls"
import PenControls from "../controls/pen_controls"
import ShapeControls from "../controls/shape_controls"
import PageConfigControls from "../controls/page_config_controls"

export default class MainScene extends GenScene {
    constructor(optimizer) {
        super(optimizer)
        this.setup()
    }

    setup() {
        let imageControl = PanelControls.new(this).addElement()
        let penControl = PenControls.new(this).addElement()
        let shapeControl = ShapeControls.new(this).addElement()
        let textControl = TextControls.new(this, shapeControl).addElement()
        this.page = PageConfigControls.new(this, imageControl, penControl, textControl, shapeControl)
    }

    async restore() {
        try {
            return await restoreDraft(this)
        } catch {
            this.message.warning('Browser storage is unavailable. Export your work before leaving.')
            return 0
        }
    }
}
