export const inks = {
    Graphite: '#202124',
    Red: '#d73739',
    Amber: '#e68a12',
    Green: '#16835b',
    Blue: '#245dd1',
    Violet: '#8050bc',
}

const ink = label => ({label, value: inks.Graphite, default: inks.Graphite, valueType: 'string', type: 'color'})

export var config = {
    index: {
        label: "Canvas index",
        value: 0,
        default: 0,
        valueType: 'number',
        min: 0,
        type: "number",
    },
    penWeight: {
        label: "Pen width",
        value: 2,
        default: 2,
        valueType: 'number',
        min: 1,
        max: 20,
        type: "number",
    },
    penColor: ink('Pen color'),
    textFont: {
        label: "Text font",
        value: "20px system-ui",
        default: "20px system-ui",
        valueType: "string",
        type: "text",
    },
    textColor: ink('Text color'),
    shapeColor: ink('Stroke color'),
    shapeBorder: {
        label: "Stroke width",
        value: 2,
        default: 2,
        valueType: 'number',
        min: 1,
        max: 20,
        type: "number",
    },
    shapeFill: {label: 'Fill', type: 'color', value: 'none', default: 'none'},
    route: {label: 'Route', options: ['Straight', 'Elbow', 'Loopback'], value: 'Straight', default: 'Straight'},
    pattern: {label: 'Stroke style', type: 'pattern', value: 'Solid', default: 'Solid'},
    opacity: {label: 'Opacity', type: 'range', min: 1, max: 100, valueType: 'number', value: 100, default: 100},
    zoom: {
        label: "Zoom",
        value: 100,
        default: 100,
        valueType: 'number',
        type: "number",
    },
}

export var uploadConfig = {
    max_size: 3 * 1024 * 1024,
    max_size_desc: "3 MiB"
}

export const persistedConfig = {
    EXPORT_MODE: {
        label: 'Export mode',
        value: 'zip',
        choices: {zip: 'ZIP archive', separate: 'Separate PNGs'},
    },
    EXPORT_IMAGE_RULE: {
        label: 'File names',
        value: 'original',
        choices: {original: 'Canvas names', number: 'Numbered (1.png, 2.png)'},
    },
    HIDPI_CANVAS_ENABLED: {
        label: 'Resolution',
        value: 'true',
        choices: {true: 'Display resolution', false: '1× resolution'},
    },
}
