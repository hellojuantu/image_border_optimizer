import type {Component, GenComponent, Child, DOMProps, VNode} from './index.js'

export namespace JSX {
    type Element = VNode
    type ElementClass = GenComponent<any, any, any>
    interface ElementAttributesProperty { props: unknown }
    type IntrinsicElements = {
        [Tag in keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap]: DOMProps & {children?: Child}
    }
    interface ElementChildrenAttribute { children: unknown }
    interface IntrinsicAttributes { key?: DOMProps['key'] }
}

export function Fragment(props: {children?: Child}): Child
export function jsx(type: string, props: DOMProps & {children?: Child}, key?: DOMProps['key']): VNode
export function jsx<P extends object>(type: Component<P>, props: P, key?: DOMProps['key']): Child
export {jsx as jsxs}
