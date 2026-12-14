export function moveNode(parent, node, cursor) {
    if (node.parentNode === parent && parent.moveBefore) {
        parent.moveBefore(node, cursor)
        return
    }

    const focused = node.parentNode === parent && parent.ownerDocument.activeElement
    const restore = focused && node.contains(focused)
    parent.insertBefore(node, cursor)
    if (restore) {
        focused.focus({preventScroll: true})
    }
}

export function placeNodes(parent, nodes, cursor) {
    let start = 0
    while (start < nodes.length && nodes[start] === cursor) {
        start++
        cursor = cursor.nextSibling
    }

    if (start === nodes.length || !cursor) {
        for (let i = start; i < nodes.length; i++) {
            moveNode(parent, nodes[i], null)
        }

        return
    }

    const {last, previous, after} = longestIncreasingSubsequence(nodes, start, cursor)
    let keep = last
    cursor = after
    for (let i = nodes.length - 1; i >= start; i--) {
        if (i === keep) {
            keep = previous[i]
        } else {
            moveNode(parent, nodes[i], cursor)
        }

        cursor = nodes[i]
    }
}

function longestIncreasingSubsequence(nodes, start, cursor) {
    const positions = new Map()
    for (let i = start; i < nodes.length; i++) {
        positions.set(nodes[i], i)
    }

    const tails = []
    const previous = []
    while (positions.has(cursor)) {
        const index = positions.get(cursor)
        let low = 0
        let high = tails.length
        while (low < high) {
            const mid = (low + high) >>> 1
            if (tails[mid] < index) {
                low = mid + 1
            } else {
                high = mid
            }
        }

        previous[index] = tails[low - 1]
        tails[low] = index
        cursor = cursor.nextSibling
    }

    return {last: tails.at(-1), previous, after: cursor}
}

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

        const nodes = items.map((item, index) => {
            const key = keys[index]
            const node = this.#nodes.get(key) ?? this.create(item)
            this.#nodes.set(key, node)
            this.update(node, item, index, items)
            return node
        })

        placeNodes(this.parent, nodes, this.parent.firstChild)
    }
}
