# External stores, IDs and imperative handles

## Sub-features

- Snapshot changes during subscription, source replacement and stale notifications
- Keyed label and hint relationships with `useId`
- Layout timing and cleanup for object and callback refs with `useImperativeHandle`

## How to get to it

Run both commands from the repository root. The first loads local package sources. The second needs a matching editor build.

Open **Main menu** and find the **Theme** radio group. In `src/components/theme_picker.jsx`, `ThemePicker` subscribes to the system color scheme with `useSyncExternalStore`. Open **Settings** from the same menu. In `src/components/dialog.jsx`, `Dialog` links its heading with `aria-labelledby` and exposes `show()` and the submit button through a handle.

## Driving it

```sh
node --test test/gen_store.test.cjs
node --test test/theme.test.cjs
node --test .agent/skills/verify-gen-optimizer/portal-lifecycle.test.cjs
```

1. Start in **System** with a dark OS theme. Press **ArrowRight** twice from System to select Light then Dark. Press **Escape**, switch the OS to light and reload. Dark persists until you choose System, which immediately restores light and follows the next OS change.
2. In the store fixture, change the value from 1 to 2 inside `subscribe` without notifying. Expect the display to catch up to `2`. Set the factor to 0 and notify with value 3. The snapshot stays 0. Restore factor 2 for 6, then queue an unchanged reducer action and notify with value 4. Expect `8` and one unsubscribe on unmount.
3. Move fields `a, b` to `b, a`. Follow each label’s control and its `aria-describedby` target. Both ID pairs move intact. Remove and restore `a` for two fresh IDs and six distinct IDs overall. Field `b` keeps its pair.
4. Render the same field twice with value `a`. Its handle reads the mounted text and retains identity. Switch to a callback ref and check that the object ref is already null. Changing to `b` detaches the old handle before assignment. Switch to a callback that returns a cleanup function. Unmount runs that cleanup once.

## Gotchas

- Fail the switch from store `a` to `b`. The first listener still delivers `c`. Retry and expect `stop a` before `start b`. Only the new listener delivers `d`. A notification after `stop b` must never render `e`.
- Trigger a second render from layout. The DOM and handle both report 2 and unmount clears the ref. Trigger it during handle attachment instead and expect `[1, 2, -1, -2]`, with each cleanup recorded once.
