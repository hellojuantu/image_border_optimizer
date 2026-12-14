import {example, rect, oval, text, line, arrow, pen} from './draw'

const navy = '#203452'
const blue = '#225bc1'
const orange = '#c44a1c'
const teal = '#087568'
const muted = '#536783'
const grid = {color: '#bac9d9', pattern: 'Dashed'}
const bold = {ink: navy, weight: 700}

function dot(x, y, radius, color, group) {
    return oval(x - radius, y - radius, radius * 2, radius * 2, '', {color, fill: color, group})
}

function ridership(name, values, color) {
    const points = values.map((count, i) => [60 + i * 113, 415 - count * 0.75])
    return [
        pen(points.flatMap(point => [point, point]), {color, border: 5, group: name}),
        points.map(([x, y]) => dot(x, y, 6, color, name)),
        text(756, points.at(-1)[1] - 14, name, 20, {ink: color, weight: 700, group: name}),
    ]
}

const transit = example('morning-trains', 'Morning ridership', [
    text(0, 0, 'The weekend rush comes three hours later', 31, bold),
    text(0, 53, 'Central Station   /   Average entries per hour', 20, {ink: muted}),
    [0, 100, 200, 300, 400].map(count => [
        text(count ? 0 : 21, 403 - count * 0.75, String(count), 18, {ink: muted}),
        line(60, 415 - count * 0.75, 738, 415 - count * 0.75, count ? grid : {color: muted}),
    ]),
    ['6 am', '7 am', '8 am', '9 am', '10 am', '11 am', 'Noon'].map((hour, i) =>
        text(38 + i * 113, 433, hour, 18, {ink: muted})),
    ridership('Weekdays', [80, 218, 362, 260, 164, 128, 110], blue),
    ridership('Weekends', [28, 62, 94, 167, 210, 284, 224], orange),
    rect(251, 92, 70, 42, '362', {color: blue, fill: blue, ink: '#ffffff', size: 20, weight: 700, group: 'Weekdays'}),
    rect(590, 148, 70, 42, '284', {color: orange, fill: orange, ink: '#ffffff', size: 20, weight: 700, group: 'Weekends'}),
])

function subscriberBars() {
    const changes = [
        ['Jun 1', 320, 20],
        ['Referrals', 90, 6],
        ['Opt-outs', -30, 6],
        ['Events', 60, 16],
        ['Bounces', -20, 8],
    ]

    const finalCount = changes.reduce((total, [, change]) => total + change, 0)
    let count = 0
    return [...changes, ['Jun 30', finalCount, 15]].map(([label, value, inset], i) => {
        const end = i === 0 || i === changes.length
        const changeColor = value > 0 ? teal : orange
        const color = end ? navy : changeColor
        const x = 12 + 143 * i
        const baseline = 440 - count * 0.7
        const height = Math.abs(value) * 0.7
        const y = end ? 440 - height : Math.min(baseline, baseline - value * 0.7)
        const sign = value > 0 ? '+' : '−'
        const amount = end ? String(value) : sign + Math.abs(value)
        count += value
        return [
            i ? [line(x - 53, baseline, x, baseline, grid)] : [],
            rect(x, y, 90, height, '', {fill: color, color, group: label}),
            text(x + 24, value < 0 ? y + height + 10 : y - 38, amount, 22, {ink: color, weight: 700, group: label}),
            text(x + inset, 457, label, 19, {ink: navy, group: label}),
        ]
    })
}

const subscribers = example('subscriber-bridge', 'Subscriber waterfall', [
    text(0, 0, 'How the newsletter gained 100 readers', 31, bold),
    text(0, 52, 'June   /   Active subscribers', 20, {ink: muted}),
    rect(681, 2, 148, 48, '+31.25%', {tone: 'green', ink: teal, size: 23, weight: 700}),
    line(0, 440, 830, 440, {color: muted}),
    subscriberBars(),
])

const seats = [
    [18, 21, 29, 26, 17, 45, 38],
    [25, 35, 43, 38, 32, 79, 61],
    [46, 54, 62, 55, 45, 98, 85],
    [71, 82, 87, 74, 65, 92, 70],
    [68, 75, 66, 62, 38, 55, 43],
]

const shades = ['#edf6fe', '#cce7fb', '#82c7e5', '#267da8', '#123e6d']
const library = example('reading-room', 'Library seat heatmap', [
    text(0, 0, 'When does the reading room fill up?', 31, bold),
    text(0, 49, 'Occupied seats out of 100   /   Oak Street Library', 19, {ink: muted}),
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => text(129 + 105 * i, 103, day, 19, bold)),
    seats.map((row, j) => [
        text(0, 158 + j * 61, ['9 am', '11 am', '1 pm', '3 pm', '5 pm'][j], 19, bold),
        row.map((count, i) => {
            const level = Math.floor(count / 20)
            return rect(100 + i * 105, 143 + j * 61, 97, 53, String(count), {
                color: shades[level],
                fill: shades[level],
                ink: level > 2 ? '#ffffff' : navy,
                weight: 600,
                size: 21,
            })
        }),
    ]),
    rect(621, 261, 105, 61, '', {color: orange, fill: 'none', border: 3}),
    text(100, 478, 'Quiet', 18, {ink: muted}),
    shades.map((color, i) => rect(160 + 47 * i, 480, 41, 18, '', {color, fill: color})),
    text(406, 478, 'Full', 18, {ink: muted}),
    text(536, 474, 'Peak   Sat 1 pm  ·  98 seats', 20, {ink: orange, weight: 700}),
])

const divisibility = example('divisibility-sets', 'Multiples of 2, 3 and 5', [
    text(0, 6, 'Divisibility', 35, bold),
    text(0, 58, 'Whole numbers from 1 to 30', 19, {ink: muted}),
    text(0, 125, '2 × 3 × 5 = 30', 30, {ink: teal, weight: 700}),
    text(0, 174, 'Only 30 belongs to all\nthree sets.', 21, {ink: navy}),
    line(0, 271, 247, 271, {color: '#c6d2df'}),
    text(0, 302, 'Outside all three', 20, bold),
    text(0, 342, '1, 7, 11, 13, 17, 19, 23, 29', 19, {ink: muted}),
    oval(313, 42, 320, 320, '', {fill: '#b9dafa', color: blue, opacity: 60, border: 4}),
    oval(501, 42, 320, 320, '', {fill: '#ffdba5', color: orange, opacity: 60, border: 4}),
    oval(407, 196, 320, 320, '', {fill: '#97e1ca', color: teal, opacity: 60, border: 4}),
    text(355, 0, 'Multiples of 2', 20, {ink: blue, weight: 700}),
    text(650, 0, 'Multiples of 3', 20, {ink: orange, weight: 700}),
    text(499, 455, 'Multiples of 5', 20, {ink: teal, weight: 700}),
    text(365, 138, '2    4    8\n14  16  22\n26  28', 21, bold),
    text(682, 153, '3    9\n21  27', 21, bold),
    text(541, 122, '6  12\n18  24', 19, bold),
    text(466, 269, '10\n20', 20, bold),
    text(637, 281, '15', 21, bold),
    text(541, 386, '5   25', 21, bold),
    oval(538, 213, 58, 58, '30', {color: teal, fill: teal, ink: '#ffffff', weight: 700, size: 23}),
])

function arc(x, y, radius, from, to, color) {
    return pen(Array.from({length: 17}, (_, i) => {
        const a = (from + (to - from) * i / 16) * Math.PI / 180
        return [x + radius * Math.cos(a), y + radius * Math.sin(a)]
    }), {color, border: 3})
}

const light = example('refraction', 'Light at a glass surface', [
    rect(0, 244, 851, 241, '', {color: '#def2ff', fill: '#def2ff'}),
    line(0, 244, 851, 244, {color: '#4e93bd', border: 3}),
    line(302, 35, 302, 470, {color: muted, pattern: 'Dashed'}),
    text(268, 0, 'Normal', 18, {ink: muted}),
    text(19, 195, 'Air   n = 1', 21, bold),
    text(19, 267, 'Glass   n = √2', 21, bold),
    arrow(86, 28, 302, 244, '', {color: orange, border: 5}),
    arrow(302, 244, 428, 462, '', {color: blue, border: 5}),
    arc(302, 244, 72, 225, 270, orange),
    arc(302, 244, 86, 60, 90, blue),
    text(237, 127, '45°', 21, {ink: orange, weight: 700}),
    text(313, 343, '30°', 21, {ink: blue, weight: 700}),
    text(477, 21, 'Refraction', 35, bold),
    text(477, 82, 'Light bends toward the normal\nas it enters the glass.', 22, {ink: muted}),
    text(477, 174, 'n₁ sin θ₁  =  n₂ sin θ₂', 29, bold),
    text(503, 302, '1 × sin 45°  =  √2 × sin 30°', 24, bold),
    text(503, 363, 'Both sides equal √2 / 2.', 21, {ink: blue, weight: 600}),
])

const sineHeight = 289 - 146 * Math.sin(Math.PI / 3)
const trig = example('sine-wave', 'From circle to sine wave', [
    text(0, 0, 'One turn of the unit circle', 32, bold),
    text(0, 54, 'The height of the rotating point traces a sine wave.', 21, {ink: muted}),
    oval(0, 143, 292, 292, '', {color: navy, fill: '#f6f9fd', border: 3}),
    line(-15, 289, 307, 289, {color: muted}),
    line(146, 121, 146, 456, {color: muted}),
    line(146, 289, 219, sineHeight, {color: blue, border: 4}),
    line(219, 289, 219, sineHeight, {color: orange, border: 4}),
    arc(146, 289, 39, -60, 0, blue),
    text(184, 246, '60°', 17, {ink: blue, weight: 700}),
    text(152, 200, '1', 21, bold),
    text(88, 301, '(0, 0)', 17, {ink: muted}),
    [143, 435].map(y => line(370, y, 850, y, grid)),
    line(370, 118, 370, 456, {color: muted}),
    arrow(361, 289, 879, 289, '', {color: muted}),
    text(340, 129, '1', 18, bold),
    text(330, 422, '−1', 18, bold),
    [0, 90, 180, 270, 360].map((angle, i) => {
        const x = 370 + i * 120
        const labelX = x - (i ? 18 : 7)
        return [
            line(x, 290, x, 298, {color: muted}),
            text(labelX, 466, angle + '°', 18, {ink: muted}),
        ]
    }),
    pen(Array.from({length: 121}, (_, i) => {
        const theta = i * Math.PI / 60
        return [370 + i * 4, 289 - 146 * Math.sin(theta)]
    }), {color: teal, border: 5}),
    line(219, sineHeight, 450, sineHeight, {pattern: 'Dashed', color: orange}),
    line(450, 289, 450, sineHeight, {color: orange, border: 4}),
    dot(219, sineHeight, 7, orange),
    dot(450, sineHeight, 7, orange),
    text(406, 301, '60°', 19, {ink: orange, weight: 700}),
    text(615, 123, 'y = sin θ', 26, {ink: teal, weight: 700}),
    text(615, 178, 'sin 60° = √3 / 2', 22, {ink: orange, weight: 600}),
])

const carbon = example('carbon-12', 'Carbon-12 shell model', [
    oval(13, 18, 440, 440, '', {color: '#93b6ed', fill: '#f5f9ff', border: 3, group: 'outer'}),
    oval(109, 114, 248, 248, '', {color: '#93b6ed', fill: '#e3edfd', border: 3, group: 'inner'}),
    [0, 90, 180, 270, 45, 225].map((degrees, i) => {
        const outer = i < 4
        const radius = outer ? 220 : 124
        const theta = degrees * Math.PI / 180
        const x = 215 + radius * Math.cos(theta)
        const y = 220 + radius * Math.sin(theta)
        const group = outer ? 'outer' : 'inner'
        return oval(x, y, 36, 36, '−', {color: blue, fill: blue, ink: '#ffffff', weight: 700, size: 24, group})
    }),
    [[1, 0, 1], [0, 1, 0, 1], [1, 0, 1], [0, 0]].map((row, j) => {
        const center = (row.length - 1) / 2
        const y = 169 + j * 35
        return row.map((proton, i) => {
            const x = 214 + (i - center) * 40
            const fill = proton ? '#d75435' : '#7b8fa9'
            return oval(x, y, 38, 38, proton ? '+' : '', {
                fill,
                color: '#ffffff',
                ink: '#ffffff',
                weight: 700,
                size: 22,
                group: 'nucleus',
            })
        })
    }),
    text(538, 7, 'Carbon-12', 36, bold),
    text(538, 68, 'A neutral atom', 21, {ink: muted}),
    [['#d75435', '6 protons', '+6'], ['#7b8fa9', '6 neutrons', '0'], [blue, '6 electrons', '−6']].map(([color, label, charge], i) => [
        dot(551, 150 + 54 * i, 10, color),
        text(580, 135 + 54 * i, label, 21, {ink: navy}),
        text(798, 135 + 54 * i, charge, 21, {ink: color, weight: 700}),
    ]),
    line(537, 301, 833, 301, {color: '#bac9d9'}),
    text(538, 323, 'Net charge', 22, bold),
    text(798, 323, '0', 22, bold),
    text(538, 391, '2 electrons in the first shell\n4 in the outer shell', 21, {ink: blue, weight: 600}),
])

const squares = example('triangle-area-proof', 'A visual proof of 3–4–5', [
    rect(0, 0, 448, 448, '', {color: teal, fill: '#cff1e6', border: 3}),
    rect(64, 64, 320, 320, '', {color: blue, fill: '#e2edff', angle: Math.atan(3 / 4) * 180 / Math.PI, border: 4}),
    text(87, 14, '3', 23, {ink: teal, weight: 700}),
    text(311, 14, '4', 23, {ink: teal, weight: 700}),
    text(14, 114, '4', 23, {ink: teal, weight: 700}),
    text(14, 338, '3', 23, {ink: teal, weight: 700}),
    text(406, 83, '3', 23, {ink: teal, weight: 700}),
    text(406, 306, '4', 23, {ink: teal, weight: 700}),
    text(120, 405, '4', 23, {ink: teal, weight: 700}),
    text(344, 405, '3', 23, {ink: teal, weight: 700}),
    text(288, 101, 'c', 25, {ink: blue, weight: 700}),
    text(196, 188, 'c²', 55, {ink: blue, weight: 700}),
    text(519, 4, 'Find the missing side', 30, bold),
    text(519, 78, 'Outer square', 20, {ink: muted}),
    text(519, 111, '(3 + 4)²  =  49', 27, bold),
    text(519, 183, 'Four right triangles', 20, {ink: teal, weight: 600}),
    text(519, 216, '4 × (3 × 4 / 2)  =  24', 27, bold),
    line(519, 287, 837, 287, {color: '#b7c8df'}),
    text(519, 312, 'Inner square', 20, {ink: blue, weight: 600}),
    text(519, 345, 'c²  =  49 − 24  =  25', 27, bold),
    text(519, 399, 'c  =  5', 34, {ink: blue, weight: 700}),
])

export default [transit, carbon, library, squares, subscribers, divisibility, trig, light]
