import GenComponent from '../gen_optimizer/gen_component'
import '../public/css/mobile.css'

export default class MobilePanels extends GenComponent {
    compact = matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px) and (max-width: 960px)')
    toolbar = document.querySelector('.toolbar')
    buttons = this.toolbar.querySelectorAll('[data-panel]')
    size = document.querySelector('.canvas-hw')
    footer = document.querySelector('footer')
    properties = document.querySelector('.attr-container')
    state = {open: null}

    builder() {
        this.expand(this.state.open)
    }

    expand(panel) {
        for (const button of this.buttons) {
            button.setAttribute('aria-expanded', String(button.dataset.panel === panel))
        }
    }

    setupEvents() {
        const layout = () => {
            const parent = this.compact.matches ? this.properties : this.footer
            if (parent !== this.size.parentElement) {
                parent.append(this.size)
            }

            this.setState({open: null})
        }

        layout()
        this.listen(this.compact, 'change', layout)
        this.listen(matchMedia('(max-width: 549px)'), 'change', () => this.setState({open: null}))
        this.onCleanup(() => {
            this.state = {open: null}
            this.expand(null)
            this.footer.append(this.size)
        })

        this.listen(this.toolbar, 'click', event => {
            const panel = event.target.closest('[data-panel]')?.dataset.panel
            if (panel || this.state.open) {
                this.setState({open: panel && panel !== this.state.open ? panel : null})
            }
        })

        this.listen(document, 'pointerdown', event => {
            if (this.state.open && !event.target.closest('[data-panel], .tools, .left, .right, .color-picker, .layer-menu, dialog')) {
                this.setState({open: null})
            }
        }, true)

        this.listen(document, 'keydown', event => {
            if (this.state.open && event.key === 'Escape' && !event.target.closest('dialog, .layer-menu')) {
                event.preventDefault()
                event.stopPropagation()
                this.toolbar.querySelector('[data-panel=' + this.state.open + ']').focus({preventScroll: true})
                this.setState({open: null})
            }
        })
    }
}
