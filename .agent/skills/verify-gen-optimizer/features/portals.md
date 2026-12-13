# Portals

## Sub-features

- Source context and native event routing at the target
- Keyed ranges, focus and state across moves and target changes
- Parent update order, failed mounts and cleanup in shared containers

## How to get to it

Run both commands from the repository root. The first loads local package sources. The second needs a matching editor build.

Open **Main menu → Settings**. In `src/components/dialog.jsx`, `createDialog` mounts a root in a document fragment and portals the dialog into `document.body`. For event routing, use the fixture with a source section in `main` and a target `aside`.

## Driving it

```sh
node --test test/gen_portal.test.cjs
node --test test/file_menu.test.cjs
node --test .agent/skills/verify-gen-optimizer/portal-lifecycle.test.cjs
```

1. Check that the menu closes and focus enters Settings. Press **Escape**. The dialog disappears and focus returns to **Main menu**.
2. Click **Open** under the dark provider. Expect exactly `capture → dark → bubble`. The target receives both native phases and the source section receives no click.
3. Edit and focus field `a`, then change `ab` to `bca`. The same input keeps focus and `edited`. Removing the fields preserves the other portal’s button. Unmount leaves just the original `before` and `after` nodes.
4. Click the left panel once and change its provider to dark through `memo`. The same button gives `leftdark1`. Switch targets and click the detached button. Expect `left` and `rightdark0`, one release so far and no second click event.

## Gotchas

- Place the target before the parent in document order. Queue the child counter update first, then set the parent step to 2. After one microtask the target must read `2/2`.
- Throw from a sibling during mount. The target keeps `keep` and the ref stays null. Retry for `keepok`, then unmount for `keep`. If a sibling throws after replacing a portal, unmount must also clear the replacement and its ref on either target.
