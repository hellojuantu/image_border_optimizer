import GenComponent from '../gen_optimizer/gen_component'
import {icon} from './icons'
import mark from '../public/img/juanto.png'
import '../public/css/welcome.css'

export default class Welcome extends GenComponent {
    setupEvents() {
        const root = document.createElement('aside')
        root.className = 'welcome'
        root.setAttribute('aria-label', 'Getting started')
        const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
        root.innerHTML = `
            <div class="welcome-tools" aria-hidden="true">
                <svg viewBox="0 0 66 54"><path d="M4 51Q64 51 55 5M47 14L55 4L63 15"/></svg>
                Pick a tool and draw
            </div>
            <div class="welcome-menu" aria-hidden="true">
                <svg viewBox="0 0 56 26"><path d="M54 21Q15 25 3 4M3 16L3 3L15 6"/></svg>
                Files and settings
            </div>
            <div class="welcome-content">
                <h1><img src="${mark}" alt="" width="48" height="48">Image Border Optimizer</h1>
                <p class="welcome-desktop">Drop an image here or start drawing.</p>
                <p class="welcome-touch">Pick a tool below and draw with your finger.</p>
                <div class="welcome-actions">
                    <button type="button">${icon('image')}Open images</button>
                    <button type="button">${icon('open')}Open board<kbd aria-hidden="true">${modifier}O</kbd></button>
                    <a href="?examples">${icon('examples')}Browse examples</a>
                </div>
            </div>`

        document.querySelector('.center').append(root)
        const app = document.getElementById('app')
        const toggle = app.querySelector('[data-focus-mode]')
        const {compact} = this.scene.getComponent('mobile')
        const panels = show => {
            app.classList.toggle('starting', !show)
            toggle.title = show ? 'Focus mode' : 'Show panels'
            toggle.setAttribute('aria-label', toggle.title)
        }

        const layout = () => panels(compact.matches || app.classList.contains('focus-mode'))
        layout()
        this.listen(compact, 'change', layout)
        this.onCleanup(() => {
            root.remove()
            panels(true)
        })

        const contrast = () => {
            const color = this.scene.panel.paper.color
            const [r, g, b] = color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
            const light = [r, g, b].map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
            const luminance = .2126 * light[0] + .7152 * light[1] + .0722 * light[2]
            root.classList.toggle('dark-paper', luminance < .18)
            root.classList.toggle('tinted-paper', luminance >= .18 && luminance < .92)
        }

        contrast()
        this.listen(document.querySelector('.board-settings'), 'input', contrast)
        const dismiss = () => this.scene.unbindComponent('welcome')
        const [images, board] = root.querySelectorAll('button')
        this.listen(images, 'click', () => document.getElementById('image-upload-input').click())
        this.listen(board, 'click', () => document.getElementById('board-upload').click())
        this.listen(this.scene.canvas, 'pointerdown', dismiss, true)
        this.listen(document, 'keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented && !event.target.closest('dialog, [role=listbox]')) {
                dismiss()
            }
        })
    }
}
