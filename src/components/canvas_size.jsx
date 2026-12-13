export default function CanvasSize({page}) {
    if (!page.panel.image.file) {
        return null
    }

    const resize = ({target}) => {
        if (Number.isFinite(target.valueAsNumber) && target.validity.valid) {
            page.panel[target.dataset.prop] = target.valueAsNumber
            page.optimizer.requestDraw()
        }
    }

    const reset = ({target}) => target.value = page.panel[target.dataset.prop]
    return (
        <div className="canvas-hw">
            Size
            <input className="canvas-hw-input" type="number" min="1" aria-label="Canvas width" value={page.panel.width} data-prop="width" onInput={resize} onChange={reset}/> ×
            <input className="canvas-hw-input" type="number" min="1" aria-label="Canvas height" value={page.panel.height} data-prop="height" onInput={resize} onChange={reset}/> px
        </div>
    )
}
