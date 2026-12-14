import {GenComponent} from '@inktack/gen-optimizer'

import '../public/css/choice.css'

let serial = 0

function place(list, button) {
    const rect = button.getBoundingClientRect()
    const above = rect.top - 10
    const below = innerHeight - rect.bottom - 10
    list.style.minWidth = Math.min(innerWidth - 12, rect.width) + 'px'
    list.style.maxHeight = ''
    const flip = list.offsetHeight > below && above > below
    list.style.maxHeight = Math.max(0, flip ? above : below) + 'px'
    list.style.left = Math.max(6, Math.min(rect.left, innerWidth - list.offsetWidth - 6)) + 'px'
    list.style.top = (flip ? rect.top - list.offsetHeight - 4 : rect.bottom + 4) + 'px'
}

class ChoiceList extends GenComponent {
    componentDidMount() {
        const {button, onClose, active} = this.props
        const {list} = this
        button.focus({preventScroll: true})
        list.showPopover()
        place(list, button)
        list.children[active]?.scrollIntoView({block: 'nearest'})
        this.listen(document, 'pointerdown', event => {
            if (!button.contains(event.target) && !list.contains(event.target)) {
                onClose()
            }
        }, {capture: true})

        this.listen(window, 'resize', onClose)
        this.listen(window, 'blur', onClose)
        this.listen(document, 'scroll', event => {
            if (event.target instanceof Element && event.target.contains(button)) {
                const bounds = event.target.getBoundingClientRect()
                const rect = button.getBoundingClientRect()
                if (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1) {
                    onClose()
                } else {
                    place(list, button)
                }
            }
        }, {capture: true})
    }

    componentDidUpdate(previous) {
        if (previous.active !== this.props.active) {
            this.list.children[this.props.active]?.scrollIntoView({block: 'nearest'})
        }
    }

    render({id, label, options, selected, active, optionStyle, onHighlight, onCommit, onClose}) {
        return (
            <div id={id} className="choice-list" role="listbox" popover="manual"
                aria-label={label + ' options'} ref={node => this.list = node}
                onMouseDown={event => event.preventDefault()} onBeforeToggle={event => {
                    if (event.newState === 'closed') {
                        onClose()
                    }
                }}>
                {options.map(([key, title], index) => (
                    <div key={key} id={id + '-' + index} data-value={key} role="option"
                        aria-selected={index === selected} className={index === active ? 'active' : null}
                        style={optionStyle?.(key)} onPointerMove={() => onHighlight(index)}
                        onClick={() => onCommit(index)}>
                        {title}
                    </div>
                ))}
            </div>
        )
    }
}

export class Choice extends GenComponent {
    listId = 'choice-list-' + ++serial
    state = {active: null}

    get selected() {
        const {options, value, placeholder} = this.props
        const index = options.findIndex(([id]) => id === String(value))
        return placeholder ? index : Math.max(0, index)
    }

    highlight = index => {
        if (index !== this.state.active) {
            this.setState({active: index})
        }
    }

    close = () => this.highlight(null)

    commit = index => {
        this.close()
        if (index === this.selected) {
            return
        }

        const {input, props} = this
        input.value = props.options[index][0]
        props.onChange(input.value)
        input.dispatchEvent(new Event('input', {bubbles: true}))
        input.dispatchEvent(new Event('change', {bubbles: true}))
    }

    toggle = event => {
        event.stopPropagation()
        if (this.state.active !== null) {
            this.close()
        } else {
            this.highlight(Math.max(this.selected, 0))
        }
    }

    keyDown = event => {
        const {key} = event
        const {active} = this.state
        const open = active !== null
        if (open) {
            event.stopPropagation()
            if (key === 'Escape' || key === 'Tab') {
                if (key === 'Escape') {
                    event.preventDefault()
                }

                this.close()
                return
            }
        }

        const index = active ?? this.selected
        const last = this.props.options.length - 1
        const next = {ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: last}
        const confirm = key === 'Enter' || key === ' '
        if (!confirm && !Object.hasOwn(next, key)) {
            return
        }

        event.preventDefault()
        event.stopPropagation()
        const target = Math.max(0, Math.min(last, next[key] ?? index))
        if (open && confirm) {
            this.commit(active)
        } else {
            this.highlight(target)
        }
    }

    render({id, label, name, dataValue, options, optionStyle, placeholder}) {
        const {active} = this.state
        const selected = this.selected
        const [value, text] = options[selected] ?? ['', placeholder]
        return (
            <div className="choice">
                <button id={id} type="button" className="gen-input choice-trigger" role="combobox"
                    ref={node => this.button = node} value={value} aria-label={label}
                    aria-haspopup="listbox" aria-expanded={active !== null} aria-controls={active === null ? null : this.listId}
                    aria-activedescendant={active === null ? null : this.listId + '-' + active}
                    onClick={this.toggle} onKeyDown={this.keyDown} onBlur={this.close}>
                    <span>{text}</span>
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="m4 6 4 4 4-4"/>
                    </svg>
                </button>
                <input type="hidden" name={name} data-value={dataValue} value={value} ref={node => this.input = node}/>
                {active !== null && (
                    <ChoiceList id={this.listId} label={label} options={options} button={this.button}
                        selected={selected} active={active} optionStyle={optionStyle} onClose={this.close}
                        onHighlight={this.highlight} onCommit={this.commit}/>
                )}
            </div>
        )
    }
}
