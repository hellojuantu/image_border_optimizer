import FileSaver from 'file-saver'
import {useLayoutEffect, useMemo, useRef, useState} from '@inktack/gen-optimizer'

import {cloneLayers} from '../scene/draft'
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
                        onClick={() => change(option)}>{name}</button>)}
            </div>
        </div>
    )
}

function vectorFile(drawing, images) {
    const source = renderSvg(drawing, images)
    return {source, blob: new Blob([source], {type: 'image/svg+xml;charset=utf-8'})}
}

function previewVector(drawing, images) {
    try {
        return vectorFile(drawing, images)
    } catch (error) {
        return {error: error.message || 'Could not create an SVG.'}
    }
}

function pngSizeError({tooLarge}) {
    return tooLarge ? 'Image too large. Reduce the scale or select fewer objects.' : null
}

function ExportImage({page, panel, selection, displayScale}) {
    const preview = useRef(null)
    const [format, setFormat] = useState('PNG')
    const [area, setArea] = useState(selection.length ? 'selection' : 'canvas')
    const [background, setBackground] = useState(true)
    const [scale, setScale] = useState(displayScale)
    const scales = [...new Set([1, 2, 3, displayScale])].sort((a, b) => a - b)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const areas = [['canvas', 'Canvas'], ['selection', 'Selection', !selection.length]]
    const shapes = area === 'selection' ? selection : panel.shapes
    const drawing = {shapes, paper: {color: background ? panel.paper.color : null}}
    const bounds = drawingBounds(drawing)
    const images = useMemo(() => new WeakMap(), [])
    const vector = useMemo(() => format === 'SVG' ? previewVector(drawing, images) : null, [format, shapes, background])
    const size = exportSize(bounds, vector ? 1 : scale)
    const blocked = vector ? vector.error : pngSizeError(size)
    const canCopyPng = navigator.clipboard?.write && window.ClipboardItem
    const canCopy = vector ? navigator.clipboard?.writeText : canCopyPng

    useLayoutEffect(() => {
        setError('')
        if (!vector) {
            renderPanel(drawing, Math.min(scale, 900 / bounds.w, 500 / bounds.h), preview.current)
        } else if (vector.blob) {
            const url = URL.createObjectURL(vector.blob)
            preview.current.src = url
            return () => URL.revokeObjectURL(url)
        }
    }, [vector, shapes, area, background, scale])

    async function finish(copy) {
        if (pending || blocked) {
            return
        }

        const dialog = preview.current.closest('dialog')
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
            } else {
                const name = panel.name.replace(/\.png$/i, '').replace(/[\\/]/g, '_')
                const blob = vector ? vector.blob : await page.canvasBlob(drawing, scale)
                FileSaver.saveAs(blob, name + '.' + format.toLowerCase())
            }

            dialog.close()
        } catch (error) {
            const message = error?.message || 'Export failed.'
            if (dialog.open) {
                setError(message)
                setPending(false)
            } else {
                page.scene.message.error(message)
            }
        }
    }

    return (
        <>
            <div className="fields" inert={pending}>
                <div className="export-preview">
                    {!vector && <canvas ref={preview} aria-label="PNG preview"/>}
                    {vector?.blob && <img ref={preview} alt="SVG preview"/>}
                </div>
                <output>{size.width} × {size.height} px</output>
                <Options label="Format" choices={[['PNG', 'PNG'], ['SVG', 'SVG']]} value={format} change={setFormat}/>
                <Options label="Area" choices={areas} value={area} change={setArea}/>
                <Options label="Background" choices={[[true, 'Paper'], [false, 'Transparent']]}
                    value={background} change={setBackground}/>
                {!vector && <Options label="Scale" choices={scales.map(n => [n, n + '×'])}
                    value={scale} change={setScale}/>}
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

function displayScale(ratio) {
    // Chromium can expose a float32 DPR. Keep the shortest decimal that round-trips.
    for (let digits = 1; digits <= 9; digits++) {
        const scale = Number(ratio.toPrecision(digits))
        if (Math.fround(scale) === ratio) {
            return scale
        }
    }

    return ratio
}

export function showExportImage(page) {
    const {name, paper} = page.panel
    const originals = page.panel.shapes.filter(shape => shape.isIdle())
    const shapes = cloneLayers(page.scene, originals)
    const selection = shapes.filter((_, index) => page.shapeControl.selection.items.has(originals[index]))
    const panel = {name, shapes, paper: {...paper}}
    createDialog('Export image', 'export-image', {
        signal: page.scene.lifetime.signal,
        children: <ExportImage page={page} panel={panel} selection={selection}
            displayScale={displayScale(page.ratio)}/>,
    }).show()
}
