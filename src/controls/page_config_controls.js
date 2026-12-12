import GenControls from "../gen_optimizer/gen_controls";
import Attribute from "../components/attribute";
import PanelSelector from "../components/panel_selector";
import {API_SERVER, config, persistedConfig, uploadConfig} from "../config/config";
import {
    base64ToBlob,
    bind,
    e,
    es,
    genRandomString,
    log,
    parseBoolean,
    removeClassAll,
    removeClassAllWithCallback,
    scrollToBottom,
    sel
} from "../gen_optimizer/gen_utils";
import GenPoint from "../gen_optimizer/gen_point";
import GenText from "../gen_optimizer/gen_text";
import FileSaver from "file-saver"
import JSZip from "jszip"
import SettingDialog from "../components/setting_dialog";

export default class PageConfigControls extends GenControls {
    constructor(scene, panelControl, penControl, textControl, shapeControl) {
        super(scene)
        this.panelControl = panelControl
        this.penControl = penControl
        this.textControl = textControl
        this.shapeControl = shapeControl
        this.setup()
        this.setupCorsorEvent()
        this.setupMoveEvent()
        this.setupDraggerEvent()
        this.setupUploadImageEvent()
    }

    setup() {
        let self = this
        let sc = self.scene

        sc.registerPageClass({
            "button": 'gen-auto-button',
            "canvas": 'content',
            "drawer": 'gen-switch-drawer',
            "home": "home",
            'attribute': "gen-attribute",
            'input': 'gen-input',
            'images': 'image-list',
            'imageBlock': 'image-block',
            'shapeActive': 'shape-active',
            'zoom': 'canvas-zoom',
            'canvasHW': 'canvas-hw',
        })

        sc.bindComponent('attribute', Attribute.new(this))
        let panelWidth = 188
        let panelHeight = 100
        sc.bindComponent('panelSelector', PanelSelector.new(this, panelWidth, panelHeight))
        sc.bindComponent('settingDialog', SettingDialog.new(sc))

        bind('#app', 'click', function (event) {
            sc.getComponent('panelSelector').handleGlobalClickEvent(event)
        })

        bind('[data-value="action.uploadImageButton"]', 'click', function () {
            e("#image-upload-input").click();
        });

        bind('#image-upload-input', 'change', function (event) {
            let files = event.target.files;
            if (files.length > 0) {
                self.handleImageUpload(files);
            }
            event.target.value = ''; // Reset input value to allow re-uploading the same file
        });

        sc.registerGlobalEvents([
            {
                eventName: "click",
                className: sc.pageClass.button,
                configToEvents: {
                    "config.preButton": function () {
                        if (config.index.value > 0) {
                            self.savePanel()
                            let v = config.index.value - 1
                            self.switchPanel(v)
                        }
                    },
                    "config.nextButton": function () {
                        if (config.index.value < self.panels.length - 1) {
                            self.savePanel()
                            let v = config.index.value + 1
                            self.switchPanel(v)
                        }
                    },
                    "config.penClearButton": function () {
                        self.penControl.resetAndUpdate([])
                        self.textControl.resetAndUpdate([])
                        self.shapeControl.resetAndUpdate([])
                        self.scene.message.success('Canvas cleared')
                    },
                    "action.newBlank": function () {
                        self.shapeControl.removeDraggers()
                        self.addPanels([self.optimizer.defaultBlankPanel()])
                        self.scene.message.success('Canvas created')
                    },
                    "action.downloadImagesButton": async function () {
                        await self.downloadImages()
                    },
                    "action.loadFromClipboard": async function () {
                        const files = []
                        try {
                            for (const item of await navigator.clipboard.read()) {
                                const type = item.types.find(type => type.startsWith('image/'))
                                if (!type) continue
                                const blob = await item.getType(type)
                                files.push(new File([blob], `clipboard_${genRandomString(5)}.png`, {type}))
                            }
                        } catch {
                            sc.message.error('Could not read the clipboard. Check your browser permissions.')
                            return
                        }
                        if (!files.length) {
                            sc.message.warning('The clipboard contains no images.')
                            return
                        }
                        await self.handleImageUpload(files)
                    },
                    "action.showCompressApiSetting": function () {
                        sc.getComponent('settingDialog').buildWith()
                    },
                },
            },
            {
                eventName: "click",
                className: sc.pageClass.drawer,
                before: function (bindVar, target) {
                    log("drawer", bindVar, target)
                    let shapeActive = sc.pageClass.shapeActive
                    removeClassAllWithCallback(shapeActive, (e) => {
                        let bindVar = e.dataset.value
                        config[bindVar.split('.')[1]].value = false
                    })
                    target.classList.add(shapeActive)
                    config[bindVar.split('.')[1]].value = parseBoolean(target.classList.contains(shapeActive))
                    self.shapeControl.removeDraggers()
                },
                configToEvents: {
                    "config.penEnabled": function (target) {
                        sc.getComponent('attribute').buildWith(GenPoint.defaultConfigAttribute())
                    },
                    "config.textInputEnabled": function (target) {
                        sc.getComponent('attribute').buildWith(GenText.defaultConfigAttribute())
                    },
                    "config.shapeEnabled": function (target) {
                        let shape = config.shapeSelect.value = target.dataset.shape
                        let att = self.shapeControl.shapeTypes[shape].defaultConfigAttribute()
                        sc.getComponent('attribute').buildWith(att)
                    },
                    "config.defaultPointerEnable": function (target) {
                        sc.getComponent('attribute').buildWith(self.panelControl.defaultConfigAttribute())
                    }
                }
            },
            {
                eventName: 'input',
                className: sc.pageClass.zoom,
                configToEvents: {
                    "action-zoom": function (target) {
                        config.zoom.value = self.parseValueWithType(target.value, 'number')
                        let zoom = config.zoom.value / 100
                        let wrapper = e("#id-canvas-wrapper")
                        wrapper.style.height = (self.canvas.height * zoom) / self.ratio + "px"
                        wrapper.style.width = (self.canvas.width * zoom) / self.ratio + "px"
                        self.canvas.style.transform = `scale(${zoom})`
                        self.textControl.updateFloatTextPosition(zoom)
                    },
                },
            },
            {
                eventName: 'input',
                className: sc.pageClass.canvasHW,
                configToEvents: {
                    "action-canvasHW": function (target) {
                        log("target", target, target.dataset.prop, target.value)
                        let prop = target.dataset.prop
                        if (prop == 'height') {
                            config.canvasHeight.value = self.parseValueWithType(target.value, 'number')
                        } else {
                            config.canvasWidth.value = self.parseValueWithType(target.value, 'number')
                        }
                    },
                }
            }
        ])

        let snapshotContext
        sc.updateActivePanelSnapshot = function () {
            if (this.panels[config.index.value].dataset.type == 'default_blank' && this.canvas.width > 0 && this.canvas.height > 0) {
                let ps = sc.getComponent('panelSelector')
                let snapshot = e(`[data-index="${config.index.value}"] > div > canvas`)
                if (snapshotContext?.canvas !== snapshot) {
                    snapshot.width = ps.w
                    snapshot.height = ps.h
                    snapshotContext = snapshot.getContext('2d')
                }
                snapshotContext.clearRect(0, 0, ps.w, ps.h)
                snapshotContext.drawImage(this.canvas, 0, 0, snapshot.width, snapshot.height)
            }
        }

        sc.refreshConfig = function (tempPanels) {
            log("refreshConfig")
            sc.getComponent('panelSelector').buildWith(tempPanels)
            let max = self.panels.length - 1
            config.index.max = max
            self.savePanel()
            self.switchPanel(max)
        }

        sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
    }

    addPanels(images) {
        this.panels.push(...images)
        this.scene.refreshConfig(images)
        scrollToBottom(e(sel(this.scene.pageClass.images)))
    }

    async readImage(file) {
        if (file.size > uploadConfig.max_size) {
            this.scene.message.warning(`${file.name} exceeds the ${uploadConfig.max_size_desc} limit.`)
            return null
        }
        const image = new Image()
        const url = URL.createObjectURL(file)
        try {
            image.src = url
            await image.decode()
            image.dataset.type = 'user_upload'
            image.dataset.name = file.name.replace(/\.[^.]+$/, '') + '.png'
            return image
        } catch {
            this.scene.message.warning(`Could not open ${file.name}.`)
            return null
        } finally {
            URL.revokeObjectURL(url)
        }
    }

    async handleImageUpload(files, position) {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            const results = await Promise.all(Array.from(files, file => this.readImage(file)))
            const images = results.filter(Boolean)
            if (!images.length) return
            if (position) {
                images.forEach((image, index) => {
                    const offset = index * 20
                    this.shapeControl.handleImageEvent(image, position.x + offset, position.y + offset)
                })
            } else {
                this.addPanels(images)
            }
            this.scene.message.success(images.length === 1 ? 'Image imported' : `${images.length} images imported`)
        } finally {
            loading.classList.add('hide')
        }
    }

    setupUploadImageEvent() {
        for (const target of [e('.image-list'), this.canvas]) {
            target.addEventListener('dragover', event => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
            })
            target.addEventListener('drop', event => {
                event.preventDefault()
                const files = Array.from(event.dataTransfer.files).filter(file => file.type.startsWith('image/'))
                if (!files.length) return
                const position = target === this.canvas ? {x: event.offsetX, y: event.offsetY} : null
                this.handleImageUpload(files, position)
            })
        }
    }

    canvasBlob() {
        return new Promise((resolve, reject) => {
            this.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create a PNG.')))
        })
    }

    async copyImage() {
        const loading = e('#id-loading-area')
        loading.classList.remove('hide')
        try {
            this.shapeControl.removeDraggers()
            this.optimizer.updateAndDraw()
            const item = new ClipboardItem({'image/png': this.canvasBlob()})
            await navigator.clipboard.write([item])
            this.scene.message.success('Image copied')
        } catch {
            this.scene.message.error('Could not copy the image. Check your browser permissions.')
        } finally {
            loading.classList.add('hide')
        }
    }

    async exportImage(index) {
        this.shapeControl.removeDraggers()
        this.savePanel()
        const image = this.switchPanel(index)
        this.optimizer.updateAndDraw()
        const name = persistedConfig.EXPORT_IMAGE_RULE.value === 'original'
            ? image.dataset.name.replace(/[\\/]/g, '_')
            : `${index + 1}.png`
        const blob = await this.canvasBlob()
        const apiKey = persistedConfig.API_VALUE.value
        if (persistedConfig.API_TYPE.value !== 'tinyPng' || !apiKey) return {blob, name}

        const form = new FormData()
        form.append('file', blob, name)
        form.append('apiKey', apiKey)
        const response = await fetch(API_SERVER + '/compressImg', {method: 'POST', body: form})
        if (!response.ok) throw new Error('Compression failed.')
        const result = await response.json()
        if (result.fail || !result.data) throw new Error('Compression failed. Check your TinyPNG key.')
        return {blob: base64ToBlob(result.data), name}
    }

    async downloadImages(index) {
        const current = config.index.value
        const loading = e('#id-loading-area')
        const progress = e('.progress')
        loading.classList.remove('hide')
        try {
            if (index !== undefined) {
                const {blob, name} = await this.exportImage(index)
                FileSaver.saveAs(blob, name)
            } else {
                const zip = new JSZip()
                const count = this.panels.length
                for (let i = 0; i < count; i++) {
                    const {blob, name} = await this.exportImage(i)
                    let entry = name
                    for (let copy = 2; zip.file(entry); copy++) {
                        entry = `${name.slice(0, -4)} (${copy}).png`
                    }
                    zip.file(entry, blob)
                    progress.style.width = (i + 1) / count * 50 + '%'
                }
                const archive = await zip.generateAsync({type: 'blob'}, ({percent}) => {
                    progress.style.width = 50 + percent / 2 + '%'
                })
                FileSaver.saveAs(archive, `archive-${genRandomString(5)}-${new Date().Format("MM-dd")}.zip`)
            }
            this.scene.message.success('Export complete')
        } catch (error) {
            this.scene.message.error(error.message || 'Export failed.')
        } finally {
            this.savePanel()
            this.switchPanel(current)
            loading.classList.add('hide')
            progress.style.width = '0%'
        }
    }

    setupMoveEvent() {
        let self = this
        let draggedShape = null
        let sc = self.scene
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let targetShape = self.pointInElement(x, y)
            if (action == 'down') {
                log("down", draggedShape)
                if (targetShape != null && !targetShape.isCreating()) {
                    draggedShape = targetShape
                    draggedShape.calcalateOffset(x, y)
                    let attributeMap = draggedShape.selected()
                    log("attributeMap", attributeMap)
                    sc.getComponent('attribute').buildWith(attributeMap)

                }
            } else if (action == 'move') {
                if (draggedShape != null && draggedShape.isSelected()) {
                    log("moving", draggedShape)
                    draggedShape.moving(x, y)
                    self.shapeControl.removeDraggers()
                    draggedShape.activateDraggers()
                }
            } else if (action == 'up') {
                if (draggedShape != null) {
                    draggedShape = null
                }
            }
        })
    }

    setupDraggerEvent() {
        let self = this
        let sc = this.scene
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let element = self.pointInElement(x, y)

            self.shapeControl.handleShapeEvent(action, x, y, element)

            if (action == 'up') {
                if (element != null && element.isDeleted()) {
                    element = null
                }
                if (element == null && self.shapeControl.allTextIdled()) {
                    sc.getComponent('attribute').buildWith(self.panelControl.configAttribute())
                    self.shapeControl.removeDraggers()
                    self.textControl.handleTextEvents(event, x, y)
                } else {
                    self.shapeControl.removeDraggers()
                    element?.activateDraggers()
                }
            }
        })
    }

    setupCorsorEvent() {
        let self = this
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let element = self.pointInElement(x, y)
            if (action == 'overmove') {
                if (element != null && !element.isCreating()) {
                    let cursor = element.cursor || 'move'
                    self.optimizer.setCursor(cursor)
                } else {
                    self.optimizer.setCursor('default')
                }
            }
        })
    }

    savePanel() {
        let points = this.penControl.points
        let texts = this.textControl.texts
        let shapes = this.shapeControl.shapes
        this.panelControl.save(points, texts, shapes)
    }

    switchPanel(imageIndex) {
        let self = this
        let v = imageIndex
        config.index.value = v
        self.penControl.resetAndUpdate(self.panelControl.getChanges(v).points)
        self.textControl.resetAndUpdate(self.panelControl.getChanges(v).texts)
        self.shapeControl.resetAndUpdate(self.panelControl.getChanges(v).shapes)
        removeClassAll('image-active')
        for (let block of es('.image-block')) {
            if (block.dataset.index == v) {
                block.classList.add('image-active')
            }
        }

        let img = self.panels[v]
        let ratio = self.ratio
        if (img.dataset.type == "user_upload") {
            ratio = 1
        }

        for (let input of es('.canvas-hw-input')) {
            let prop = input.dataset.prop
            if (prop == 'width') {
                input.value = img.width / ratio
                config.canvasWidth.value = img.width / ratio
            } else if (prop == 'height') {
                input.value = img.height / ratio
                config.canvasHeight.value = img.height / ratio
            }
        }

        return img
    }

    movePanel(from, to) {
        if (from === to) {
            return
        }

        let self = this
        let temp = self.optimizer.panels[from];
        self.optimizer.panels.splice(from, 1)
        self.optimizer.panels.splice(to, 0, temp)

        let tempImageChanges = self.panelControl.imageChanges[from]
        self.panelControl.imageChanges.splice(from, 1)
        self.panelControl.imageChanges.splice(to, 0, tempImageChanges)
    }

    pointInDraggers(x, y) {
        for (let dragger of this.shapeControl.allDraggers()) {
            if (dragger.pointInFrame(x, y) && dragger.active) {
                return dragger
            }
        }
        return null
    }

    pointInElement(x, y) {
        let dragger = this.pointInDraggers(x, y)
        if (dragger != null) {
            return dragger
        }
        let inShape = this.shapeControl.pointInShape(x, y)
        if (inShape != null) {
            return inShape
        }

        return null
    }
}
