export function pruneGroups(layers, removed) {
    const affected = new Set(removed.flatMap(layer => layer.groupIds))
    if (!affected.size) {
        return
    }

    const children = new Map()
    for (const layer of layers) {
        layer.groupIds.forEach((id, index) => {
            if (!affected.has(id)) {
                return
            }

            const child = layer.groupIds[index - 1] ?? layer
            if (children.has(id) && children.get(id) !== child) {
                affected.delete(id)
            } else {
                children.set(id, child)
            }
        })
    }

    if (affected.size) {
        for (const layer of layers) {
            layer.groupIds = layer.groupIds.filter(id => !affected.has(id))
        }
    }
}
