export function listen(signal, target, type, handler, options) {
    const settings = typeof options === 'boolean' ? {capture: options} : options
    if (settings?.signal) {
        signal = AbortSignal.any([signal, settings.signal])
    }

    target.addEventListener(type, handler, {...settings, signal})
}
