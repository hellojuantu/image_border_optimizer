import {createRoot} from '@inktack/gen-optimizer'

import GenControls from '../gen_optimizer/gen_controls'
import {e, selectAll} from '../gen_optimizer/gen_utils'
import {config} from '../config/config'
import GenText, {fontMetrics, textAlignment} from '../gen_optimizer/gen_text'
import {worldPoint} from '../gen_optimizer/rotation'
import {labelLayout} from '../gen_optimizer/shape_label'
import {shortcutLabel} from './shortcuts'

import '../public/css/text_edit.css'

const doubleClickDistance = 35

function editableText(input) {
    if (!input.querySelector('div')) {
        return input.innerText.replace(/\n$/, '')
    }

    let value = ''
    for (const node of input.childNodes) {
        const block = node.nodeName === 'DIV'
        const followsBlock = node.previousSibling?.nodeName === 'DIV'
        const startsLine = block && node.previousSibling && !value.endsWith('\n')
        if (followsBlock || startsLine) {
            value += '\n'
        }

        if (block) {
            value += editableText(node)
        } else if (node.nodeName === 'BR' && node.nextSibling && node.nextSibling.nodeName !== 'DIV') {
            value += '\n'
        } else {
            value += node.textContent
        }
    }

    return value
}

export default class TextControls extends GenControls {
    constructor(scene, shapeControl) {
        super(scene)
        this.shapeControl = shapeControl
        this.inputOpen = false
        this.inputId = 'id-text'
        this.freeAlignment = {textAlign: 'left'}
        this.setupChangeText()
    }

    handleTextEvents(event, x, y) {
        event.preventDefault()
        if (this.inputOpen) {
            this.submit(false)
        } else if (this.scene.tool === 'text') {
            this.editAt(event, x, y)
        }
    }

    submit(selectText) {
        const text = this.closeInputAndAddText()
        const {editingGroup} = this.shapeControl.selection
        const {page} = this.scene
        page.setTool(page.toolLocked ? this.scene.tool : 'select')
        if (selectText && text && this.scene.tool === 'select') {
            this.shapeControl.selection.editingGroup = editingGroup
            this.shapeControl.select(text)
        }

        return editingGroup
    }

    startDrag(x, y, event) {
        const {selection} = this.shapeControl
        const editingGroup = this.submit(false)
        selection.editingGroup = editingGroup
        const drag = this.shapeControl.startGesture(x, y, event)
        return {
            ...drag,
            finish: type => {
                drag.finish?.(type)
                if (type !== 'pointerup') {
                    selection.items.clear()
                    selection.editingGroup = editingGroup
                    this.shapeControl.showProperties()
                }
            },
        }
    }

    setupChangeText() {
        this.optimizer.registerAction('Enter', (status, event) => {
            const shape = this.shapeControl.single
            if (status !== 'down' || event.defaultPrevented || event.isComposing || event.keyCode === 229
                || this.inputOpen || this.optimizer.drawing
                || shape?.locked || !(shape?.isText || shape?.labelBox || shape?.image)) {
                return
            }

            if (!event.target.matches('body, #id-canvas')
                || (shape.image && (event.repeat || event.ctrlKey || event.metaKey || event.altKey))) {
                return
            }

            event.preventDefault()
            if (this.shapeControl.crop) {
                this.shapeControl.finishCrop(true)
            } else if (shape.image) {
                this.shapeControl.startCrop()
            } else {
                this.edit(shape)
            }
        })

        let lastClick
        let allowDoubleClick = true
        this.scene.listen(this.canvas, 'click', ({button, clientX, clientY}) => {
            allowDoubleClick = button === 0 && !!lastClick
                && Math.hypot(clientX - lastClick.x, clientY - lastClick.y) <= doubleClickDistance

            lastClick = button === 0 ? {x: clientX, y: clientY} : null
        })

        this.optimizer.registerPointer((event, action, {x, y}) => {
            if (action !== 'dblclick' || !allowDoubleClick || this.inputOpen || this.shapeControl.crop || this.scene.tool !== 'select') {
                return
            }

            if (!event.altKey || !this.shapeControl.cycleTarget(x, y)) {
                this.editAt(event, x, y)
            }
        })
    }

    editAt(event, x, y) {
        const free = event.ctrlKey || event.metaKey || event.altKey
        const shape = free ? null : this.shapeControl.pointInShape(x, y, {includeInterior: true})
        if (shape?.locked) {
            return
        }

        if (shape && this.scene.tool === 'select' && this.shapeControl.selection.enterGroup(shape)) {
            this.shapeControl.showProperties()
        } else if (shape?.image && shape === this.shapeControl.single) {
            this.shapeControl.startCrop()
        } else if (shape?.isText || shape?.labelBox) {
            this.edit(shape)
        } else if (this.scene.tool === 'text' || !shape) {
            if (this.scene.tool !== 'text') {
                this.scene.page.setTool('text')
            }

            this.insertInput(GenText.new(this.scene, '', x, y))
        }
    }

    edit(shape) {
        this.optimizer.setCursor('default')
        this.shapeControl.selection.items.clear()
        this.scene.getComponent('layers').buildWith()
        const attribute = this.scene.getComponent('attribute')
        if (shape.labelBox) {
            this.container = shape
            const label = shape.label || {text: '', font: config.textFont.default, color: config.textColor.default}
            this.editAlignment = {textAlign: textAlignment(label)}
            if (!shape.segments) {
                this.editAlignment.verticalAlign = label.verticalAlign ?? 'middle'
            }

            config.textFont.value = label.font
            config.textColor.value = label.color
            attribute.buildWith({'config.textFont': config.textFont, 'config.textColor': config.textColor})
            this.insertInput(label)
        } else {
            this.editAlignment = {textAlign: textAlignment(shape)}
            this.editing = shape
            shape.editing = true
            attribute.buildWith(shape.selected())
            this.insertInput(shape)
        }

        this.optimizer.requestDraw()
    }

    get alignment() {
        return this.editAlignment ?? this.freeAlignment
    }

    focusInput() {
        const input = e('#' + this.inputId)
        if (!input || document.activeElement === input) {
            return
        }

        input.focus({preventScroll: true})
        if (this.range) {
            const selection = window.getSelection()
            selection.removeAllRanges()
            selection.addRange(this.range)
        }
    }

    updateHint(input) {
        const text = input.getBoundingClientRect()
        const hint = e('#text-edit-hint')
        const box = hint.getBoundingClientRect()
        hint.toggleAttribute('data-overlap', text.top < box.bottom && text.bottom > box.top
            && text.left < box.right && text.right > box.left)
    }

    updateFloatTextPosition(zoom = config.zoom.value / 100) {
        const input = e('#' + this.inputId)
        if (!input) {
            return
        }

        const {value, font, anchorY} = input.dataset
        const layout = this.container && labelLayout(this.container, {text: value, font, ...this.alignment})
        const metrics = layout || fontMetrics(this.context, font)
        if (anchorY != null) {
            input.dataset.y = anchorY - metrics.lineHeight / 2
        }

        let {x, y} = layout || input.dataset
        if (layout && this.container.angle) {
            const center = worldPoint(this.container, x + layout.w / 2, y + layout.h / 2)
            x = center.x - layout.w / 2
            y = center.y - layout.h / 2
        }

        const {view} = this.panel
        const top = (y - view.y) * zoom
        const angle = (this.container || this.editing)?.angle
        const rotation = angle ? ` translate(50%, 50%) rotate(${angle}rad) translate(-50%, -50%)` : ''
        input.toggleAttribute('data-near-toolbar', top < 100)
        input.style.transform = `translate(${(x - view.x) * zoom}px, ${top}px) scale(${zoom})${rotation}`
        input.style.textAlign = this.alignment.textAlign
        input.style.font = metrics.font
        input.style.lineHeight = metrics.lineHeight + 'px'
        if (layout) {
            input.style.width = layout.w + 'px'
            this.container.editingLayout = layout
            this.optimizer.requestDraw()
        }

        this.updateHint(input)
    }

    insertInput(text) {
        this.inputOpen = true
        this.editor = createRoot(document.getElementById('text-overlay'))
        const rememberRange = ({currentTarget}) => {
            const selection = window.getSelection()
            if (selection.rangeCount && currentTarget.contains(selection.anchorNode)) {
                this.range = selection.getRangeAt(0).cloneRange()
            }
        }

        const submit = event => {
            if (event.isComposing || event.keyCode === 229) {
                return
            }

            if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
                event.preventDefault()
                event.stopPropagation()
                this.submit(true)
            }
        }

        const edit = ({currentTarget}) => {
            currentTarget.dataset.value = editableText(currentTarget)
            if (this.container) {
                this.updateFloatTextPosition()
            } else {
                this.updateHint(currentTarget)
            }
        }

        const newText = !this.container && !this.editing
        this.editor.render(
            <>
                <div id={this.inputId} contentEditable="plaintext-only" role="textbox" aria-multiline="true"
                    className={this.container ? 'shape-text' : null} aria-label={this.container ? 'Shape label' : 'Text'}
                    aria-describedby="text-edit-hint" spellCheck="false"
                    data-x={this.container ? null : text.x} data-y={this.editing?.y}
                    data-anchor-y={newText ? text.y : null}
                    data-value={text.text} data-font={text.font} style={{color: text.color}}
                    onBlur={rememberRange} onKeyDown={submit} onInput={edit}>
                    {text.text.replace(/\n$/, '\n\n')}
                </div>
                <div id="text-edit-hint">
                    <kbd>Esc</kbd> or <kbd>{shortcutLabel('finish')}</kbd> to finish editing
                </div>
            </>
        )

        this.updateFloatTextPosition()
        this.focusInput()
        selectAll(this.inputId)
    }

    pendingLabel() {
        const {value, font} = e('#' + this.inputId).dataset
        if (!value.trim()) {
            return null
        }

        return {text: value, font, color: config.textColor.value, ...this.alignment}
    }

    closeInputAndAddText() {
        if (this.container) {
            const shape = this.container
            const label = this.pendingLabel()
            this.closeInput()
            if (label) {
                shape.label = label
            } else {
                delete shape.label
            }

            this.shapeControl.refreshLayers()
            this.shapeControl.showProperties()
            return shape
        }

        const editing = this.editing
        const {textAlign} = this.alignment
        const {value, font, x, y} = this.closeInput().dataset
        if (!value.trim()) {
            if (editing) {
                editing.deleted()
                this.shapeControl.update()
            }

            return
        }

        const text = editing || GenText.new(this.scene, value, Number(x), Number(y))
        text.moveTo(Number(x), Number(y))
        text.text = value
        text.font = font
        text.textAlign = textAlign
        text.color = config.textColor.value
        text.update()
        if (editing) {
            this.shapeControl.refreshLayers()
        } else {
            text.idle()
            this.shapeControl.addLayer(text)
        }

        return text
    }

    closeInput() {
        this.inputOpen = false
        this.editAlignment = null
        if (this.container) {
            delete this.container.editingLayout
            this.container = null
        }

        if (this.editing) {
            this.editing.editing = false
        }

        this.editing = null
        const input = e('#' + this.inputId)
        this.editor?.unmount()
        this.editor = null
        this.range = null
        return input
    }

}
