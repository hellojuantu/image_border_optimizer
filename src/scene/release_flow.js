export const releaseFlow = [
    {type: 'pen', x: 322, y: 235, w: 191, h: 7, color: '#245dd1', border: 3, vertices: [[0, 0.714], [0.199, 0.286], [0.393, 0], [0.565, 0], [0.754, 0.286], [1, 1]]},
    {type: 'text', x: 319, y: 188, color: '#202124', text: 'Release flow', font: '34px system-ui'},
    {
        type: 'arrow', route: 'Loopback', fromId: 'ready', toId: 'prototype', color: '#d73739', border: 3,
        label: {text: 'No, revise', font: '18px system-ui', color: '#d73739'},
    },
    {
        type: 'arrow', fromId: 'ready', toId: 'publish', color: '#202124', border: 3,
        label: {text: 'Yes', font: '16px system-ui', color: '#16835b'},
    },
    {type: 'arrow', fromId: 'prototype', toId: 'ready', color: '#202124', border: 3},
    {type: 'rect', nodeId: 'publish', x: 885, y: 348, w: 190, h: 84, color: '#16835b', border: 3, fill: '#d6f4e4', label: {text: 'Publish', color: '#202124', font: '20px system-ui'}},
    {type: 'diamond', nodeId: 'ready', x: 602, y: 296, w: 188, h: 188, color: '#8050bc', border: 3, fill: '#ebe2ff', label: {text: 'Ready?', color: '#202124', font: '20px system-ui'}},
    {type: 'rect', nodeId: 'prototype', x: 320, y: 348, w: 190, h: 84, color: '#245dd1', border: 3, fill: '#dceaff', label: {text: 'Prototype', color: '#202124', font: '20px system-ui'}},
]
