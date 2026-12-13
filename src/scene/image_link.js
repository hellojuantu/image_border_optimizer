export function parseImageLink(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) {
        return ''
    }

    try {
        return new URL(value).href
    } catch {
        return ''
    }
}
