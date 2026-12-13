# JSX and package consumers

## Sub-features

- Standalone ESM imports and the automatic JSX runtime
- Key precedence on inputs and Fragments
- Strict TSX declarations and editor layout lint

## How to get to it

Run from the repository root with dependencies installed. Babel reads `babel.config.json` and imports `@inktack/gen-optimizer/jsx-runtime`. The editor starts in `src/main.jsx`, where `Workspace` mounts `App` with canvas refs. The [TSX consumer](../consumer.tsx) imports the package by name and renders into a document fragment.

## Driving it

```sh
node --test test/gen_package.test.cjs test/block_spacing.test.cjs
.agent/skills/verify-gen-optimizer/check types
```

1. Import the isolated package from a temporary `consumer.mjs`. Mount a counter at zero, increment once, wait a microtask and unmount. Expect `0 → mounted → 1 → updated → unmounted` with no runtime, peer or optional dependencies.
2. Spread props carrying key `first` and title `row` onto an input. Try the spread alone, then before and after `key="second"`. Expect keys `first, second, first` and three unchanged titles. Repeat the two mixed orders on a Fragment and expect `second, first`.
3. Check both Bundler and NodeNext with strict typing and no emit. A numeric Counter step, a canvas pointer cancellation handler reading `pointerId` and a readonly array on a multiple select must compile. A missing step, a canvas ref on an input and an array on a text input must each consume their `@ts-expect-error`.
4. Lint the command menu fixture. Expect diagnostics on lines 4, 7 and 10. Autofix inserts a blank line after each multiline handler or declaration and keeps the two single-line listeners together. The dialog fixture must flag `createElement`, `innerHTML` and `insertAdjacentHTML` once each and accept `<dialog><form/></dialog>`.

## Gotchas

Set `TSC` to the TypeScript 5.9 executable if it is outside your PATH. An unused error directive means the compiler accepted an invalid call. Run the key cases through Babel because calling `h` directly skips the transform.
