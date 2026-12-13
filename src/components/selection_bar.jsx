import '../public/css/selection.css'

const arrangement = [
    ['start', 'Align left', 'Align top', 'M3 3v18M7 6h14v4H7zM7 14h9v4H7z'],
    ['center', 'Align horizontal centers', 'Align vertical centers', 'M12 2v4m0 4v4m0 4v4M3 6h18v4H3zM7 14h10v4H7z'],
    ['end', 'Align right', 'Align bottom', 'M21 3v18M3 6h14v4H3zM8 14h9v4H8z'],
    ['distribute', 'Distribute horizontally', 'Distribute vertically', 'M3 4v16M21 4v16M9 6h6v12H9z'],
]

function Arrangement({axis, count, arrange}) {
    const horizontal = axis === 'x'
    return (
        <div className="arrangement" role="group" aria-label={horizontal ? 'Horizontal arrangement' : 'Vertical arrangement'}>
            {arrangement.map(([action, x, y, path]) => {
                if (action === 'distribute' && count < 3) {
                    return null
                }

                const title = horizontal ? x : y
                return (
                    <button key={action} type="button" title={title} aria-label={title} onClick={() => arrange(axis, action)}>
                        <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
                            <path transform={horizontal ? null : 'rotate(90 12 12)'} d={path}/>
                        </svg>
                    </button>
                )
            })}
        </div>
    )
}

export function SelectionBar({selection, actions}) {
    const groups = selection.groups.size
    const mac = /Mac|iPad|iPhone/.test(navigator.platform)
    const lockKey = mac ? '⇧⌘L' : 'Ctrl+Shift+L'
    const buttons = selection.hasLocked ? [['Unlock', lockKey, true, actions.toggleLock]] : [
        ['Group', mac ? '⌘G' : 'Ctrl+G', selection.canGroup, actions.group],
        ['Ungroup', mac ? '⇧⌘G' : 'Ctrl+Shift+G', selection.canUngroup, actions.ungroup],
        ['Lock', lockKey, true, actions.toggleLock],
        ['Delete', mac ? '⌫' : 'Del', true, actions.remove],
    ]

    return (
        <div className="selection-bar">
            {groups > 1 && !selection.hasLocked && ['x', 'y'].map(axis =>
                <Arrangement key={axis} axis={axis} count={groups} arrange={actions.arrange}/>
            )}
            {buttons.map(([label, shortcut, enabled, run]) => enabled && (
                <button key={label} type="button" title={label + ' (' + shortcut + ')'} onClick={run}>
                    {label}{mac && <kbd aria-hidden="true">{shortcut}</kbd>}
                </button>
            ))}
        </div>
    )
}
