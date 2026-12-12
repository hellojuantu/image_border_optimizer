import GenScene from "../gen_optimizer/gen_scene"
import {e, log, toggleClass} from "../gen_optimizer/gen_utils";
import TextControls from "../controls/text_controls";
import PanelControls from "../controls/panel_controls";
import PenControls from "../controls/pen_controls";
import ShapeControls from "../controls/shape_controls";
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
        PageConfigControls.new(this, imageControl, penControl, textControl, shapeControl)
    }

    pageLoading() {
        window.addEventListener('beforeunload', function (event) {
            event.preventDefault();
            event.returnValue = '';
            let confirmationMessage = '确定要离开吗';
            (event || window.event).returnValue = confirmationMessage;
            return confirmationMessage;
        })

        document.onreadystatechange = () => {
            if (document.readyState === "complete") {
                log('____ complete')
                toggleClass(e("#id-loading-area"), "hide")
            }
        }
    }
}