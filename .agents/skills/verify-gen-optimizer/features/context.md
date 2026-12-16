# Context and memoization

## Sub-features

- Provider scope across skipped ancestors, nested providers and separate roots
- Context updates through `useContext`, `Consumer` and class `contextType`
- Shallow equality in `memo` and `PureComponent`, plus custom prop comparisons

## How to get to it

Run both commands from the repository root. The first loads local package sources. The second needs a matching editor build.

Start on a blank canvas with **Lock tool** off. In `src/components/app.jsx`, `Tools` supplies the active tool through `ToolContext.Provider`. Each memoized `Tool` reads that value to set its button’s `aria-pressed` state.

## Driving it

```sh
node --test test/gen_context.test.cjs
node --test test/tool_lifecycle.test.cjs
```

1. Press **R** and check that **Rectangle** is pressed. Drag from `(340, 170)` to `(480, 250)`. **Select** becomes pressed and the new Rectangle layer stays selected.
2. In the `Gate` fixture, change the outer provider from `light` to `dark` to `undefined`. Expect `lightinnerlight`, `darkinnerdark` and `undefinedinnerundefined`. The gate and inner reader each render once. The separate root still reads `default` after the first root unmounts.
3. Render label A at versions 1 and 2, click the counter, then render B at version 3. The comparator sees `[1, 2]` then `[1, 3]`. The click renders `A1` and the final button reads `B1`.

## Gotchas

- An explicit `undefined` reaches the consumer. The default applies only without a matching provider. Dismiss the notice before switching to `dark` and check that only the surviving reader remains.
- Supply `NaN`, `NaN`, `0`, then `-0`. Under `Object.is` both readers render three times. Even with an equal state update pending, the final text is `0/-0/-0`. The same values produce three prop renders for both `memo` and `PureComponent`.
