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
        const view = window.visualViewport
        if (view) {
            const properties = document.getElementById('properties')
            const fitProperties = () => {
                properties.style.setProperty('--viewport-top', view.offsetTop + 'px')
                properties.style.setProperty('--viewport-bottom', view.offsetTop + view.height + 'px')
                if (compact.matches) {
                    properties.querySelector('input:focus')?.scrollIntoView({block: 'nearest'})
                }
            }

            this.listen(view, 'resize', fitProperties)
            this.listen(view, 'scroll', fitProperties)
            fitProperties()
        }

        this.listen(compact, 'change', () => {
            this.closePanels()
            this.forceUpdate()
            this.scene.getComponent('attribute').forceUpdate()
            this.scene.getComponent('footer').forceUpdate()
        })

        this.listen(matchMedia('(max-width: 549px)'), 'change', this.closePanels)
        this.listen(this.toolbar, 'click', event => {
            const panel = event.target.closest('[data-panel]')?.dataset.panel ?? null
            if (panel === 'canvases' && !compact.matches) {
                this.setState(({collapsed}) => ({collapsed: !collapsed}))
            } else if (panel === 'properties' && this.state.open === panel) {
                this.closePanels()
                this.props.page.textControl.focusInput()
            } else if (panel || this.state.open) {
                this.setState(({open}) => ({open: panel === open ? null : panel}))
            }
        })

        this.listen(document, 'pointerdown', event => {
            if (this.state.open && !event.target.closest('[data-panel], .tools, .left, .right, .color-picker, .layer-menu, dialog')) {
                this.closePanels()
            }
        }, {capture: true})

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
