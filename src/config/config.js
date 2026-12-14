export const inks = {
    Graphite: '#1e1e1e',
    Red: '#e03131',
    Green: '#2f9e44',
    Blue: '#1971c2',
    Yellow: '#f08c00',
}

const ink = label => ({label, value: inks.Graphite, default: inks.Graphite, type: 'color'})

export const config = {
    penWeight: {
        label: 'Pen width',
        value: 2,
        default: 2,
        min: 1,
        max: 20,
        type: 'number',
    },
    penColor: ink('Pen color'),
    textFont: {
        label: 'Text font',
        value: '20px system-ui',
        default: '20px system-ui',
        type: 'text',
    },
    textColor: ink('Text color'),
    shapeColor: ink('Stroke color'),
    shapeBorder: {
        label: 'Stroke width',
        value: 2,
        default: 2,
        min: 1,
        max: 20,
        type: 'number',
    },
    shapeFill: {label: 'Fill', type: 'color', value: 'none', default: 'none'},
    rounded: {label: 'Edges', type: 'edges', value: false, default: false},
    route: {label: 'Route', options: ['Straight', 'Elbow', 'Loopback'], value: 'Straight', default: 'Straight'},
    pattern: {label: 'Stroke style', type: 'pattern', value: 'Solid', default: 'Solid'},
    opacity: {label: 'Opacity', type: 'range', min: 0, max: 100, value: 100, default: 100},
    zoom: {
        label: 'Zoom',
        value: 100,
        default: 100,
        type: 'number',
    },
}

export const uploadConfig = {
    max_size: 3 * 1024 * 1024,
    max_size_desc: '3 MiB',
}

export const persistedConfig = {
    HIDPI_CANVAS_ENABLED: {
        label: 'Resolution',
        value: 'true',
        choices: {true: 'Display resolution', false: '1× resolution'},
    },
}
