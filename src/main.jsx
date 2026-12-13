import {loadSettings} from './config/settings'
import {persistedConfig} from './config/config'
import "./public/css/message.css"
import "./public/css/dialog.css"
import "./public/css/editor.css"
import {createRoot, GenOptimizer} from '@inktack/gen-optimizer'
import MainScene from "./scene/main_scene"
import {App} from './components/app'
import {bindTheme} from './components/theme'
import './public/css/theme.css'

function bindKeyboardFocus(scene) {
    const root = document.documentElement
    const reset = () => root.removeAttribute('data-navigating')
    scene.listen(document, 'pointerdown', reset, true)
    scene.listen(document, 'keydown', ({key}) => {
        if (key === 'Escape') {
            reset()
        } else if (key === 'Tab' || key.startsWith('Arrow') || key === 'Home' || key === 'End') {
            root.toggleAttribute('data-navigating', true)
        }
    }, true)
}

async function main() {
    createRoot(document.getElementById('app')).render(<App/>)
    loadSettings()
    const optimizer = new GenOptimizer(document.getElementById('id-canvas'), {
        keyboardTarget: window,
        area: document.getElementById('id-canvas-area'),
        wrapper: document.getElementById('id-canvas-wrapper'),
        pixelRatio: () => persistedConfig.HIDPI_CANVAS_ENABLED.value === 'true' ? window.devicePixelRatio || 1 : 1,
    })

    const scene = new MainScene(optimizer)
    bindTheme(scene)
    bindKeyboardFocus(scene)
    await optimizer.runWithScene(scene)
    document.getElementById('id-loading-area').classList.add('hide')
}

main()
