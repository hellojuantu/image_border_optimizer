import {GenComponent} from '@inktack/gen-optimizer'
import '../public/css/mobile.css'

export const compact = matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px) and (max-width: 960px)')

export default class MobilePanels extends GenComponent {
    toolbar = document.querySelector('.toolbar')
    state = {open: null}

    closePanels = () => {
        if (this.state.open) {
            this.setState({open: null})
        }
    }

    componentDidMount() {
        this.listen(compact, 'change', () => {
            this.closePanels()
            this.forceUpdate()
            this.scene.getComponent('attribute').forceUpdate()
            this.scene.getComponent('footer').forceUpdate()
        })

        this.listen(matchMedia('(max-width: 549px)'), 'change', this.closePanels)
        this.listen(this.toolbar, 'click', event => {
            const panel = event.target.closest('[data-panel]')?.dataset.panel
            if (panel === 'canvases' && !compact.matches) {
                this.setState(({collapsed}) => ({collapsed: !collapsed}))
            } else if (panel === 'properties' && this.state.open === panel) {
                this.closePanels()
                this.props.page.textControl.focusInput()
            } else if (panel || this.state.open) {
                this.setState(({open}) => ({open: panel && panel !== open ? panel : null}))
            }
        })

        this.listen(document, 'pointerdown', event => {
            if (this.state.open && !event.target.closest('[data-panel], .tools, .left, .right, .color-picker, .layer-menu, dialog')) {
                this.closePanels()
            }
        }, true)

        this.listen(document, 'keydown', event => {
            if (this.state.open && event.key === 'Escape' && !event.target.closest('dialog, .layer-menu')) {
                event.preventDefault()
                event.stopPropagation()
                this.toolbar.querySelector('[data-panel=' + this.state.open + ']').focus({preventScroll: true})
                this.closePanels()
            }
        })
    }
}
