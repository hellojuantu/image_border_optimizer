import {useLayoutEffect, useRef, useState} from '@inktack/gen-optimizer'
import {drawingBounds, exportSize, renderPanel} from '../scene/render'
import {createDialog} from './dialog'
import '../public/css/export_image.css'

function Options({label, choices, value, change}) {
    return (
        <div className="export-options" role="group" aria-label={label}>
            {label}
            <div>
                {choices.map(([option, name, disabled]) =>
                    <button type="button" aria-pressed={option === value} disabled={disabled}
                        onClick={() => change(option)}>{name}</button>
                )}
            </div>
        </div>
    )
}

function ExportImage({page, panel, selection}) {
    const canvas = useRef(null)
    const [selected, setSelected] = useState(selection.length > 0)
    const [background, setBackground] = useState(true)
    const [scale, setScale] = useState(1)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const shapes = selected ? selection : panel.shapes
    const drawing = {shapes, paper: {color: background ? panel.paper.color : null}}
    const bounds = drawingBounds(drawing)
    const {width, height, tooLarge} = exportSize(bounds, scale)

    useLayoutEffect(() => {
        renderPanel(drawing, Math.min(scale, 900 / bounds.w, 500 / bounds.h), canvas.current)
    }, [shapes, background, scale])

    async function finish(copy) {
        if (pending) {
            return
        }

        setPending(true)
        setError('')
        try {
            if (copy) {
                await page.copyDrawing(drawing, scale)
                page.scene.message.success('Image copied')
            } else {
                await page.saveDrawing(drawing, scale)
            }

            canvas.current?.closest('dialog')?.close()
        } catch (error) {
            setError(error.message || 'Export failed.')
            setPending(false)
        }
    }

    return (
        <>
            <div className="fields" inert={pending}>
                <div className="export-preview">
                    <canvas ref={canvas} aria-label="PNG preview"/>
                </div>
                <output>{width} × {height} px</output>
                <Options label="Area" choices={[[false, 'Canvas'], [true, 'Selection', !selection.length]]}
                    value={selected} change={setSelected}/>
                <Options label="Background" choices={[[true, 'Paper'], [false, 'Transparent']]}
                    value={background} change={setBackground}/>
                <Options label="Scale" choices={[[1, '1×'], [2, '2×'], [3, '3×']]} value={scale} change={setScale}/>
            </div>
            <div className="actions" aria-busy={pending}>
                <p role="alert">{tooLarge ? 'Image too large. Reduce the scale or select fewer objects.' : error}</p>
                <button type="button" aria-disabled={pending || null} disabled={tooLarge || !navigator.clipboard?.write || !window.ClipboardItem}
                    onClick={() => finish(true)}>Copy PNG</button>
                <button type="button" className="primary" aria-disabled={pending || null} disabled={tooLarge} onClick={() => finish(false)}>Save PNG</button>
            </div>
        </>
    )
}

export function showExportImage(page) {
    createDialog('Export image', 'export-image', {
        signal: page.scene.lifetime.signal,
        children: <ExportImage page={page} panel={page.panel} selection={page.shapeControl.selectedLayers()}/>,
    }).show()
}
