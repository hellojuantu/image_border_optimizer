import {GenComponent} from '@inktack/gen-optimizer'
import '../public/css/mobile.css'

export const compact = matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px) and (max-width: 960px)')

export default class MobilePanels extends GenComponent {
    compact = compact
    toolbar = document.querySelector('.toolbar')
    buttons = this.toolbar.querySelectorAll('[data-panel]')
    size = document.querySelector('.canvas-hw')
    footer = document.querySelector('footer')
    properties = document.querySelector('.attr-container')
    state = {open: null}

    render() {
        this.expand(this.state.open)
    }

    expand(panel) {
        for (const button of this.buttons) {
            button.setAttribute('aria-expanded', String(button.dataset.panel === panel))
        }
    }

    componentWillUnmount() {
        this.state = {open: null}
        this.expand(null)
        this.footer.append(this.size)
    }

    componentDidMount() {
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
        this.listen(this.toolbar, 'click', event => {
            const panel = event.target.closest('[data-panel]')?.dataset.panel
            if (panel || this.state.open) {
                this.setState(({open}) => ({open: panel && panel !== open ? panel : null}))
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
