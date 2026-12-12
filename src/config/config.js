export var config = {
    preButton: {
        label: "Previous image",
        type: "button",
    },
    nextButton: {
        label: "Next image",
        type: "button",
    },
    centerButton: {
        label: "Center image",
        type: "button",
    },
    penClearButton: {
        label: "Clear annotations",
        type: "button",
    },
    index: {
        label: "Background index",
        value: 0,
        default: 0,
        valueType: 'number',
        min: 0,
        max: -1,
        type: "number",
    },
    penEnabled: {
        label: "Pen enabled",
        value: 'false',
        default: 'false',
        valueType: 'boolean',
        type: "checkbox",
    },
    penWeight: {
        label: "Pen width",
        value: 2,
        default: 2,
        valueType: 'number',
        min: 0,
        max: 10,
        type: "number",
    },
    penColor: {
        label: "Pen color",
        value: "#000000",
        default: '#000000',
        valueType: "string",
        type: "color",
    },
    textInputEnabled: {
        label: "Text input enabled",
        value: 'false',
        default: 'false',
        valueType: 'boolean',
        type: "checkbox",
    },
    textFont: {
        label: "Text font",
        value: "20px Arial",
        default: "20px Arial",
        valueType: "string",
        type: "text",
    },
    textColor: {
        label: "Text color",
        value: "#000000",
        default: "#000000",
        valueType: "string",
        type: "color",
    },
    shapeEnabled: {
        label: "Shape enabled",
        value: 'false',
        default: 'false',
        valueType: 'boolean',
        type: "checkbox",
    },
    shapeSelect: {
        label: "Shape select",
        value: 'rect',
        default: null,
        valueType: 'string',
        type: "text",
    },
    shapeColor: {
        label: "Shape color",
        value: "#ff0000",
        default: '#ff0000',
        valueType: "string",
        type: "color",
    },
    shapeBorder: {
        label: "Stroke width",
        value: 8,
        default: 8,
        valueType: 'number',
        min: 3,
        max: 20,
        type: "number",
    },
    shapeFill: {
        label: "Shape fill",
        value: "false",
        default: 'false',
        valueType: 'boolean',
        type: "text",
        options: [
            'false',
            'true',
        ],
    },
    shapeWidth: {
        label: "Shape width",
        value: 0,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeHeight: {
        label: "Shape height",
        value: 0,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeX: {
        label: "X",
        value: 0,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeY: {
        label: "Y",
        value: 0,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeRadiusX: {
        label: "Shape radius x",
        value: 0,
        default: null,
        valueType: 'number',
        min: 1,
        type: "number",
    },
    shapeRadiusY: {
        label: "Shape radius y",
        value: 0,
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
    defaultPointerEnable: {
        label: "Default pointer enable",
        value: 'false',
        default: 'false',
        valueType: 'boolean',
        type: "checkbox",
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

export var ENV = process.env.MODE_ENV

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
