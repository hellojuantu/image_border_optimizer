type Attribute = string | number | boolean | null | undefined
type FieldValue<T> = string | number | null | (HTMLSelectElement extends T ? readonly (string | number)[] : never)
type Style = Record<string, string | number | null | undefined>
type Handler<E extends Event> = {handle(event: E): void}['handle']
type Events = HTMLElementEventMap & {
    BeforeToggle: ToggleEvent
    DoubleClick: MouseEvent
    KeyDown: KeyboardEvent
    KeyUp: KeyboardEvent
    PointerDown: PointerEvent
    PointerUp: PointerEvent
    PointerMove: PointerEvent
    PointerCancel: PointerEvent
    PointerEnter: PointerEvent
    PointerLeave: PointerEvent
    PointerOver: PointerEvent
    PointerOut: PointerEvent
    GotPointerCapture: PointerEvent
    LostPointerCapture: PointerEvent
    MouseDown: MouseEvent
    MouseUp: MouseEvent
    ContextMenu: MouseEvent
}
export type RefObject<T> = {current: T | null}
export type Ref<T> = RefObject<T> | ((value: T | null) => void) | null
export function createRef<T = Element>(): RefObject<T>
export type DOMProps<T extends Element = Element> = {
    [name: string]: Attribute | object | Handler<Event>
    [event: `on${string}`]: Handler<Event> | null | undefined
    key?: string | number | object | null
    ref?: Ref<T>
    style?: Style | null
    checked?: boolean | null
    defaultChecked?: boolean | null
    value?: FieldValue<T>
    defaultValue?: FieldValue<T>
    multiple?: boolean | null
    draggable?: boolean | 'true' | 'false' | null
    spellCheck?: boolean | 'true' | 'false' | null
    contentEditable?: boolean | 'true' | 'false' | 'inherit' | 'plaintext-only' | null
} & {
    [K in keyof Events as `on${Capitalize<K>}${'' | 'Capture'}`]?: Handler<Events[K] & {currentTarget: T}> | null
}

export type Component<P> = (new () => GenComponent<P, any, any>) | ((props: P) => Child)
export interface VNode {
    readonly type: string | Component<any>
    readonly key: DOMProps['key']
    readonly props: DOMProps
    readonly children: readonly (VNode | {type: null, text: string})[]
}
export type Child = VNode | Attribute | readonly Child[]
export function h(tag: string, props?: DOMProps | null, ...children: Child[]): VNode
export function h<P extends object>(type: Component<P>, props: P & {key?: DOMProps['key']}, ...children: Child[]): Child
export {h as createElement}
export function element(view: VNode): Element
export function createPortal(children: Child, container: Element | DocumentFragment, key?: DOMProps['key']): VNode
export function createRoot(container: Element | DocumentFragment): {
    render(view: Child): void
    unmount(): void
}

export interface Context<T> {
    readonly Provider: (props: {value: T, children?: Child}) => Child
    readonly Consumer: (props: {children: (value: T) => Child}) => Child
}
export type ContextType<C> = C extends Context<infer T> ? T : never
export function createContext<T>(defaultValue: T): Context<T>
export function memo<P extends object>(
    component: (props: P) => Child, compare?: (previous: Readonly<P>, next: Readonly<P>) => boolean
): (props: P) => Child

type StatePair<S> = [S, (update: S | ((previous: S) => S)) => void]
type Dependencies = readonly unknown[]
type Effect = () => void | (() => void | undefined)

export function useState<S>(initial: S | (() => S)): StatePair<S>
export function useState<S = undefined>(): StatePair<S | undefined>
export function useReducer<S, A extends [] | [unknown]>(
    reducer: (state: S, ...action: A) => S, initial: S, init?: undefined
): [S, (...action: A) => void]
export function useReducer<S, A extends [] | [unknown], I>(
    reducer: (state: S, ...action: A) => S, initial: I, init: (initial: I) => S
): [S, (...action: A) => void]
export function useRef<T>(initial: T): {current: T}
export function useRef<T>(initial: T | null): {current: T | null}
export function useRef<T = undefined>(): {current: T | undefined}
export function useContext<T>(context: Context<T>): T
export function useId(): string
export function useImperativeHandle<T, R extends T = T>(
    ref: Ref<T> | undefined, create: () => R, dependencies?: Dependencies
): void
export function useSyncExternalStore<T>(subscribe: (notify: () => void) => () => void, getSnapshot: () => T): T
export function useMemo<T>(factory: () => T, dependencies: Dependencies): T
export function useCallback<T extends (...args: never[]) => unknown>(callback: T, dependencies: Dependencies): T
export function useLayoutEffect(effect: Effect, dependencies?: Dependencies): void
export function useEffect(effect: Effect, dependencies?: Dependencies): void

type Patch<S> = Partial<S> | null | undefined
type Args<T> = undefined extends T ? [value?: T] : [value: T]
type DomEvent<K> = K extends keyof WindowEventMap ? WindowEventMap[K] : Event

export interface ErrorInfo { componentStack: string }
export class GenComponent<P = unknown, S extends object = Record<string, unknown>, Scene = GenScene | undefined> {
    static contextType?: Context<any>
    static getDerivedStateFromError?(error: unknown): Patch<object>
    constructor(...args: Args<Scene>)
    readonly context: unknown
    scene: Scene
    readonly props: P | undefined
    state: S
    readonly signal: AbortSignal
    listen<K extends string>(target: EventTarget, type: K, handler: (event: DomEvent<K>) => void, options?: boolean | AddEventListenerOptions): void
    onCleanup(callback: () => void): void
    mount(container: Element | DocumentFragment, ...args: Args<P>): this
    buildWith(...args: Args<P>): this
    render?(props: P): Child | void
    shouldComponentUpdate?(nextProps: P, nextState: S): boolean
    componentDidMount?(): void
    componentDidUpdate?(previousProps: P, previousState: S): void
    componentDidCatch?(error: unknown, info: ErrorInfo): void
    componentWillUnmount?(): void
    setState(update: Patch<S> | ((this: this, state: S, props: P) => Patch<S>), callback?: (this: this) => void): void
    forceUpdate(callback?: (this: this) => void): void
    unmount(): void
}

export class PureComponent<P = unknown, S extends object = Record<string, unknown>, Scene = GenScene | undefined>
    extends GenComponent<P, S, Scene> {}

interface Unmountable { unmount(): void }
export function childSlot<K, C extends Unmountable & {buildWith(...args: never[]): unknown}>(
    parent: Pick<GenComponent, 'signal' | 'onCleanup'>, create: (key: K) => C
): {
    (key: null | undefined): undefined
    (key: K | null | undefined, ...args: Parameters<C['buildWith']>): ReturnType<C['buildWith']> | undefined
}

export function bindView<T>(bindings: {[K in keyof T]: (value: T[K]) => void}): (values: Partial<T>) => void

export class GenList<T, K = T, E extends Element = HTMLElement> {
    constructor(parent: Element, options: {
        key?: (item: T, index: number, items: readonly T[]) => K
        create(item: T): E
        update(node: E, item: T, index: number, items: readonly T[]): void
    })
    get(key: K): E | undefined
    entries(): IterableIterator<[K, E]>
    render(items: readonly T[]): void
}

interface Point { x: number, y: number }
type PointerAction = 'down' | 'move' | 'up' | 'overmove' | 'dblclick' | 'mouseenter' | 'mouseleave'
interface SceneDriver {
    restore?(): void | Promise<void>
    update(): void
    draw(): void
    afterDraw?(): void
    afterFrame?(frame: {viewOnly: boolean}): void
    onResolutionChange?(): void
    coordinates?(event: MouseEvent): Point
    blocksDrawing?(): boolean
    unmount?(): void
}

export class GenOptimizer {
    constructor(canvas: HTMLCanvasElement, options?: {
        area?: HTMLElement
        wrapper?: HTMLElement
        keyboardTarget?: EventTarget
        pixelRatio?: () => number
    })
    canvas: HTMLCanvasElement
    canvasArea: HTMLElement | null
    canvasWrapper?: HTMLElement
    context: CanvasRenderingContext2D
    pixelRatio: () => number
    ratio: number
    scene?: SceneDriver | null
    frame?: number | null
    drawing?: boolean
    updateCanvasHW(height: number, width: number): void
    applyResolution(): void
    setCursor(cursor: string): void
    canvasPoint(event: MouseEvent): Point
    registerAction(key: string, callback: (status: 'down' | 'up', event: KeyboardEvent) => void): void
    registerPointer(callback: (event: MouseEvent, action: PointerAction, point: Point) => void): void
    runWithScene(scene: SceneDriver): Promise<void>
    draw(): void
    update(): void
    requestDraw(options?: {viewOnly?: boolean}): void
    updateAndDraw(): void
    destroy(): void
}

export interface GenScene extends SceneDriver {}
export class GenScene {
    constructor(optimizer: GenOptimizer)
    optimizer: GenOptimizer
    canvas: HTMLCanvasElement
    context: CanvasRenderingContext2D
    elements: {draw(): void, update(): void}[]
    components: Map<string, Unmountable>
    lifetime: AbortController
    bindComponent<C extends Unmountable>(name: string, component: C): C
    getComponent<C extends Unmountable = Unmountable>(name: string): C | undefined
    unbindComponent(name: string): void
    listen<K extends string>(target: EventTarget, type: K, callback: (event: DomEvent<K>) => void, options?: boolean | AddEventListenerOptions): void
    unmount(): void
    draw(): void
    update(): void
}
