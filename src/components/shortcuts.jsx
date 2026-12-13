import {zoomCommands} from '../controls/zoom'
import {createDialog} from './dialog.jsx'

function section(title, entries, separator = '+') {
    return (
        <section>
            <h3>{title}</h3>
            {entries.map(([name, ...keys]) => (
                <div key={name}>
                    <span>{name}</span>
                    {keys.map((key, index) => <>{index ? separator : null}<kbd>{key}</kbd></>)}
                </div>
            ))}
        </section>
    )
}

export function showShortcuts() {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const cmd = mac ? '⌘' : 'Ctrl'
    const alt = mac ? '⌥' : 'Alt'
    const tools = Array.from(document.querySelectorAll('.tools [aria-keyshortcuts]'), button =>
        [button.getAttribute('aria-label'), ...button.getAttribute('aria-keyshortcuts').split(' ')])

    const editing = [
        ['Edit label', 'Enter'],
        ['Crop image', 'Enter'],
        ['Enter group', 'Double-click'],
        ['Leave group', 'Esc'],
        ['Group', cmd, 'G'],
        ['Ungroup', cmd, 'Shift', 'G'],
        ['Lock or unlock', cmd, 'Shift', 'L'],
        ['Duplicate', alt, 'Drag'],
        ['Snap to objects', cmd, 'Drag'],
        ['Copy style', cmd, alt, 'C'],
        ['Paste style', cmd, alt, 'V'],
        ['Pan', 'Space', 'Drag'],
        ...Object.values(zoomCommands).map(({name, modifier, key}) => [name, modifier === 'Cmd' ? cmd : modifier, key]),
    ]

    const dialog = createDialog('Keyboard shortcuts', 'shortcuts', {
        children: <div className="fields">{section('Tools', tools, 'or')}{section('Editing', editing)}</div>,
    })

    document.body.append(dialog)
    dialog.showModal()
}
