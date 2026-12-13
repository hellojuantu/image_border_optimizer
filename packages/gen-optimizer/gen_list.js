export default class GenList {
    #nodes = new Map()

    constructor(parent, {key = item => item, create, update}) {
        this.parent = parent
        this.key = key
        this.create = create
        this.update = update
    }

    get(key) {
        return this.#nodes.get(key)
    }

    entries() {
        return this.#nodes.entries()
    }

    render(items) {
        const keys = items.map(this.key)
        const visible = new Set(keys)
        if (visible.size !== items.length) {
            throw new Error('Duplicate list key')
        }

        for (const [key, node] of this.#nodes) {
            if (!visible.has(key)) {
                node.remove()
                this.#nodes.delete(key)
            }
        }

        const parent = this.parent
        let cursor = parent.firstElementChild
        items.forEach((item, index) => {
            const key = keys[index]
            const node = this.#nodes.get(key) ?? this.create(item)
            this.#nodes.set(key, node)
            this.update(node, item, index, items)
            const followsCursor = node === cursor?.nextElementSibling
            if (node !== cursor && !followsCursor) {
                if (node.parentNode === parent && parent.moveBefore) {
                    parent.moveBefore(node, cursor)
                } else {
                    const focused = node.parentNode === parent && parent.ownerDocument.activeElement
                    const restore = focused && node.contains(focused)
                    parent.insertBefore(node, cursor)
                    if (restore) {
                        focused.focus({preventScroll: true})
                    }
                }
            }

            cursor = node.nextElementSibling
        })
    }
}
