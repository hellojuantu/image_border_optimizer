import {GenComponent} from '@inktack/gen-optimizer'
import {shapeBounds} from '../controls/selection'
import {icon} from './icons'
import '../public/css/find.css'

function searchKey(text) {
    return text.normalize().toLocaleLowerCase().replaceAll('ς', 'σ')
}

function isFind(event) {
    return (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'f'
}

export default class Find extends GenComponent {
    state = {count: null, index: 0}

    componentDidMount() {
        const {page} = this.props
        this.listen(page.canvasArea, 'resize', this.reveal)
        if (window.visualViewport) {
            this.listen(window.visualViewport, 'resize', this.reveal)
            this.listen(window.visualViewport, 'scroll', this.reveal)
        }

        page.optimizer.registerAction('f', (status, event) => {
            if (status !== 'down' || !isFind(event) || event.defaultPrevented || event.isComposing || page.textControl.inputOpen
                || page.shapeControl.crop || page.optimizer.drawing || page.viewport.pan || page.exporting) {
                return
            }

            event.preventDefault()
            this.bar.showPopover()
        })
    }

    navigate(direction) {
        const {page} = this.props
        const query = searchKey(this.input.value.trim())
        const matches = query ? page.panel.shapes.filter(shape =>
            searchKey(shape.label?.text ?? shape.text ?? '').includes(query)) : []

        if (!matches.length) {
            this.match = null
            this.setState({count: query ? 0 : null, index: 0})
            return
        }

        const index = direction ? (this.state.index + direction + matches.length) % matches.length : 0
        this.setState({count: matches.length, index})
        this.match = matches[index]
        page.scene.getComponent('layers').select(this.match)
        this.reveal()
    }

    reveal = () => {
        if (!this.bar.matches(':popover-open')) {
            return
        }

        const view = window.visualViewport
        this.bar.style.setProperty('--viewport-top', (view?.offsetTop ?? 0) + 'px')
        if (!this.match) {
            return
        }

        const {page} = this.props
        const area = page.viewport.visibleArea()
        const top = Math.max(area.y - area.height / 2, this.bar.getBoundingClientRect().bottom + 32)
        const bottom = Math.min(area.y + area.height / 2, view ? view.offsetTop + view.height - 12 : innerHeight)
        area.y = (top + bottom) / 2
        area.height = Math.max(1, bottom - top)
        const bounds = this.match.labelBounds?.() ?? shapeBounds([this.match])
        page.viewport.fitBounds(bounds, Math.max(100, page.panel.view.zoom), area)
    }

    close = () => {
        this.bar.hidePopover()
        this.props.page.canvas.focus({preventScroll: true})
    }

    keyDown = event => {
        event.stopPropagation()
        if (event.isComposing || event.keyCode === 229) {
            return
        }

        if (event.key === 'Escape') {
            event.preventDefault()
            this.close()
        } else if (isFind(event)) {
            event.preventDefault()
            this.input.select()
        } else if (event.target === this.input && ['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault()
            this.navigate(event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey) ? -1 : 1)
        }
    }

    beforeToggle = event => {
        const {page, onOpen} = this.props
        if (event.newState === 'closed') {
            this.match = null
            this.input.value = ''
            this.setState({count: null, index: 0})
            return
        }

        onOpen()
        if (page.textControl.inputOpen) {
            page.textControl.submit(true)
        }
    }

    render() {
        const {count, index} = this.state
        return (
            <div id="canvas-find" role="search" aria-label="Find on canvas" popover="auto" ref={node => this.bar = node}
                onKeyDown={this.keyDown} onBeforeToggle={this.beforeToggle} onToggle={this.reveal} onMouseDown={event => {
                    if (event.target !== this.input) {
                        event.preventDefault()
                    }
                }} onFocusOut={event => {
                    if (event.relatedTarget && !this.bar.contains(event.relatedTarget)) {
                        this.bar.hidePopover()
                    }
                }}>
                <input type="search" aria-label="Find on canvas" placeholder="Find on canvas" autoFocus
                    ref={node => this.input = node} onInput={() => this.navigate(0)}/>
                <output>{count != null && (count ? (index + 1) + ' of ' + count : 'No results')}</output>
                <button type="button" aria-label="Previous match" title="Previous match (Shift+Enter)"
                    disabled={!count} onClick={() => this.navigate(-1)}>{icon('up')}</button>
                <button type="button" aria-label="Next match" title="Next match (Enter)"
                    disabled={!count} onClick={() => this.navigate(1)}>{icon('down')}</button>
                <button type="button" aria-label="Close search" title="Close search (Esc)" onClick={this.close}>
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
                </button>
            </div>
        )
    }
}
