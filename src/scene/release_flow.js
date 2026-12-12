export const releaseFlow = [
    {type: 'pen', x: 322, y: 235, w: 191, h: 7, color: '#245dd1', border: 3, vertices: [[0, 0.714], [0.199, 0.286], [0.393, 0], [0.565, 0], [0.754, 0.286], [1, 1]]},
    {type: 'text', x: 319, y: 188, color: '#202124', text: 'Release flow', font: '34px system-ui'},
    {type: 'text', x: 489, y: 538, color: '#d73739', text: 'No, revise', font: '18px system-ui'},
    {type: 'text', x: 821, y: 350, color: '#16835b', text: 'Yes', font: '17px system-ui'},
    {type: 'arrow', toId: 'prototype', fromX: 415, fromY: 580, toX: 415, toY: 448, color: '#d73739', border: 3},
    {type: 'line', fromX: 696, fromY: 580, toX: 415, toY: 580, color: '#d73739', border: 3},
    {type: 'line', fromX: 696, fromY: 498, toX: 696, toY: 580, color: '#d73739', border: 3},
    {type: 'arrow', fromId: 'ready', toId: 'publish', fromX: 806, fromY: 390, toX: 871, toY: 390, color: '#202124', border: 3},
    {type: 'arrow', fromId: 'prototype', toId: 'ready', fromX: 523, fromY: 390, toX: 584, toY: 390, color: '#202124', border: 3},
    {type: 'rect', nodeId: 'publish', x: 885, y: 348, w: 190, h: 84, color: '#16835b', border: 3, fill: '#d6f4e4', label: {text: 'Publish', color: '#202124', font: '20px system-ui'}},
    {type: 'diamond', nodeId: 'ready', x: 602, y: 296, w: 188, h: 188, color: '#8050bc', border: 3, fill: '#ebe2ff', label: {text: 'Ready?', color: '#202124', font: '20px system-ui'}},
    {type: 'rect', nodeId: 'prototype', x: 320, y: 348, w: 190, h: 84, color: '#245dd1', border: 3, fill: '#dceaff', label: {text: 'Prototype', color: '#202124', font: '20px system-ui'}},
]
