import Sortable from "sortablejs"
import GenRect from "../gen_optimizer/gen_rect"
import GenCircle from "../gen_optimizer/gen_circle"
import GenArrow from "../gen_optimizer/gen_arrow"
import GenLine from "../gen_optimizer/gen_line"
import GenText from "../gen_optimizer/gen_text"
import GenImage from "../gen_optimizer/gen_image"

const layerTypes = new Map([
    [GenRect, ['Rectangle', 'iconfont icon-juxinggongju_huaban1']],
    [GenCircle, ['Ellipse', 'iconfont icon-yuanquan_huaban1']],
    [GenArrow, ['Arrow', 'iconfont icon-jiantou_youshang']],
    [GenLine, ['Line', 'iconfont icon-zhixian_huaban1']],
    [GenText, ['Text', 'iconfont icon-wenzi_huaban1']],
    [GenImage, ['Image', 'el-icon-picture-outline']],
])

export default class LayerList {
    constructor(control) {
        this.control = control
        this.list = document.querySelector('.layer-list')
        this.buttons = new Map()
        Sortable.create(this.list, {
            handle: '.layer-handle',
            onEnd: ({oldIndex, newIndex}) => {
                const shape = control.shapeControl.shapes[oldIndex]
                this.move(shape, newIndex)
            },
        })
    }

    select(shape) {
        const {textControl, shapeControl, scene} = this.control
        if (textControl.inputOpen) textControl.closeInputAndAddText()
        document.querySelector('[data-value="config.defaultPointerEnable"]').click()
        shapeControl.removeDraggers()
        scene.getComponent('attribute').buildWith(shape.activateDraggers())
        this.highlight(shape)
    }

    move(shape, index) {
        this.select(shape)
        this.control.shapeControl.moveLayer(shape, index)
        this.buttons.get(shape)?.focus()
    }

    highlight(shape) {
        if (this.highlighted === shape) return
        this.buttons.get(this.highlighted)?.setAttribute('aria-pressed', 'false')
        this.highlighted = shape
        const button = this.buttons.get(shape)
        button?.setAttribute('aria-pressed', 'true')
        button?.scrollIntoView({block: 'nearest'})
    }

    render(shapes) {
        this.list.parentElement.hidden = !shapes.length
        this.buttons.clear()
        this.highlighted = undefined
        this.list.replaceChildren()
        shapes.forEach((shape, index) => {
            const [type, icon] = layerTypes.get(shape.constructor)
            const name = shape.image?.dataset.name || shape.text || type
            const row = document.createElement('div')
            row.className = 'layer-row'
            row.innerHTML = `
                <i class="layer-handle el-icon-rank" aria-hidden="true"></i>
                <button type="button" class="layer-label" aria-pressed="false">
                    <i aria-hidden="true"></i><span></span>
                </button>
                <button type="button" class="el-icon-arrow-up" title="Move up"></button>
                <button type="button" class="el-icon-arrow-down" title="Move down"></button>`
            const [label, up, down] = row.querySelectorAll('button')
            label.querySelector('i').className = icon
            label.querySelector('span').textContent = name
            label.title = name
            label.onclick = () => this.select(shape)
            up.disabled = index === 0
            down.disabled = index === shapes.length - 1
            up.onclick = () => this.move(shape, index - 1)
            down.onclick = () => this.move(shape, index + 1)
            this.buttons.set(shape, label)
            this.list.appendChild(row)
        })
        this.highlight(shapes.find(shape => shape.isSelected()))
    }
}
