import {useLayoutEffect, useMemo, useRef, useState} from '@inktack/gen-optimizer'
import {drawingBounds, exportSize, renderPanel} from '../scene/render'
import {renderSvg} from '../scene/svg'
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

function vectorFile(drawing) {
    try {
        const source = renderSvg(drawing)
        return {source, blob: new Blob([source], {type: 'image/svg+xml;charset=utf-8'})}
    } catch (error) {
        return {error: error.message || 'Could not create an SVG.'}
    }
}

function ExportImage({page, panel, selection}) {
    const preview = useRef(null)
    const [format, setFormat] = useState('PNG')
    const [selected, setSelected] = useState(selection.length > 0)
    const [background, setBackground] = useState(true)
    const [scale, setScale] = useState(1)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const shapes = selected ? selection : panel.shapes
    const drawing = {shapes, paper: {color: background ? panel.paper.color : null}}
    const bounds = drawingBounds(drawing)
    const vector = useMemo(() => format === 'SVG' ? vectorFile(drawing) : null, [format, shapes, background])
    const {width, height, tooLarge} = exportSize(bounds, vector ? 1 : scale)
    const blocked = vector ? vector.error : tooLarge && 'Image too large. Reduce the scale or select fewer objects.'
    const canCopy = vector ? navigator.clipboard?.writeText : navigator.clipboard?.write && window.ClipboardItem

    useLayoutEffect(() => {
        setError('')
        if (!vector) {
            renderPanel(drawing, Math.min(scale, 900 / bounds.w, 500 / bounds.h), preview.current)
        } else if (vector.blob) {
            const url = URL.createObjectURL(vector.blob)
            preview.current.src = url
            return () => URL.revokeObjectURL(url)
        }
    }, [vector, shapes, background, scale])

    async function finish(copy) {
        if (pending || blocked) {
            return
        }

        setPending(true)
        setError('')
        try {
            if (copy) {
                if (vector) {
                    await navigator.clipboard.writeText(vector.source)
                } else {
                    await page.copyDrawing(drawing, scale)
                }

                page.scene.message.success(vector ? 'SVG code copied' : 'Image copied')
            } else if (vector) {
                page.saveSvg(vector.blob)
            } else {
                await page.saveDrawing(drawing, scale)
            }

            preview.current?.closest('dialog')?.close()
        } catch (error) {
            setError(error.message || 'Export failed.')
            setPending(false)
        }
    }

    return (
        <>
            <div className="fields" inert={pending}>
                <div className="export-preview">
                    {!vector && <canvas ref={preview} aria-label="PNG preview"/>}
                    {vector?.blob && <img ref={preview} alt="SVG preview"/>}
                </div>
                <output>{width} × {height} px</output>
                <Options label="Format" choices={[['PNG', 'PNG'], ['SVG', 'SVG']]} value={format} change={setFormat}/>
                <Options label="Area" choices={[[false, 'Canvas'], [true, 'Selection', !selection.length]]}
                    value={selected} change={setSelected}/>
                <Options label="Background" choices={[[true, 'Paper'], [false, 'Transparent']]}
                    value={background} change={setBackground}/>
                {!vector && <Options label="Scale" choices={[[1, '1×'], [2, '2×'], [3, '3×']]} value={scale} change={setScale}/>}
            </div>
            <div className="actions" aria-busy={pending}>
                <p role="alert">{blocked || error}</p>
                <button type="button" aria-disabled={pending || null} disabled={!!blocked || !canCopy}
                    onClick={() => finish(true)}>{vector ? 'Copy SVG code' : 'Copy PNG'}</button>
                <button type="button" className="primary" aria-disabled={pending || null} disabled={!!blocked}
                    onClick={() => finish(false)}>Save {format}</button>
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
