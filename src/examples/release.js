import {example, rect, diamond, text, link, pen, palette} from './draw'

const stroke = {color: '#202124', border: 3}
const box = {size: 20, border: 3}

export default {
    ...example('release', 'Release flow', [
        rect(320, 348, 190, 84, 'Prototype', {...box, id: 'prototype', tone: 'blue'}),
        diamond(602, 296, 188, 188, 'Ready?', {...box, id: 'ready', tone: 'purple'}),
        rect(885, 348, 190, 84, 'Publish', {...box, id: 'publish', tone: 'green'}),
        link('prototype', 'ready', '', stroke),
        link('ready', 'publish', 'Yes', {...stroke, ink: palette.green.color}),
        link('ready', 'prototype', 'No, revise', {
            route: 'Loopback',
            tone: 'red',
            border: 3,
            size: 18,
            ink: palette.red.color,
        }),
        text(319, 188, 'Release flow', 34, stroke),
        pen([[322, 240], [360, 237], [397, 235], [430, 235], [466, 237], [513, 242]], {tone: 'blue', border: 3}),
    ]),
    grid: true,
    select: 'prototype',
}
