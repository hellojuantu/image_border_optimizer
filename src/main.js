import "./public/css/datatable.css"
import "./public/css/app.css"
import "./public/css/message.css"
import "./public/css/element-ui.css"
import "./public/css/dialog.css"
import "./public/css/editor.css"
import GenOptimizer from "./gen_optimizer/gen_optimizer"
import MainScene from "./scene/main_scene"

function __main() {
    GenOptimizer.instance(function (o) {
        let scene = MainScene.new(o)
        o.runWithScene(scene)
    })
}

__main()

