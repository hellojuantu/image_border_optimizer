import GenControls from "../gen_optimizer/gen_controls"
import {bind, calHeightLine, e, selectAll} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenText from "../gen_optimizer/gen_text"

export default class TextControls extends GenControls {
    constructor(scene, shapeControl) {
        super(scene)
        this.scene = scene
        this.shapeControl = shapeControl
        this.setup()
    }

    setup() {
        this.setupInput()
        this.setupChangeText()
    }

    setupInput() {
        let self = this
        self.inputOpen = false
        self.inputId = "id-text"
        self.textX = 0
        self.textY = 0
    }

    handleTextEvents(event, x, y) {
        event.preventDefault()
        if (this.inputOpen) {
            this.submit(false)
        } else if (this.scene.tool === 'text') {
            this.addFloatInput(x, y)
        }
    }

    submit(keyboard) {
        const text = this.closeInputAndAddText()
        const {page} = this.scene
        page.setTool(page.toolLocked ? this.scene.tool : 'select')
        if (keyboard && text && !page.toolLocked) {
            this.shapeControl.select(text)
        }
    }

    setupChangeText() {
        this.optimizer.registerAction('Enter', (status, event) => {
            const text = this.shapeControl.single
            if (status === 'down' && text?.isText && !this.inputOpen && !event.target.closest('button')) {
                event.preventDefault()
                this.edit(text)
            }
        })
        this.optimizer.resgisterMouse((event, action, {x, y}) => {
            if (action !== 'dblclick' || this.inputOpen || this.scene.tool !== 'select') {
                return
            }

            const text = this.shapeControl.pointInShape(x, y)
            if (text?.isText) {
                this.edit(text)
            } else if (!text) {
                this.scene.page.setTool('text')
                this.addFloatInput(x, y)
            }
        })
    }

    edit(text) {
        this.optimizer.setCursor('default')
        this.editing = text
        text.editing = true
        this.scene.getComponent('attribute').buildWith(text.selected())
        this.insertInput(text)
    }

    addFloatInput(x, y) {
        let self = this
        self.insertInput(GenText.new(self.scene, '', x, y))
        self.textX = x
        self.textY = y
    }

    updateFloatTextPosition(zoom = config.zoom.value / 100) {
        const input = e('#' + this.inputId)
        if (!input) {
            return
        }

        const {x, y, font, value} = input.dataset
        const view = this.panel.view || {x: 0, y: 0}
        input.style.left = (x - view.x) * zoom - 1 + 'px'
        input.style.top = (y - view.y) * zoom - 1 + 'px'
        input.style.font = this.fixFont(font)
        input.style.lineHeight = calHeightLine(value, font, zoom) + 'px'
    }

    insertInput(text) {
        const selector = '#' + this.inputId
        if (this.inputOpen) {
            return
        }

        this.inputOpen = true
        const input = document.createElement('span')
        input.contentEditable = 'true'
        input.id = this.inputId
        input.className = 'float-input-text'
        input.innerText = text.text
        Object.assign(input.dataset, {value: text.text, x: text.x, y: text.y, font: text.font})
        input.style.color = text.color
        this.optimizer.canvasWrapper.append(input)
        this.updateFloatTextPosition()
        input.focus()
        selectAll(this.inputId)

        input.addEventListener('keydown', event => {
            if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
                event.preventDefault()
                event.stopPropagation()
                this.submit(true)
            }
        })
        input.addEventListener('keypress', function (event) {
            if (event.keyCode == 13 && event.shiftKey == false) {
                event.preventDefault()
                document.execCommand("insertLineBreak")
            }
        })

        bind(selector, 'input', function (event) {
            let target = event.target
            target.dataset.value = target.innerText
        })

        bind(selector, 'paste', async function (event) {
            event.preventDefault()
            let text = (event.originalEvent || event).clipboardData.getData('text/plain')
            const lines = text.split('\n')
            const len = lines.length
            for (let i = 0; i < len; i++) {
                document.execCommand('insertText', false, lines[i])
                if (i < len - 1) {
                    document.execCommand("insertLineBreak")
                }
            }
        })
    }

    closeInputAndAddText() {
        const editing = this.editing
        const input = this.closeInput()
        const content = input.dataset.value
        if (!content.trim()) {
            editing?.deleted()
            return
        }

        if (editing) {
            editing.text = content
            editing.font = input.dataset.font
            editing.color = config.textColor.value
            this.shapeControl.refreshLayers()
            return editing
        } else {
            const text = GenText.new(this.scene, content, this.textX, this.textY)
            text.idle()
            this.shapeControl.addLayer(text)
            return text
        }
    }

    closeInput() {
        this.inputOpen = false
        if (this.editing) {
            this.editing.editing = false
        }

        this.editing = null
        const input = e("#" + this.inputId)
        input?.remove()
        return input
    }

    fixFont(font) {
        font = font.trim()
        let zoom = config.zoom.value / 100
        let size = this.parseValueWithType(font.split(' ')[0].replace('px', ''), 'number') * zoom
        let family = font.slice(font.indexOf(' ') + 1)
        return `${size}px ${family}`
    }
}
