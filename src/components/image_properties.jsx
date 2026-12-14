import {createPortal} from '@inktack/gen-optimizer'

import {parseImageLink} from '../scene/image_link'
import {openDialog} from './dialog'
import {icon} from './icons'
import {compact} from './mobile'

import '../public/css/image_properties.css'

function ImageButton({label, symbol, ...props}) {
    return (
        <button type="button" title={label} aria-label={label} {...props}>{icon(symbol)}</button>
    )
}

export function ImageEdges({shape, onChange}) {
    const setRounded = rounded => {
        shape.rounded = rounded
        onChange()
    }

    return (
        <div className="property-row">
            <span>Edges</span>
            <div className="image-buttons" role="group" aria-label="Edges">
                <ImageButton label="Sharp" symbol="sharp" aria-pressed={!shape.rounded} onClick={() => setRounded(false)}/>
                <ImageButton label="Round" symbol="round" aria-pressed={shape.rounded} onClick={() => setRounded(true)}/>
            </div>
        </div>
    )
}

function editLink(label, href, save) {
    let input
    const dialog = openDialog(label, 'Save', () => {
        const link = parseImageLink(input.value)
        if (!link) {
            input.setCustomValidity('Enter a link starting with https:// or http://.')
            input.reportValidity()
            return false
        }

        save(link)
    }, {
        compact: true,
        children: (
            <input type="url" className="gen-input" aria-label="URL" required autoFocus
                value={href} placeholder="https://example.com" ref={node => input = node}
                onInput={({target}) => target.setCustomValidity('')}/>
        ),
    })

    dialog.show()
    input.select()
}

export function ImageActions({control, onChange}) {
    const shape = control.single
    const href = parseImageLink(shape.link)
    const linkLabel = href ? 'Edit link' : 'Add link'
    const setLink = link => {
        shape.link = link
        onChange()
    }

    const crop = () => {
        control.scene.getComponent('mobile').setState({open: null})
        control.startCrop()
    }

    const back = control.canMoveSelection(1)
    const front = control.canMoveSelection(-1)
    return (
        <section className="image-actions">
            <div role="group" aria-label="Layers">
                Layers
                <div className="image-buttons">
                    <ImageButton label="Send to back" symbol="back" disabled={!back} onClick={() => control.moveSelection(1, {toEdge: true})}/>
                    <ImageButton label="Send backward" symbol="backward" disabled={!back} onClick={() => control.moveSelection(1)}/>
                    <ImageButton label="Bring forward" symbol="forward" disabled={!front} onClick={() => control.moveSelection(-1)}/>
                    <ImageButton label="Bring to front" symbol="front" disabled={!front} onClick={() => control.moveSelection(-1, {toEdge: true})}/>
                </div>
            </div>
            <div role="group" aria-label="Actions">
                Actions
                <div className="image-buttons">
                    <ImageButton label="Duplicate" symbol="copy" onClick={() => control.duplicateSelection()}/>
                    <ImageButton label="Delete" symbol="delete" onClick={() => control.deleteSelection()}/>
                    <ImageButton label={linkLabel} symbol="link" aria-haspopup="dialog" onClick={() => editLink(linkLabel, href, setLink)}/>
                    <ImageButton label="Crop image" symbol="crop" onClick={crop}/>
                </div>
                {href && (
                    <div className="image-buttons image-link">
                        <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open link" title={href}>
                            {icon('external')}<span>{new URL(href).host}</span>
                        </a>
                        <ImageButton label="Remove link" symbol="unlink" onClick={() => setLink('')}/>
                    </div>
                )}
            </div>
            {!compact.matches && <small>Double-click or press Enter to crop.</small>}
        </section>
    )
}

export function ImageCrop({control}) {
    const buttons = (
        <div className="image-buttons">
            <button type="button" onClick={() => control.finishCrop(false)}>Cancel crop</button>
            <button type="button" onClick={() => control.finishCrop(true)}>Apply crop</button>
        </div>
    )

    if (compact.matches) {
        return createPortal(<div className="image-crop">{buttons}</div>, document.getElementById('app'))
    }

    return (
        <div className="image-crop">
            Drag the handles to crop the image.
            {buttons}
        </div>
    )
}
