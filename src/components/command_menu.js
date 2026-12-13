import {GenComponent} from '@inktack/gen-optimizer'
import {isFindShortcut} from '../controls/shortcuts'
import '../public/css/file_menu.css'

export default class CommandMenu extends GenComponent {
    state = {open: false, initialIndex: 0}

    get triggerProps() {
        return {
            ref: this.setTrigger,
            'aria-expanded': this.state.open,
            onClick: this.toggle,
            onKeyDown: this.openWithKey,
        }
    }

    get menuProps() {
        return {
            ref: this.setMenu,
            hidden: !this.state.open && !this.inline?.matches,
            onKeyDown: this.navigate,
            onClickCapture: this.runCommand,
        }
    }

    setTrigger = node => this.trigger = node
    setMenu = node => this.menu = node
    toggle = () => this.setState(({open}) => ({open: !open, initialIndex: 0}))

    get commands() {
        return Array.from(this.menu.querySelectorAll('.command:not(:disabled, [hidden])'))
    }

    componentDidUpdate(previousProps, previousState) {
        const {open, initialIndex} = this.state
        if (open && (!previousState.open || initialIndex !== previousState.initialIndex)) {
            this.commands.at(initialIndex)?.focus()
        } else if (!open && previousState.open) {
            this.menu.querySelector(':popover-open')?.hidePopover()
        }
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

    openWithKey = event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            event.stopPropagation()
            this.setState({open: true, initialIndex: event.key === 'ArrowUp' ? -1 : 0})
        } else if (event.key === 'Escape' && this.state.open) {
            event.stopPropagation()
            this.returnToTrigger()
        }
    }

    navigate = event => {
        if (!this.state.open) {
            return
        }

        const history = (event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())
        const find = isFindShortcut(event) && !event.target.matches('input:not([type=radio])')
        if (find || (!event.target.matches('input') && (history || this.props.page.boardFiles.shortcut(event)))) {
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
    }

    runCommand = event => {
        if (this.state.open && event.target.closest('.command')) {
            this.returnToTrigger()
        }
    }

    componentDidMount() {
        if (this.inline) {
            this.listen(this.inline, 'change', () => this.setState({open: false}))
        }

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
