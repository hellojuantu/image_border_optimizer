/*! Adapted from Excalidraw EyeDropper and positionElementBesideCursor.
MIT License

Copyright (c) 2020 Excalidraw

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import {createPortal, GenComponent} from '@inktack/gen-optimizer'

import {paintLayers} from '../scene/render'
import {setBoardTransform} from '../controls/board'
import {styleProperties} from '../controls/layer_style'

const radius = 5
const diameter = radius * 2 + 1

function positionAxis(cursor, size, limit, gap) {
    const flip = cursor + gap + size > limit
    const position = flip ? cursor - gap - size : cursor + gap
    return Math.max(0, Math.min(position, limit - size))
}

function sampleBoard(page, context) {
    const {panel, shapeControl} = page
    context.resetTransform()
    context.fillStyle = panel.paper.color
    context.fillRect(0, 0, context.canvas.width, context.canvas.height)
    setBoardTransform(context, page)
    const view = shapeControl.canvasView()
    paintLayers(panel, shape => {
        if (!shape.editing && !shape.outside?.(view)) {
            shape.render(context)
        }
    })

    page.textControl.drawInput(context)
}

function centerColor(pixels) {
    const offset = (radius * diameter + radius) * 4
    const channels = pixels.data.subarray(offset, offset + 3)
    return '#' + Array.from(channels, value => value.toString(16).padStart(2, '0')).join('')
}

export class EyeDropper extends GenComponent {
    componentDidMount() {
        const {onCancel} = this.props
        this.source = this.snapshot.getContext('2d', {willReadFrequently: true})
        this.lens = this.zoom.getContext('2d')
        this.listen(window, 'blur', onCancel)
        this.listen(window, 'resize', onCancel)
        this.listen(window, 'pointerdown', event => {
            if (event.target !== this.surface) {
                if (!event.target.closest('.dropper')) {
                    onCancel()
                }

                return
            }

            event.stopImmediatePropagation()
            event.preventDefault()
            if (event.isPrimary) {
                this.surface.setPointerCapture(event.pointerId)
                this.pointer = event.pointerId
                this.move(event)
            }
        }, {capture: true})

        this.listen(this.surface, 'touchstart', event => event.preventDefault(), {passive: false})
        this.listen(this.surface, 'pointercancel', onCancel)
        this.listen(this.surface, 'lostpointercapture', event => {
            if (event.pointerId === this.pointer) {
                onCancel()
            }
        })

        this.listen(this.surface, 'contextmenu', event => event.preventDefault())
        this.listen(this.surface, 'wheel', event => {
            event.stopPropagation()
            event.preventDefault()
        }, {passive: false})
    }

    componentWillUnmount() {
        this.clearPreview()
    }

    clearPreview = () => {
        this.preview.hidePopover()
        const {page} = this.props
        if (page.shapeControl.colorPreview) {
            page.shapeControl.colorPreview = null
            page.optimizer.requestDraw()
        }
    }

    sample({clientX, clientY}) {
        if (document.elementFromPoint(clientX, clientY) !== this.surface) {
            return null
        }

        const {page} = this.props
        if (this.layerCount !== page.panel.shapes.length) {
            sampleBoard(page, this.source)
            this.layerCount = page.panel.shapes.length
        }

        const bounds = this.surface.getBoundingClientRect()
        const x = clientX - bounds.left
        const y = clientY - bounds.top
        const column = Math.floor(x * this.snapshot.width / bounds.width)
        const row = Math.floor(y * this.snapshot.height / bounds.height)
        const pixels = this.source.getImageData(column - radius, row - radius, diameter, diameter)
        return {x, y, bounds, pixels, color: centerColor(pixels)}
    }

    move = event => {
        if (!event.isPrimary) {
            return
        }

        const sample = this.sample(event)
        if (!sample) {
            this.clearPreview()
            return
        }

        const {x, y, bounds, pixels, color} = sample
        const {preview} = this
        if (!preview.matches(':popover-open')) {
            preview.showPopover()
        }

        const gap = event.pointerType === 'touch' ? 32 : 14
        const left = positionAxis(x, preview.offsetWidth, bounds.width, gap)
        const top = positionAxis(y, preview.offsetHeight, bounds.height, gap)
        preview.style.left = bounds.left + left + 'px'
        preview.style.top = bounds.top + top + 'px'
        this.lens.putImageData(pixels, 0, 0)
        this.label.textContent = color.toUpperCase()
        preview.style.setProperty('--sample', color)
        const {page, name} = this.props
        const property = name === 'textColor' ? 'color' : styleProperties[name]
        if (this.pointer === event.pointerId && property && page.shapeControl.selection.items.size) {
            page.shapeControl.colorPreview = {property, color}
            page.optimizer.requestDraw()
        }
    }

    release = event => {
        if (event.pointerId !== this.pointer) {
            return
        }

        event.stopImmediatePropagation()
        event.preventDefault()
        this.pointer = null
        const sample = this.sample(event)
        if (sample) {
            this.props.onSelect(sample.color)
        } else {
            this.props.onCancel()
        }
    }

    render({page}) {
        return createPortal(
            <div className="eye-dropper" ref={node => this.surface = node} aria-hidden="true"
                onPointerMove={this.move} onPointerUp={this.release} onPointerLeave={this.clearPreview}>
                <canvas hidden width={page.canvas.width} height={page.canvas.height} ref={node => this.snapshot = node}/>
                <div className="eye-dropper-preview" popover="manual" ref={node => this.preview = node}>
                    <div className="eye-dropper-lens">
                        <canvas width={diameter} height={diameter} ref={node => this.zoom = node}/>
                    </div>
                    <span ref={node => this.label = node}/>
                </div>
            </div>,
            page.optimizer.canvasWrapper
        )
    }
}
