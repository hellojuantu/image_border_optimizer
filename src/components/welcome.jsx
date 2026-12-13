import {GenComponent} from '@inktack/gen-optimizer'
import {icon} from './icons'
import {compact} from './mobile'
import '../public/css/welcome.css'

function contrast(color) {
    const [r, g, b] = color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
    const light = [r, g, b].map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
    const luminance = .2126 * light[0] + .7152 * light[1] + .0722 * light[2]
    return luminance < .18 ? 'welcome dark-paper' : luminance < .92 ? 'welcome tinted-paper' : 'welcome'
}

export default class Welcome extends GenComponent {
    render() {
        const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
        return (
            <aside className={contrast(this.scene.panel.paper.color)} aria-label="Getting started">
                <div className="welcome-content">
                    <h1><span className="ink-logo">InkTack</span></h1>
                    <p className="welcome-desktop">Drop an image, paste, or draw.</p>
                    <p className="welcome-touch">Tap a tool or open an image.</p>
                    <div className="welcome-actions">
                        <button type="button" onClick={() => document.getElementById('image-upload-input').click()}>
                            {icon('image')}Open images
                        </button>
                        <button type="button" onClick={() => document.getElementById('board-upload').click()}>
                            {icon('open')}Open board<kbd aria-hidden="true">{modifier}O</kbd>
                        </button>
                        <a href="?examples">{icon('examples')}Browse examples</a>
                    </div>
                </div>
            </aside>
        )
    }

    componentDidMount() {
        const app = document.getElementById('app')
        const toggle = app.querySelector('[data-focus-mode]')
        const panels = show => {
            app.classList.toggle('starting', !show)
            toggle.title = show ? 'Focus mode' : 'Show panels'
            toggle.setAttribute('aria-label', toggle.title)
        }

        const layout = () => panels(compact.matches || app.classList.contains('focus-mode'))
        layout()
        this.listen(compact, 'change', layout)
        this.onCleanup(() => panels(true))
    }
}
