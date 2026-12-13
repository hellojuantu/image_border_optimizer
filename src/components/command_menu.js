import {GenComponent} from '@inktack/gen-optimizer'
import '../public/css/file_menu.css'

export default class CommandMenu extends GenComponent {
    state = {open: false, initialIndex: 0}

    constructor(scene, selector, {inline, beforeOpen} = {}) {
        super(scene)
        this.trigger = document.querySelector(selector)
        this.menu = document.getElementById(this.trigger.getAttribute('aria-controls'))
        this.inline = inline
        this.beforeOpen = beforeOpen
    }

    get commands() {
        return Array.from(this.menu.querySelectorAll('.command:not(:disabled, [hidden])'))
    }

    render() {
        this.expand(this.state.open)
    }

    componentDidUpdate(previousProps, previousState) {
        const {open, initialIndex} = this.state
        if (open && (!previousState.open || initialIndex !== previousState.initialIndex)) {
            this.beforeOpen?.()
            this.commands.at(initialIndex).focus()
        }
    }

    expand(open) {
        if (!open) {
            this.menu.querySelector(':popover-open')?.hidePopover()
        }

        this.menu.hidden = !open && !this.inline?.matches
        this.trigger.setAttribute('aria-expanded', String(open))
    }

    close() {
        if (this.state.open) {
            this.setState({open: false})
        }
    }

    returnToTrigger() {
        this.close()
        this.trigger.focus({preventScroll: true})
    }

    componentWillUnmount() {
        this.state = {...this.state, open: false}
        this.expand(false)
    }

    componentDidMount() {
        if (this.inline) {
            this.listen(this.inline, 'change', () => {
                this.close()
                this.expand(false)
            })
        }

        this.listen(this.trigger, 'click', () => this.setState(({open}) => ({open: !open, initialIndex: 0})))
        this.listen(this.trigger, 'keydown', event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                event.stopPropagation()
                this.setState({open: true, initialIndex: event.key === 'ArrowUp' ? -1 : 0})
            } else if (event.key === 'Escape' && this.state.open) {
                event.stopPropagation()
                this.returnToTrigger()
            }
        })

        this.listen(this.menu, 'keydown', event => {
            if (!this.state.open) {
                return
            }

            if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase()) && !event.target.matches('input')) {
                this.returnToTrigger()
                return
            }

            event.stopPropagation()
            if (event.target.matches('input')) {
                if (event.key === 'Enter' || event.key === 'Escape') {
                    event.preventDefault()
                    this.returnToTrigger()
                }

                return
            }

            const commands = this.commands
            const index = commands.indexOf(event.target)
            const positions = {ArrowUp: index - 1, ArrowDown: (index + 1) % commands.length, Home: 0, End: -1}
            if (event.key === 'Escape') {
                event.preventDefault()
                this.returnToTrigger()
            } else if (Object.hasOwn(positions, event.key)) {
                event.preventDefault()
                commands.at(positions[event.key]).focus()
            }
        })

        this.listen(this.menu, 'click', event => {
            if (this.state.open && event.target.closest('.command')) {
                this.returnToTrigger()
            }
        }, true)

        const dismissOutside = event => {
            if (!this.trigger.contains(event.target) && !this.menu.contains(event.target)) {
                this.close()
            }
        }

        this.listen(document, 'pointerdown', dismissOutside, true)
        this.listen(document, 'focusin', dismissOutside)
        this.listen(window, 'blur', () => this.close())
        this.listen(window, 'resize', () => this.close())
    }
}
