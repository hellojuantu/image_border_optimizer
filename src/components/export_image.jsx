import {useLayoutEffect, useMemo, useRef, useState} from '@inktack/gen-optimizer'
import {cloneLayers} from '../scene/draft'
import {drawingBounds, exportSize, renderPanel} from '../scene/render'
import {renderSvg} from '../scene/svg'
import {svgSizeError} from '../scene/svg_image'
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

function batchError(panels, preview, vector, scale) {
    for (const panel of panels) {
        if (panel === preview) {
            continue
        }

        let problem
        if (vector) {
            problem = svgSizeError(panel)
        } else {
            const size = exportSize(drawingBounds(panel), scale)
            problem = pngSizeError(size)
        }

        if (problem) {
            return problem
        }
    }
}

function ExportImage({page, panels, index, selection, initialArea, displayScale}) {
    const panel = panels[index]
    const preview = useRef(null)
    const [format, setFormat] = useState('PNG')
    const [area, setArea] = useState(initialArea)
    const [background, setBackground] = useState(true)
    const [scale, setScale] = useState(displayScale)
    const scales = [...new Set([1, 2, 3, displayScale])].sort((a, b) => a - b)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const areas = [['canvas', 'Canvas'], ['selection', 'Selection', !selection.length]]
    if (panels.length > 1) {
        areas.push(['all', 'All'])
    }

    const all = area === 'all'
    const showName = panels.length > 1 && area !== 'selection'
    let destination = format
    if (all) {
        destination = page.separateFiles ? 'files' : 'ZIP'
    }

    const shapes = area === 'selection' ? selection : panel.shapes
    const drawingFor = (target, layers = target.shapes) => ({shapes: layers, paper: {color: background ? target.paper.color : null}})
    const drawing = drawingFor(panel, shapes)
    const bounds = drawingBounds(drawing)
    const images = useMemo(() => new WeakMap(), [])
    const vector = useMemo(() => format === 'SVG' ? previewVector(drawing, images) : null, [format, shapes, background])
    const size = exportSize(bounds, vector ? 1 : scale)
    const previewError = vector ? vector.error : pngSizeError(size)
    const blocked = previewError || (all && batchError(panels, panel, vector, scale))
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

    function encode(target) {
        const content = target === panel ? drawing : drawingFor(target)
        if (vector) {
            return target === panel ? vector.blob : vectorFile(content).blob
        }

        return page.canvasBlob(content, scale)
    }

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
            } else if (all) {
                if (!await page.saveAll(panels, format, encode)) {
                    setPending(false)
                    return
                }
            } else {
                const name = page.exportName(panel, index, format)
                page.saveDrawing(await encode(panel), name)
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
                <output>
                    {showName && <span className="export-name">{panel.name.replace(/\.png$/i, '')}</span>}
                    <span>{showName && ' · '}{size.width} × {size.height} px</span>
                </output>
                <Options label="Format" choices={[['PNG', 'PNG'], ['SVG', 'SVG']]} value={format} change={setFormat}/>
                <Options label="Area" choices={areas} value={area} change={setArea}/>
                <Options label="Background" choices={[[true, 'Paper'], [false, 'Transparent']]}
                    value={background} change={setBackground}/>
                {!vector && <Options label="Scale" choices={scales.map(n => [n, n + '×'])}
                    value={scale} change={setScale}/>}
            </div>
            <div className="actions" aria-busy={pending}>
                <p role="alert">{blocked || error}</p>
                {all && <span>{panels.length} canvases</span>}
                {!all && <button type="button" aria-disabled={pending || null} disabled={!!blocked || !canCopy}
                    onClick={() => finish(true)}>{vector ? 'Copy SVG code' : 'Copy PNG'}</button>}
                <button type="button" className="primary" aria-disabled={pending || null} disabled={!!blocked}
                    onClick={() => finish(false)}>Save {destination}</button>
            </div>
        </>
    )
}

export function showExportImage(page, target) {
    const index = page.panels.indexOf(target ?? page.panel)
    let selection = []
    const panels = page.panels.map((panel, i) => {
        const originals = panel.shapes.filter(shape => shape.isIdle())
        const shapes = cloneLayers(page.scene, originals)
        if (i === index) {
            selection = shapes.filter((_, j) => page.shapeControl.selection.items.has(originals[j]))
        }

        return {name: panel.name, paper: {...panel.paper}, shapes}
    })

    const exportSelection = !target && selection.length > 0
    const initialArea = exportSelection ? 'selection' : 'canvas'

    createDialog('Export image', 'export-image', {
        signal: page.scene.lifetime.signal,
        children: <ExportImage page={page} panels={panels} index={index} selection={selection}
            initialArea={initialArea} displayScale={Number(page.ratio.toFixed(3))}/>,
    }).show()
}
