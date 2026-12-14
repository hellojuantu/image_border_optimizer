import {example, rect, oval, text, line, arrow, pen} from './draw'

const paper = '#ffffff'
const ink = '#15273f'
const blue = '#2456d1'
const fog = '#eaf0fb'
const muted = '#516482'
const coral = '#ff674d'
const gold = '#ffcb52'
const pine = '#165748'
const flat = (color, group) => ({color, fill: color, group, border: 1})
const bold = (ink, group) => ({ink, weight: 700, group})
const rule = {color: '#bdc9da', border: 1}

function phone(x, step, title, action) {
    return [
        rect(x, 0, 264, 484, '', {color: ink, border: 3, fill: paper}),
        line(x + 104, 17, x + 160, 17, {color: ink, border: 5}),
        text(x + 20, 42, step, 16, bold(blue)),
        text(x + 20, 68, title, 27, bold(ink)),
        rect(x + 20, 402, 224, 54, action, {...flat(blue), ink: paper, weight: 600}),
    ]
}

const tickets = example('rail-ticket', 'Rail ticket app', [
    phone(0, '01    SEARCH', 'Plan a trip', 'Find trains'),
    phone(308, '02    SELECT', 'Outbound', 'Book for $24'),
    phone(616, '03    BOARD', 'Your ticket', 'Add to wallet'),
    [286, 594].map(x => arrow(x - 13, 242, x + 13, 242, '', {color: muted})),
    line(34, 139, 34, 208, {color: blue, pattern: 'Dotted'}),
    oval(27, 130, 14, 14, '', {color: blue, fill: paper}),
    oval(27, 202, 14, 14, '', flat(blue)),
    ['Portland', 'Seattle'].map((city, i) => [
        text(56, 116 + i * 72, i ? 'To' : 'From', 16, {ink: muted}),
        text(56, 137 + i * 72, city, 22, bold(ink)),
    ]),
    line(20, 257, 244, 257, rule),
    text(20, 278, 'Departure', 16, {ink: muted}),
    text(20, 303, 'Sat, May 16', 21, bold(ink)),
    text(20, 354, 'One way    /    1 adult', 18, {ink: muted}),
    text(328, 114, 'Portland to Seattle', 19, {ink}),
    text(328, 143, 'Sat, May 16', 17, {ink: muted}),
    [['07:10', '10:40', '$31'], ['09:30', '13:00', '$24'], ['13:15', '16:45', '$29']].map(([start, end, price], i) => {
        const y = 184 + i * 69
        const group = 'fare-' + i
        return [
            rect(328, y, 224, 56, '', {color: i === 1 ? blue : '#ccd5e1', fill: i === 1 ? fog : paper, group}),
            text(340, y + 16, start + ' – ' + end, 18, {ink, group}),
            text(502, y + 16, price, 18, bold(blue, group)),
        ]
    }),
    rect(636, 120, 224, 256, '', flat(fog)),
    text(651, 137, 'PDX     →     SEA', 23, bold(ink)),
    text(651, 178, 'Sat, May 16  ·  09:30', 18, {ink}),
    text(651, 213, 'Coach 3   /   Seat 8A', 18, {ink}),
    line(636, 254, 860, 254, {color: muted, border: 1, pattern: 'Dashed'}),
    [4, 8, 3, 6, 8, 4, 9, 4, 5, 7, 3, 9, 6, 4, 8, 5, 6, 2].map((border, i) =>
        line(655 + i * 11, 279, 655 + i * 11, 326, {color: ink, border, group: 'barcode'})),
    text(695, 337, 'PN  482  190', 16, {ink}),
])

const exhibition = example('museum-homepage', 'Museum homepage', [
    rect(0, 0, 884, 502, '', {color: ink, fill: '#fbf7ee'}),
    text(32, 20, 'FOLD', 30, bold(ink)),
    text(417, 28, 'What’s on', 18, bold(ink)),
    text(548, 28, 'Visit', 18, {ink}),
    text(629, 28, 'Collection', 18, {ink}),
    rect(752, 16, 105, 44, 'Tickets', {...flat(ink), ink: paper, size: 17}),
    line(0, 76, 884, 76, {color: ink}),
    text(34, 112, 'EXHIBITION   /   GALLERY 2', 16, bold('#b03921')),
    text(31, 156, 'The shape\nof sound', 55, bold(ink)),
    text(34, 308, '12 June – 4 October', 21, {ink}),
    text(34, 373, 'Explore the show   →', 19, bold(ink)),
    line(34, 405, 228, 405, {color: ink}),
    rect(412, 77, 470, 368, '', flat('#ef5737', 'print')),
    oval(446, 102, 316, 316, '', flat('#ffeecc', 'print')),
    oval(520, 176, 168, 168, '', flat(ink, 'print')),
    oval(581, 237, 46, 46, '', flat(coral, 'print')),
    [0, 1, 2, 3, 4].map(i => rect(687 + i * 34, 77, 18, 368, '', flat('#174bc8', 'print'))),
    line(0, 445, 884, 445, {color: ink}),
    oval(32, 467, 14, 14, '', flat(pine)),
    text(58, 462, 'Open today    10 am – 6 pm', 18, {ink}),
    text(653, 462, 'Plan your visit     ↗', 18, bold(ink)),
])

function gardenFrame(x, time, shot, action) {
    return [
        text(x, 0, time, 18, bold(pine)),
        rect(x, 42, 272, 282, '', {color: pine, fill: '#ecf7ee'}),
        rect(x, 279, 272, 45, '', {color: pine, fill: '#c8976d'}),
        text(x, 349, shot, 23, bold(ink)),
        text(x, 390, action, 18, {ink: muted}),
    ]
}

const garden = example('bloom-storyboard', 'Bloom storyboard', [
    gardenFrame(0, '01    /    0–2 s', 'The first drop', 'Macro. A raindrop hits\nthe dry soil. Cut on impact.'),
    gardenFrame(302, '02    /    2–5 s', 'Breaking through', 'Pull back as two leaves\nunfold in the morning light.'),
    gardenFrame(604, '03    /    5–8 s', 'In full bloom', 'Hold on the flower as\nthe final petal opens.'),
    [[44, 96], [148, 71], [226, 115], [76, 163], [190, 160]].map(([x, y]) =>
        line(x, y, x - 12, y + 28, {color: blue, border: 3})),
    oval(114, 219, 44, 54, '', flat('#559dec')),
    pen([[119, 230], [133, 201], [136, 195], [140, 206], [153, 230]], {color: '#559dec', border: 10}),
    oval(125, 205, 22, 36, '', flat('#559dec')),
    oval(124, 236, 9, 15, '', flat(paper)),
    [92, 180].map(x => line(x, 260, x + (x < 130 ? -15 : 15), 246, {color: pine, border: 3})),
    oval(475, 70, 67, 67, '', flat(gold)),
    pen([[438, 279], [429, 253], [441, 221], [443, 196]], {color: pine, border: 6}),
    oval(359, 176, 88, 40, '', {...flat('#4aa373'), angle: 31}),
    oval(431, 155, 84, 41, '', {...flat(pine), angle: -34}),
    arrow(374, 251, 354, 217, '', {color: pine}),
    arrow(496, 240, 515, 202, '', {color: pine}),
    line(740, 279, 740, 157, {color: pine, border: 7}),
    oval(730, 214, 87, 36, '', {...flat(pine), angle: -29}),
    oval(667, 214, 79, 35, '', {...flat('#4aa373'), angle: 34}),
    Array.from({length: 8}, (_, i) => {
        const angle = i * Math.PI / 4
        const x = 700 + Math.cos(angle) * 49
        const y = 135 + Math.sin(angle) * 49
        return oval(x, y, 80, 40, '', {...flat(coral, 'bloom'), angle: i * 45})
    }),
    oval(709, 124, 62, 62, '', flat(gold, 'bloom')),
    [0, 302, 604].map(x => line(x, 460, x + 272, 460, {color: pine, border: 5})),
])

const pencil = {color: ink, border: 3}
const guide = {color: blue, border: 2}
const lamp = example('lamp-sketch', 'Task lamp concept', [
    text(0, 0, 'Pivot lamp', 33, bold(ink)),
    text(2, 49, 'Side elevation   /   v.03', 18, {ink: muted}),
    pen([[165, 445], [391, 442], [572, 447], [703, 442]], {color: '#96adc8'}),
    oval(284, 424, 264, 23, '', flat(fog)),
    pen([[293, 434], [299, 417], [320, 413], [487, 412], [511, 415], [517, 434], [420, 435], [293, 434]], pencil),
    line(401, 414, 277, 190, pencil),
    line(419, 412, 296, 181, pencil),
    line(281, 178, 513, 68, pencil),
    line(294, 197, 523, 86, pencil),
    pen([[402, 414], [341, 345], [279, 220], [273, 177], [331, 151], [418, 139], [518, 76]], {color: muted}),
    [[286, 187], [518, 78], [409, 405]].map(([x, y]) => [
        oval(x - 19, y - 19, 38, 38, '', {...pencil, fill: paper}),
        oval(x - 7, y - 7, 14, 14, '', flat(blue)),
    ]),
    line(528, 92, 548, 122, {...pencil, border: 12}),
    pen([[522, 222], [522, 149], [533, 115], [573, 96], [599, 105], [667, 145]], pencil),
    oval(572, 177, 61, 58, '', {color: ink, fill: gold, border: 3}),
    oval(513, 171, 163, 25, '', {...pencil, fill: paper, angle: -28}),
    [[571, 241, 580, 298], [611, 238, 647, 310], [644, 213, 698, 262]].map(points =>
        line(...points, {color: '#cf8c19', border: 3})),
    pen([[242, 125], [216, 151], [212, 209], [232, 240]], guide),
    arrow(224, 231, 236, 245, '', guide),
    text(0, 163, 'Spring hinge', 21, bold(blue)),
    text(0, 197, '120° travel', 18, {ink: muted}),
    arrow(146, 180, 253, 187, '', guide),
    text(644, 4, 'Aluminum shade', 20, bold(blue)),
    text(644, 35, 'Matte finish', 18, {ink: muted}),
    arrow(663, 64, 615, 100, '', guide),
    text(592, 354, 'Weighted base', 21, bold(blue)),
    text(592, 385, 'Rubber foot ring', 18, {ink: muted}),
    arrow(572, 386, 515, 413, '', guide),
    line(292, 456, 292, 493, rule),
    line(519, 456, 519, 493, rule),
    arrow(359, 475, 292, 475, '', guide),
    arrow(452, 475, 519, 475, '', guide),
    text(370, 463, '18 cm', 21, bold(blue)),
])

const cream = '#fff4d8'
const orange = '#fa6433'

function citrus(x, y, scale, fruit, leaf, group) {
    const highlight = fruit === cream ? pine : cream
    return [
        oval(x, y + 44 * scale, 156 * scale, 156 * scale, '', flat(fruit, group)),
        oval(x + 74 * scale, y + 4 * scale, 76 * scale, 31 * scale, '', {...flat(leaf, group), angle: -26}),
        oval(x + 23 * scale, y + 10 * scale, 55 * scale, 25 * scale, '', {...flat(leaf, group), angle: 29}),
        oval(x + 32 * scale, y + 72 * scale, 18 * scale, 35 * scale, '', {...flat(highlight, group), angle: 36}),
    ]
}

const citrusKit = example('citrus-identity', 'Citrus brand kit', [
    rect(0, 0, 544, 280, '', flat(cream)),
    citrus(38, 36, 1, orange, pine, 'wordmark'),
    text(220, 80, 'Zesta', 93, bold(pine, 'wordmark')),
    text(231, 198, 'COLD PRESSED JUICE', 19, bold(pine, 'wordmark')),
    rect(560, 0, 306, 280, '', flat(pine)),
    citrus(661, 62, 0.67, cream, cream, 'reverse'),
    text(649, 222, 'Reverse mark', 18, {ink: cream}),
    [['Peel', orange], ['Rind', pine], ['Pith', cream], ['Lemon', gold]].map(([name, hex], i) => [
        rect(i * 220, 300, 206, 112, '', flat(hex, name)),
        text(i * 220, 428, name, 20, bold(pine, name)),
        text(i * 220, 458, hex.toUpperCase(), 17, {ink: muted, group: name}),
    ]),
])

function sailPanel(x, y, width, height, color) {
    const rows = Math.ceil(height / 8)
    const path = [[x, y]]
    for (let i = 0; i <= rows; i++) {
        const v = y + height * i / rows
        const inner = [x, v]
        const outer = [x + width * i / rows, v]
        path.push(...(i % 2 ? [inner, inner, outer, outer] : [outer, outer, inner, inner]))
    }

    path.push([x, y + height], [x, y + height], [x, y], [x, y], [x + width, y + height])
    return pen(path, {color, border: 12})
}

const sea = '#124ba1'
const sail = example('regatta-print', 'Regatta poster', [
    rect(0, 0, 872, 510, '', flat('#fff5df')),
    oval(505, 34, 297, 297, '', flat('#ff6c47')),
    text(37, 26, 'NORTH PIER   /   18 JULY', 20, bold(sea)),
    text(32, 74, 'Summer\nRegatta', 78, bold(ink)),
    text(42, 292, 'First race at 11 am', 23, bold(sea)),
    rect(0, 354, 872, 156, '', flat(sea)),
    line(598, 62, 598, 358, {color: ink, border: 6}),
    sailPanel(584, 100, -142, 230, paper),
    sailPanel(612, 169, 148, 160, ink),
    [0, 1, 2, 3].map(i => {
        const inset = i * 15
        const y = 353 + i * 9
        return line(429 + inset, y, 788 - inset, y, {color: gold, border: 12, group: 'hull'})
    }),
    [[30, 406, 144], [95, 448, 252], [324, 395, 113], [413, 470, 172], [550, 424, 220], [686, 462, 128]].map(([x, y, w]) =>
        line(x, y, x + w, y, {color: '#a0def2', border: 4})),
])

const issue = example('editorial-grid', 'Magazine spread', [
    rect(0, 0, 876, 500, '', {color: '#b1b4bf', fill: paper}),
    line(438, 0, 438, 500, rule),
    text(28, 23, 'FIELD NOTES    /    07', 16, bold(ink)),
    text(468, 23, 'TRAIL REPORT', 16, bold(ink)),
    text(815, 23, '39', 16, bold(ink)),
    line(28, 58, 410, 58, {color: ink}),
    line(468, 58, 848, 58, {color: ink}),
    text(26, 82, 'Above the\ntree line', 54, bold(ink)),
    text(29, 236, 'A two-day walk through the\nhigh meadows of the Alps.', 23, {ink}),
    text(30, 325, 'Words by Lina Reed', 17, bold(pine)),
    rect(468, 82, 380, 208, '', {fill: '#cbe4dd', color: pine}),
    line(469, 83, 847, 289, {color: pine, border: 1}),
    line(469, 289, 847, 83, {color: pine, border: 1}),
    rect(549, 163, 218, 46, 'Panorama   /   16:9', {...flat(pine), ink: paper, size: 18}),
    text(468, 302, 'The last ridge before the pass.', 16, {ink: muted}),
    [[30, 98], [230, 151], [468, 76], [668, 112]].map(([x, lastLineWidth], col) => {
        const count = col < 2 ? 6 : 8
        const group = 'copy-' + col
        return Array.from({length: count}, (_, i) => {
            const y = 463 - i * 17
            const width = i ? 178 : lastLineWidth
            return line(x, y, x + width, y, {color: '#99a2ab', border: 6, group})
        })
    }),
    [28, 228, 467, 667].map(x => rect(x, 12, 182, 476, '', {color: '#ac4faf', fill: '#f7d1f7', opacity: 18, border: 1, group: 'guides'})),
])

const wall = {color: ink, border: 9}
const wood = {color: '#a56c34', fill: '#fbe9cd'}
const tile = {color: muted, fill: fog}
const room = example('studio-layout', 'Studio floor plan', [
    rect(0, 0, 800, 490, '', {...wall, fill: '#fefbf4'}),
    rect(4, 4, 225, 207, '', {...wall, fill: '#eff7fb'}),
    rect(525, 4, 270, 267, '', {color: '#b9ceba', fill: '#ecf4e7', pattern: 'Dashed'}),
    line(531, 4, 531, 173, wall),
    line(795, 267, 686, 267, wall),
    line(228, 102, 228, 182, {color: paper, border: 12}),
    line(228, 182, 148, 182, {color: ink, border: 3}),
    pen([[148, 182], [149, 154], [171, 119], [203, 103], [228, 102]], {color: muted}),
    rect(15, 15, 96, 89, '', tile),
    line(16, 16, 110, 103, rule),
    line(16, 103, 110, 16, rule),
    oval(146, 25, 46, 61, '', tile),
    rect(140, 13, 58, 21, '', tile),
    text(51, 130, 'Bath', 18, bold(muted)),
    rect(234, 9, 290, 70, '', wood),
    rect(262, 17, 82, 54, '', tile),
    [422, 461].map(x => [16, 44].map(y => oval(x, y, 23, 23, '', {color: muted, fill: paper}))),
    text(324, 104, 'Kitchen', 19, bold(ink)),
    rect(568, 32, 213, 161, '', {...wood, group: 'bed'}),
    [44, 119].map(y => rect(719, y, 50, 62, '', {color: muted, fill: paper, group: 'bed'})),
    rect(568, 32, 139, 161, '', {...tile, group: 'bed'}),
    line(690, 32, 690, 193, {color: muted, group: 'bed'}),
    text(642, 210, 'Sleep', 18, bold(pine)),
    rect(16, 227, 55, 140, 'Coats', {...wood, size: 14}),
    line(4, 376, 4, 468, {color: paper, border: 12}),
    line(4, 468, 96, 468, {color: ink, border: 3}),
    pen([[4, 376], [41, 380], [72, 399], [94, 435], [96, 468]], {color: muted}),
    text(91, 392, 'Entry', 18, bold(ink)),
    [[289, 219], [289, 378], [211, 299], [367, 299]].map(([x, y]) =>
        oval(x - 25, y - 25, 50, 50, '', wood)),
    oval(217, 227, 144, 144, 'Dining', {...wood, weight: 600}),
    rect(489, 293, 231, 163, '', {color: '#bdceb6', fill: '#ebf4df'}),
    oval(538, 312, 128, 55, '', wood),
    rect(506, 386, 196, 71, '', {...tile, group: 'sofa'}),
    [523, 604].map(x => rect(x, 387, 79, 53, '', {...tile, fill: paper, group: 'sofa'})),
    [250, 548].map(x => line(x, 485, x + 118, 485, {color: '#7ecce4', border: 8})),
    line(795, 319, 795, 419, {color: '#7ecce4', border: 8}),
    arrow(844, 113, 844, 44, '', {color: ink, border: 3}),
    text(835, 9, 'N', 22, bold(ink)),
])

export default [tickets, lamp, garden, exhibition, citrusKit, room, sail, issue]
