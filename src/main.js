import "./public/css/message.css"
import "./public/css/dialog.css"
import "./public/css/editor.css"
import GenOptimizer from "./gen_optimizer/gen_optimizer"
import MainScene from "./scene/main_scene"
import {icon} from "./components/icons"

function __main() {
    for (const element of document.querySelectorAll('[data-icon]')) {
        element.innerHTML = icon(element.dataset.icon)
    }
    GenOptimizer.instance(function (o) {
        let scene = MainScene.new(o)
        o.runWithScene(scene)
    })
}

__main()

