import MobilePanels from './components/mobile'
import FileMenu from "./components/file_menu"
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

    for (const badge of document.querySelectorAll('.github-badge img')) {
        const fallback = () => badge.replaceWith(document.createTextNode(badge.alt))
        badge.addEventListener('error', fallback)
        if (badge.complete && !badge.naturalWidth) {
            fallback()
        }
    }
    GenOptimizer.instance(async optimizer => {
        const scene = MainScene.new(optimizer)
        scene.bindComponent('menu', new FileMenu(scene)).buildWith()
        scene.bindComponent('mobile', new MobilePanels(scene)).buildWith()
        await optimizer.runWithScene(scene)
        if (scene.initialSelection) {
            scene.page.shapeControl.select(scene.initialSelection)
            delete scene.initialSelection
        }
    })
}

__main()

