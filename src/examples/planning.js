import {example, rect, oval, diamond, text, line, arrow, link, pen, palette} from './draw'

const navy = '#20324a'
const muted = '#53647a'
const rule = '#cdd7e2'
const white = '#ffffff'
const bold = {ink: navy, weight: 700}

function note(x, y, tone, label, votes, angle) {
    const group = 'note-' + x + '-' + y
    const center = (votes - 1) / 2
    return [
        rect(x, y, 256, 133, label, {tone, angle, group, border: 1, size: 21}),
        Array.from({length: votes}, (_, i) => {
            const voteX = x + 121 + (i - center) * 22
            return oval(voteX, y + 102, 14, 14, '', {color: navy, fill: navy, group})
        }),
    ]
}

const retro = example('sprint-retrospective', 'Sprint retrospective', [
    text(0, 0, 'Sprint 14   /   Checkout', 30, bold),
    text(702, 9, '18 team votes', 18, {ink: muted}),
    ['Start', 'Stop', 'Keep'].map((title, i) => {
        const x = i * 300
        const color = palette[['green', 'pink', 'blue'][i]].color
        return [
            line(x, 69, x + 30, 69, {color, border: 6}),
            text(x + 43, 54, title, 24, bold),
        ]
    }),
    note(3, 102, 'green', 'Test checkout on\nreal phones', 5, -2),
    note(302, 104, 'pink', 'Changing copy\nafter translation', 3, 2),
    note(600, 102, 'blue', 'Pairing on tricky\npayment bugs', 2, -1),
    note(4, 260, 'green', 'Invite support\nto demos', 2, 1),
    note(299, 260, 'pink', 'Friday releases\nafter lunch', 4, -2),
    note(602, 261, 'blue', 'Sharing short\nvideo updates', 2, 2),
    rect(0, 430, 858, 62, '', {fill: navy, color: navy}),
    text(22, 450, 'NEXT SPRINT', 16, {ink: white, weight: 700}),
    line(173, 445, 173, 477, {color: '#8d9db4'}),
    text(195, 448, 'Mia will run a phone checkout test before each release.', 20, {ink: white}),
])

function idea(x, y, tone, label, size) {
    const group = 'idea-' + x
    return [
        oval(x - size / 2, y - size / 2, size, size, '', {tone, group, fill: palette[tone].color}),
        text(x + size / 2 + 10, y - 12, label, 19, {group, ink: navy, weight: 600}),
    ]
}

const priority = example('impact-effort', 'Impact vs. effort', [
    text(0, 0, 'Library website priorities', 29, bold),
    text(597, 10, 'Larger dots = more requests', 17, {ink: muted}),
    rect(39, 60, 402, 198, '', {color: '#e1f6ef', fill: '#e1f6ef'}),
    rect(442, 60, 402, 198, '', {color: '#edf2ff', fill: '#edf2ff'}),
    rect(39, 259, 402, 191, '', {color: '#fff5e1', fill: '#fff5e1'}),
    rect(442, 259, 402, 191, '', {color: '#f5f3fa', fill: '#f5f3fa'}),
    line(442, 60, 442, 450, {color: '#97aabb', pattern: 'Dashed'}),
    line(39, 258, 844, 258, {color: '#97aabb', pattern: 'Dashed'}),
    arrow(39, 450, 39, 51, '', {color: navy}),
    arrow(39, 450, 858, 450, '', {color: navy}),
    text(-25, 228, 'IMPACT', 17, {...bold, angle: -90}),
    text(764, 462, 'EFFORT', 17, bold),
    text(61, 77, 'Do first', 21, {ink: '#157254', weight: 700}),
    text(464, 77, 'Plan ahead', 21, {ink: '#3559af', weight: 700}),
    text(61, 276, 'If time permits', 21, {ink: '#935800', weight: 700}),
    text(464, 276, 'Set aside', 21, {ink: '#715487', weight: 700}),
    idea(110, 142, 'green', 'Renew online', 36),
    idea(222, 206, 'green', 'Show due dates', 25),
    idea(572, 132, 'blue', 'Room booking', 32),
    idea(655, 211, 'blue', 'Live chat', 21),
    idea(177, 332, 'orange', 'Staff picks', 18),
    idea(92, 411, 'orange', 'New icons', 12),
    idea(538, 349, 'purple', 'Book reviews', 20),
    idea(674, 410, 'purple', '3D tour', 12),
])

function branch(side, y, tone, topic, a, b) {
    const group = 'branch-' + side + '-' + y
    const right = side === 1
    const point = (distance, height) => [440 + distance * side, height]
    const style = {tone, group}
    return [
        pen([point(32, 245), point(115, 245), point(125, y), point(172, y)], {...style, border: 6}),
        [a, b].map((leaf, i) => {
            const end = y + (i ? 43 : -21)
            return [
                pen([point(266, y), point(288, y), point(298, end), point(313, end), point(434, end)], {...style, border: 2}),
                text(right ? 747 : 8, end - 27, leaf, 18, {group, ink: navy}),
            ]
        }),
        rect(right ? 600 : 166, y - 26, 114, 52, topic, {...style, weight: 600}),
    ]
}

const mindMap = example('seed-library', 'Seed library mind map', [
    branch(-1, 64, 'blue', 'Venue', 'Front desk', 'Tool shed'),
    branch(-1, 245, 'teal', 'Growers', 'School clubs', 'Local farms'),
    branch(-1, 426, 'orange', 'Supplies', 'Envelopes', 'Plant labels'),
    branch(1, 64, 'green', 'Seeds', 'Herbs', 'Heirlooms'),
    branch(1, 245, 'purple', 'Events', 'Seed swap', 'Potting day'),
    branch(1, 426, 'pink', 'Outreach', 'Café flyers', 'Town radio'),
    oval(333, 168, 214, 154, 'Seed\nlibrary', {size: 29, weight: 700, fill: navy, color: navy, ink: white}),
])

const stages = [
    ['Plan', 'Check the\ntimetable', 281, 'Curious', 'Show the\nnext train'],
    ['Pay', 'Buy a ticket\non mobile', 253, 'Pleased', 'Save ticket\nto wallet'],
    ['Transfer', 'Look for the\nplatform', 321, 'Lost', 'Post signs\nat the exit'],
    ['Board', 'Scan the\nticket', 268, 'Relieved', 'Light up the\nscanner'],
    ['Arrive', 'Walk to the\nterminal', 250, 'Confident', 'Mark gates\nby airline'],
].map(([stage, action, y, feeling, idea], i) => ({stage, action, y, feeling, idea, x: 177 + i * 158}))

const journey = example('train-journey', 'Passenger journey map', [
    text(0, 0, 'First ride on the airport train', 29, bold),
    text(0, 64, 'STAGE', 16, {ink: muted, weight: 700}),
    text(0, 143, 'ACTION', 16, {ink: muted, weight: 700}),
    text(0, 263, 'FEELING', 16, {ink: muted, weight: 700}),
    text(0, 407, 'IDEA', 16, {ink: muted, weight: 700}),
    [106, 204, 371].map(y => line(0, y, 888, y, {color: rule, border: 1})),
    line(97, 276, 888, 276, {color: rule, pattern: 'Dashed'}),
    pen(stages.flatMap(({x, y}) => [[x, y], [x, y]]), {tone: 'blue', border: 4}),
    stages.map(({stage, action, x, y, feeling, idea}, i) => {
        const tone = i === 2 ? 'red' : 'blue'
        return [
            rect(x - 75, 51, 150, 47, stage, {color: navy, fill: navy, ink: white, weight: 600}),
            rect(x - 75, 117, 150, 74, action, {color: white, fill: white}),
            oval(x - 8, y - 8, 16, 16, '', {tone, fill: palette[tone].color}),
            rect(x - 68, y < 276 ? y - 43 : y + 11, 136, 30, feeling, {color: white, fill: white, size: 17, weight: 600, ink: i === 2 ? '#b82c38' : navy}),
            rect(x - 73, 387, 146, 81, idea, {tone: i === 2 ? 'orange' : 'blue', border: 1}),
        ]
    }),
])

function story(x, y, tone, title, owner, due) {
    const group = 'story-' + x + '-' + y
    return [
        rect(x, y, 191, 110, '', {fill: white, color: rule, border: 1, group}),
        text(x + 13, y + 10, title, 18, {...bold, weight: 600, group}),
        oval(x + 12, y + 64, 36, 36, owner, {tone, border: 1, size: 17, group, weight: 700}),
        text(x + 61, y + 72, due, 16, {group, ink: muted}),
    ]
}

const kanban = example('editorial-kanban', 'Editorial kanban', [
    text(0, 0, 'City Journal', 31, bold),
    text(201, 10, 'May issue', 19, {ink: muted}),
    text(728, 10, '2 of 8 published', 18, {ink: muted}),
    [
        ['Assigned', 'purple', [['Hidden roof\ngardens', 'P', 'May 24'], ['Night market\nportraits', 'J', 'May 26'], ['New ferry\nroutes', 'S', 'May 28']]],
        ['Writing', 'blue', [['A day at the\nflower market', 'J', 'May 18'], ['Bookshops\nafter dark', 'A', 'May 21']]],
        ['Editing', 'orange', [['The people who\ntune our pianos', 'S', 'May 14']]],
        ['Published', 'green', [['A walk along\nthe old canal', 'A', 'May 4'], ['Where to find\ngreat bagels', 'P', 'May 8']]],
    ].map(([stage, tone, stories], i) => {
        const x = i * 224
        return [
            rect(x, 63, 211, 430, '', {fill: '#f2f5f9', color: '#f2f5f9'}),
            line(x, 63, x + 211, 63, {tone, border: 5}),
            text(x + 13, 82, stage, 20, bold),
            oval(x + 163, 77, 34, 34, String(stories.length), {tone, border: 1, weight: 600, size: 17}),
            stories.map(([title, owner, due], index) => story(x + 10, 126 + index * 121, tone, title, owner, due)),
        ]
    }),
])

const roadmap = example('opening-roadmap', 'Opening roadmap', [
    text(0, 0, 'North Pier Café', 30, bold),
    text(252, 10, 'Opening plan', 19, {ink: muted}),
    diamond(697, 10, 25, 25, '', {color: navy, fill: navy}),
    text(731, 10, 'Opening day', 18, bold),
    ['April', 'May', 'June', 'July'].map((month, i) => [
        rect(174 + i * 176, 64, 174, 46, month, {color: navy, fill: navy, ink: white, weight: 600}),
        line(174 + i * 176, 111, 174 + i * 176, 485, {color: rule, pattern: 'Dashed'}),
    ]),
    ['Space', 'Menu', 'Hiring', 'Promotion', 'Service'].map((name, i) => [
        text(3, 135 + i * 74, name, 20, bold),
        line(0, 184 + i * 74, 877, 184 + i * 74, {color: rule, border: 1}),
    ]),
    rect(185, 123, 145, 48, 'Permits', {tone: 'blue'}),
    rect(335, 123, 259, 48, 'Kitchen renovation', {tone: 'blue'}),
    rect(234, 197, 175, 48, 'Find suppliers', {tone: 'teal'}),
    rect(415, 197, 188, 48, 'Taste tests', {tone: 'teal'}),
    rect(360, 271, 206, 48, 'Hire baristas', {tone: 'purple'}),
    rect(573, 271, 154, 48, 'Training', {tone: 'purple'}),
    rect(538, 345, 191, 48, 'Local press', {tone: 'pink'}),
    rect(615, 419, 147, 48, 'Trial shifts', {tone: 'orange'}),
    line(799, 111, 799, 480, {color: navy, pattern: 'Dotted', border: 3}),
    diamond(779, 423, 40, 40, '', {color: navy, fill: navy}),
])

const decision = example('meeting-format', 'Meeting decision tree', [
    text(0, 0, 'How should we make this decision?', 29, bold),
    diamond(0, 187, 248, 174, 'Need live\ndiscussion?', {tone: 'blue', id: 'live', size: 19, weight: 600}),
    diamond(333, 62, 218, 169, 'One clear\nowner?', {tone: 'purple', id: 'owner', weight: 600}),
    diamond(333, 313, 218, 169, 'More than\n8 people?', {tone: 'teal', id: 'large', weight: 600}),
    [
        ['memo', 'owner', 'Yes', 'Send a brief\nfor approval', 'purple'],
        ['poll', 'owner', 'No', 'Run a vote\nby Friday', 'purple'],
        ['small', 'large', 'No', 'Hold a 30 min\nworking session', 'teal'],
        ['split', 'large', 'Yes', 'Use breakout\ngroups', 'teal'],
    ].map(([id, from, choice, result, tone], i) => [
        rect(667, 51 + i * 120, 212, 90, result, {tone, id, size: 20, weight: 600}),
        link(from, id, choice, {tone, size: 18}),
    ]),
    link('live', 'owner', 'No', {tone: 'purple', size: 18}),
    link('live', 'large', 'Yes', {tone: 'teal', size: 18}),
])

function table(x, y, name, tone) {
    const group = 'table-' + name
    return [
        Array.from({length: 6}, (_, i) => {
            const angle = i * Math.PI / 3
            const seatX = x + Math.cos(angle) * 75 - 15
            const seatY = y + Math.sin(angle) * 75 - 15
            return oval(seatX, seatY, 30, 30, '', {group, tone, fill: white})
        }),
        oval(x - 52, y - 52, 104, 104, name, {tone, group, size: 25, weight: 700}),
    ]
}

const seating = example('workshop-seating', 'Workshop seating plan', [
    text(0, 0, 'Design workshop', 29, bold),
    text(617, 9, 'Studio B   /   24 seats', 20, {ink: muted}),
    line(0, 62, 875, 62, {color: navy, border: 4}),
    line(875, 62, 875, 484, {color: navy, border: 4}),
    line(875, 484, 0, 484, {color: navy, border: 4}),
    line(0, 62, 0, 354, {color: navy, border: 4}),
    rect(298, 76, 270, 40, 'Projector screen', {color: navy, fill: navy, ink: white, size: 18}),
    rect(33, 98, 141, 69, 'Check-in', {tone: 'gray'}),
    rect(33, 189, 141, 115, 'Pens &\npaper', {tone: 'gray'}),
    rect(686, 98, 156, 70, 'Coffee', {tone: 'orange'}),
    rect(694, 227, 145, 203, 'Gallery\nwall', {tone: 'gray', pattern: 'Dashed', size: 21}),
    arrow(-16, 405, 145, 405, '', {tone: 'green', border: 4}),
    text(29, 424, 'Entrance', 19, {tone: 'green', weight: 600}),
    table(312, 209, 'A', 'blue'),
    table(553, 209, 'B', 'purple'),
    table(312, 391, 'C', 'green'),
    table(553, 391, 'D', 'pink'),
])

export default [retro, priority, mindMap, journey, kanban, roadmap, decision, seating]
