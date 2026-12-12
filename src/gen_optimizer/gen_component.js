import GenControls from "./gen_controls";

export default class GenComponent extends GenControls {
    constructor(scene) {
        super(scene)
        this.scene = scene
        this.eventInited = false
    }

    setupEvents() {
        this.eventInited = true
    }

    template(...datas) {
    }

    builder(...datas) {
    }

    /**
     * 外部使用组件
     */
    buildWith(...datas) {
        this.builder(...datas)
        if (!this.eventInited) {
            this.setupEvents()
        }
    }
}