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
     * Rebuild the component and bind events on the first call.
     */
    buildWith(...datas) {
        this.builder(...datas)
        if (!this.eventInited) {
            this.setupEvents()
        }
    }
}