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
        label: "Background index",
        value: 0,
        default: 0,
        valueType: 'number',
        min: 0,
        max: -1,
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
    shapeWidth: {
        label: "Shape width",
        value: null,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeHeight: {
        label: "Shape height",
        value: null,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeX: {
        label: "X",
        value: null,
        default: null,
        valueType: 'number',
        type: "number",
    },
    shapeY: {
        label: "Y",
        value: null,
        default: null,
        valueType: 'number',
        type: "number",
    },
    shapeRadiusX: {
        label: "Shape radius x",
        value: null,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeRadiusY: {
        label: "Shape radius y",
        value: null,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    zoom: {
        label: "Zoom",
        value: 100,
        default: 100,
        valueType: 'number',
        type: "number",
    },
    canvasHeight: {
        label: "Canvas height",
        value: 800,
        default: 800,
        valueType: 'number',
        type: "number",
    },
    canvasWidth: {
        label: "Canvas width",
        value: 1000,
        default: 1000,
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
        choices: {original: 'Original names', number: 'Numbered (1.png, 2.png)'},
    },
    HIDPI_CANVAS_ENABLED: {
        label: 'Resolution',
        value: 'true',
        choices: {true: 'Display resolution', false: 'Image resolution'},
    },
    API_TYPE: {
        label: 'Compression',
        value: 'default',
        choices: {default: 'None', tinyPng: 'TinyPNG'},
    },
    API_VALUE: {
        label: 'TinyPNG API key',
        value: '',
    },
}

export var API_SERVER = process.env.API_SERVER


const frameFields = {
    imageOffset: {
        label: "Padding",
        value: 0,
        default: 0,
        valueType: 'number',
        min: -100,
        max: 100,
        type: "number",
    },
    borderLength: {
        label: "Border width",
        min: 0,
        value: 0,
        default: 0,
        valueType: 'number',
    },
    borderColor: {
        label: "Border color",
        value: '#000000',
        default: '#000000',
        valueType: 'string',
        type: "color",
    },
    shadowOffset: {
        label: "Shadow offset",
        value: 0,
        default: 0,
        valueType: 'number',
        min: -50,
        max: 50,
        type: "number",
    },
    shadowColorAlpha: {
        label: "Shadow opacity",
        value: 0,
        default: 0,
        valueType: 'number',
        min: 0,
        max: 10,
        type: "number",
    },
    shadowColor: {
        label: "Shadow color",
        value: '#000000',
        default: '#000000',
        valueType: 'string',
        type: "color",
    },
    shadowBlur: {
        label: "Shadow blur",
        value: 0,
        default: 0,
        valueType: 'number',
        min: 0,
        max: 30,
        type: "number",
    },
}

export function createFrame(preset) {
    const frame = structuredClone(frameFields)
    if (preset === 'framed') {
        frame.imageOffset.value = 24
        frame.borderLength.value = 1
        frame.shadowOffset.value = 5
        frame.shadowColorAlpha.value = 3
        frame.shadowBlur.value = 8
    }

    return frame
}
