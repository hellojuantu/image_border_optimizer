import {GenComponent} from '@inktack/gen-optimizer'

import {shortcutLabel} from '../controls/shortcuts'
import {icon} from './icons'

import '../public/css/welcome.css'

function contrast(color) {
    const [r, g, b] = color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
    const light = [r, g, b].map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
    const luminance = .2126 * light[0] + .7152 * light[1] + .0722 * light[2]
    if (luminance < .18) {
        return 'welcome dark-paper'
    }

    return luminance < .92 ? 'welcome tinted-paper' : 'welcome'
}

export default class Welcome extends GenComponent {
    render() {
        const {pickers, boardFiles} = this.scene.page
        return (
            <aside className={contrast(this.scene.panel.paper.color)} aria-label="Getting started">
                <div className="welcome-content">
                    <h1><span className="ink-logo">InkTack</span></h1>
                    <p className="welcome-desktop">Start drawing or open a board.</p>
                    <p className="welcome-touch">Tap a tool to start drawing.</p>
                    <div className="welcome-actions">
                        <button type="button" onClick={() => pickers.images.current.click()}>
                            {icon('image')}Open images
                        </button>
                        <button type="button" onClick={boardFiles.chooseBoard}>
                            {icon('open')}Open board<kbd aria-hidden="true">{shortcutLabel('open')}</kbd>
                        </button>
                        <a href="?examples">{icon('examples')}Browse examples</a>
                    </div>
                </div>
            </aside>
        )
    }

    componentDidMount() {
        const {toolbar} = this.scene.page.views
        toolbar()
        this.onCleanup(() => {
            if (!this.scene.lifetime.signal.aborted) {
                toolbar()
            }
        })
    }
}
