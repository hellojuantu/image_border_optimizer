import {layerCommands, shortcuts} from '../controls/shortcuts'
import {zoomCommands} from '../controls/zoom'
import {createDialog} from './dialog.jsx'

function Section({title, entries}) {
    return (
        <section>
            <h3>{title}</h3>
            {entries.map(([name, ...alternatives]) => (
                <div key={name}>
                    <span>{name}</span>
                    <div className="bindings">
                        {alternatives.map((keys, index) => (
                            <span>
                                {index ? 'or' : null}
                                {keys.map((key, i) => <>{i ? '+' : null}<kbd>{key}</kbd></>)}
                            </span>
                        ))}
                    </div>
                </div>
            ))}
        </section>
    )
}

export function showShortcuts(signal) {
    const tools = Array.from(document.querySelectorAll('.tools [aria-keyshortcuts]'), button =>
        [button.getAttribute('aria-label'), ...button.getAttribute('aria-keyshortcuts').split(' ').map(key => [key])])

    const board = [
        ['Open board', shortcuts.open],
        ['Save board', shortcuts.save],
        ['Export image', shortcuts.exportImage],
        ['Find on canvas', shortcuts.find],
        ['Undo', shortcuts.undo],
        ['Redo', shortcuts.redo],
    ]

    const editing = [
        ['Select all', shortcuts.selectAll],
        ['Cut', shortcuts.cut],
        ['Copy', shortcuts.copy],
        ['Paste', shortcuts.paste],
        ['Duplicate', shortcuts.duplicate, shortcuts.duplicateDrag],
        ['Delete', shortcuts.delete],
        ['Copy style', shortcuts.copyStyle],
        ['Paste style', shortcuts.pasteStyle],
        ['Group', shortcuts.group],
        ['Ungroup', shortcuts.ungroup],
        ['Enter group', ['Double-click']],
        ['Leave group', ['Esc']],
        ['Lock or unlock', shortcuts.lock],
        ...layerCommands.map(({name, keys}) => [name, keys]),
        ['Crop image', ['Enter']],
        ['Snap to objects', shortcuts.snap],
        ['Pin arrow endpoint', shortcuts.pinEndpoint],
        ['Skip arrow binding', shortcuts.skipBinding],
    ]

    const text = [
        ['Edit text or label', ['Enter']],
        ['New line', ['Enter']],
        ['Finish editing', ['Esc'], shortcuts.finish],
    ]

    const view = [
        ['Pan', ['Space', 'Drag']],
        ...Object.values(zoomCommands).map(({name, modifier, key}) => [name, [modifier === 'Cmd' ? '⌘' : modifier, key]]),
    ]

    createDialog('Keyboard shortcuts', 'shortcuts', {
        signal,
        children: (
            <div className="fields">
                <div>
                    <Section title="Tools" entries={tools}/>
                    <Section title="Board" entries={board}/>
                    <Section title="Text editing" entries={text}/>
                </div>
                <div>
                    <Section title="Editing" entries={editing}/>
                    <Section title="View" entries={view}/>
                </div>
            </div>
        ),
    }).show()
}
