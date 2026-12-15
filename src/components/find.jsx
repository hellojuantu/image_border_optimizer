import {GenComponent} from '@inktack/gen-optimizer'

import {labelInkBounds} from '../gen_optimizer/shape_label'
import {layerText} from '../scene/layers'
import {shapeBounds} from '../controls/selection'
import {isFindShortcut} from '../controls/shortcuts'
import {icon} from './icons'

import '../public/css/find.css'

function searchKey(text) {
    return text.normalize().toLowerCase().toUpperCase().normalize()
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

        const restoreInspector = () => this.bar.removeAttribute('data-keep-clear')
        this.listen(window, 'pointerdown', restoreInspector, {capture: true})
        this.listen(window, 'keydown', event => {
            restoreInspector()
            if (!isFindShortcut(event) || event.target.closest?.('input:not([type=radio]), textarea, select, dialog, [contenteditable]')
                || page.shapeControl.crop || page.optimizer.drawing || page.viewport.pan) {
                return
            }

            event.preventDefault()
            this.bar.showPopover()
        })
    }

    clearMatch(count) {
        this.match = null
        this.bar.removeAttribute('data-cramped')
        this.setState({count, index: 0})
    }

    search = event => {
        if (event.isComposing || this.query === this.input.value) {
            return
        }

        this.query = this.input.value
        this.navigate(0)
    }

    navigate(direction) {
        const {page} = this.props
        const query = searchKey(this.input.value.trim())
        if (!query) {
            this.clearMatch(null)
            return
        }

        const matches = page.panel.shapes.filter(shape => searchKey(layerText(shape) ?? '').includes(query))
        if (!matches.length) {
            this.clearMatch(0)
            return
        }

        const index = direction ? (this.state.index + direction + matches.length) % matches.length : 0
        this.match = matches[index]
        page.scene.getComponent('layers').select(this.match)
        this.setState({count: matches.length, index}, this.reveal)
    }

    positionBar() {
        const view = window.visualViewport
            ?? {width: innerWidth, height: innerHeight, offsetLeft: 0, offsetTop: 0}

        const {width, offsetLeft: left} = view
        this.bar.style.setProperty('--viewport-width', width + 'px')
        this.bar.style.setProperty('--viewport-center', left + width / 2 + 'px')
        this.bar.style.setProperty('--viewport-top', view.offsetTop + 'px')
        this.bar.toggleAttribute('data-short', view.height < 200)
        return view
    }

    reveal = () => {
        if (window.visualViewport && window.visualViewport.width >= 320) {
            this.bar.removeAttribute('data-keep-clear')
        }

        if (!this.bar.matches(':popover-open')) {
            return
        }

        const {width, height, offsetLeft, offsetTop} = this.positionBar()
        if (!this.match) {
            return
        }

        const {page} = this.props
        const area = page.viewport.fitArea()
        const left = Math.max(area.x - area.width / 2, offsetLeft + 12)
        const right = Math.min(area.x + area.width / 2, offsetLeft + width - 12)
        const barBottom = this.bar.getBoundingClientRect().bottom
        const top = Math.max(area.y - area.height / 2, barBottom + 32)
        const bottom = Math.min(area.y + area.height / 2, offsetTop + height - 12)
        const cramped = right - left < 48 || bottom - top < 24
        this.bar.toggleAttribute('data-cramped', cramped)
        let target
        if (cramped) {
            target = {
                x: offsetLeft + width / 2,
                y: (barBottom + offsetTop + height) / 2,
                width: Math.max(1, width - 12),
                height: Math.max(1, offsetTop + height - barBottom - 12),
            }
        } else {
            target = {x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, map: area.map}
        }

        const bounds = labelInkBounds(this.match) ?? shapeBounds([this.match])
        page.viewport.fitBounds(bounds, Math.max(100, page.panel.view.zoom), target)
    }

    close = () => {
        this.bar.hidePopover()
        this.props.page.canvas.focus({preventScroll: true})
    }

    keyDown = event => {
        const {boardFiles} = this.props.page
        const action = boardFiles.shortcut(event)
        if (action) {
            if (!event.repeat && action !== boardFiles.save) {
                this.close()
            }

            return
        }

        event.stopPropagation()
        if (event.isComposing || event.keyCode === 229) {
            return
        }

        if (event.key === 'Escape') {
            event.preventDefault()
            this.close()
        } else if (isFindShortcut(event)) {
            event.preventDefault()
            this.input.select()
        } else if (event.target === this.input && ['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault()
            const previous = event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey)
            this.navigate(previous ? -1 : 1)
        }
    }

    beforeToggle = event => {
        const {page, onOpen} = this.props
        if (event.newState === 'closed') {
            this.bar.toggleAttribute('data-keep-clear', !!this.match && this.bar.hasAttribute('data-cramped'))
            this.query = ''
            this.input.value = ''
            this.clearMatch(null)
            return
        }

        this.bar.removeAttribute('data-keep-clear')
        onOpen()
        this.positionBar()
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
                    ref={node => this.input = node} onInput={this.search} onCompositionEnd={this.search}/>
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
