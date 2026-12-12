import {loadSettings} from './config/settings'
import {persistedConfig} from './config/config'
import "./public/css/message.css"
import "./public/css/dialog.css"
import "./public/css/editor.css"
import GenOptimizer from "./gen_optimizer/gen_optimizer"
import MainScene from "./scene/main_scene"
import {icon} from "./components/icons"

async function main() {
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
    loadSettings()
    const optimizer = new GenOptimizer(document.getElementById('id-canvas'), {
        area: document.getElementById('id-canvas-area'),
        wrapper: document.getElementById('id-canvas-wrapper'),
        pixelRatio: () => persistedConfig.HIDPI_CANVAS_ENABLED.value === 'true' ? window.devicePixelRatio || 1 : 1,
    })
    await optimizer.runWithScene(new MainScene(optimizer))
    document.getElementById('id-loading-area').classList.add('hide')
}

main()
