# GenOptimizer verification map

From the repository root, use `.agents/skills/verify-gen-optimizer/check map` to list pages and commands as JSON. Run the [doctor](../SKILL.md#doctor) before browser checks. Use a fresh fixture for each scenario. Editor integration requires a matching production bundle.

## Package and rendering

- [JSX and package consumers](jsx.md) cover imports, key precedence and strict TSX.
- [DOM updates](dom.md) cover host identity, refs and native events.
- [Form controls](forms.md) cover user edits, controlled values and reset.
- [Keyed lists](lists.md) cover focus, movement and layer navigation.

## State and lifecycle

- [Components](components.md) cover parent and child updates, batches and callbacks.
- [Hooks](hooks.md) cover reducer order and layout and passive effects.
- [Context and memo](context.md) covers providers, comparisons and skipped ancestors.
- [Portals](portals.md) cover target changes, events and ownership.
- [Stores and handles](stores.md) cover subscriptions, IDs and imperative refs.
- [Boundaries](boundaries.md) cover fallback, failed commits and cleanup.

## Runtime and integration

- [Scene input](runtime.md) covers keyboard, pointer and drawing coordinates.
- [Embedding](embedding.md) covers focus across canvases and engine destruction.
- [Browser history](browser-history.md) distinguishes cached restoration from reload and final exit.
- [Editor integration](editor.md) exercises the [InkTack UI](../../verify-inktack/features/README.md) and checks keyboard focus.
- [React comparisons](react.md) describe the scope of the ordered traces and their prerequisites.

Run [proof](../SKILL.md#drive) for the framework and integration suites. Run the TSX and React commands separately. Report the first differing event and any skipped prerequisites. Matching final markup cannot establish callback order or retained node identity.
