import GenComponent from '../gen_optimizer/gen_component'
import '../public/css/file_menu.css'

export default class FileMenu extends GenComponent {
    trigger = document.querySelector('.menu-trigger')
    menu = document.getElementById(this.trigger.getAttribute('aria-controls'))
    commands = Array.from(this.menu.querySelectorAll('button.command'))
    state = {open: false, initialIndex: 0}

    builder() {
        const {open, initialIndex} = this.state
        this.expand(open)
        if (open) {
            this.commands.at(initialIndex).focus()
        }
    }

    expand(open) {
        this.menu.hidden = !open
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

    setupEvents() {
        this.onCleanup(() => {
            this.state = {...this.state, open: false}
            this.expand(false)
        })
        this.listen(this.trigger, 'click', () => this.setState({open: !this.state.open, initialIndex: 0}))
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
            event.stopPropagation()
            const index = this.commands.indexOf(event.target)
            const positions = {ArrowUp: index - 1, ArrowDown: (index + 1) % this.commands.length, Home: 0, End: -1}
            if (event.key === 'Escape') {
                event.preventDefault()
                this.returnToTrigger()
            } else if (Object.hasOwn(positions, event.key)) {
                event.preventDefault()
                this.commands.at(positions[event.key]).focus()
            }
        })
        this.listen(this.menu, 'click', event => {
            if (event.target.closest('button.command')) {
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
