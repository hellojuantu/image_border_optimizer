import {loadSettings} from './config/settings'
import {persistedConfig} from './config/config'
import "./public/css/message.css"
import "./public/css/dialog.css"
import "./public/css/editor.css"
import {createRef, GenComponent, GenOptimizer} from '@inktack/gen-optimizer'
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

async function start(run, {canvas, area, wrapper}) {
    loadSettings()
    const optimizer = new GenOptimizer(canvas.current, {
        keyboardTarget: window,
        area: area.current,
        wrapper: wrapper.current,
        pixelRatio: () => persistedConfig.HIDPI_CANVAS_ENABLED.value === 'true' ? window.devicePixelRatio || 1 : 1,
    })

    const scene = new MainScene(optimizer, run)
    bindTheme(scene)
    bindKeyboardFocus(scene)
    await optimizer.runWithScene(scene)
}

class Workspace extends GenComponent {
    state = {opening: true, tasks: []}
    surface = {canvas: createRef(), area: createRef(), wrapper: createRef()}
    editor = <App surface={this.surface}/>

    componentDidMount() {
        start(this.run, this.surface).then(() => this.setState({opening: false})).catch(error => {
            this.setState({failed: true})
            window.reportError(error)
        })
    }

    run = async (label, action) => {
        const id = Symbol(label)
        this.setState(({tasks}) => ({tasks: [...tasks, {id, label}]}))
        const progress = percent => this.setState(({tasks}) => ({
            tasks: tasks.map(task => task.id === id ? {...task, percent} : task),
        }))

        try {
            return await action(progress)
        } finally {
            this.setState(({tasks}) => ({tasks: tasks.filter(task => task.id !== id)}))
        }
    }

    render() {
        const {opening, tasks, failed} = this.state
        if (failed) {
            return (
                <div className="startup-error" role="alert">
                    InkTack could not open.
                    <button type="button" onClick={() => location.reload()}>Reload</button>
                </div>
            )
        }

        const task = tasks.at(-1)
        const busy = opening || !!task
        return (
            <>
                <div id="app" className="home" aria-busy={busy} inert={opening}>{this.editor}</div>
                {busy && <div className="activity">
                    <div role="progressbar" aria-label={task?.label ?? 'Opening InkTack'} aria-valuenow={task?.percent}
                        style={{width: task?.percent == null ? null : task.percent + '%'}}/>
                </div>}
            </>
        )
    }
}

new Workspace().mount(document.getElementById('workspace'))
