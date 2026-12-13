# Components

Use the [developer guide](../../../../doc/gen_optimizer.md) for API semantics. Start with a matching editor build. Some child ownership cases mount the editor even when nearby cases run in Node.

## Mount, batching, disposal and ownership

```sh
node --test test/gen_component.test.cjs test/gen_batch.test.cjs test/gen_children.test.cjs test/gen_cleanup.test.cjs
```

## Hooks, context, portals, stores and boundaries

```sh
node --test test/gen_hooks.test.cjs test/gen_context.test.cjs test/gen_store.test.cjs test/gen_portal.test.cjs test/gen_boundary.test.cjs test/gen_commit.test.cjs
```

## JSX, forms and package consumers

```sh
node --test test/gen_dom.test.cjs test/gen_forms.test.cjs test/gen_package.test.cjs test/block_spacing.test.cjs
```

## Editor integration and keyboard navigation

```sh
node --test test/examples.test.cjs test/typography.test.cjs test/board.test.cjs test/file_menu.test.cjs test/welcome.test.cjs test/focus.test.cjs
```

For a failed update, drive a second interaction. A preserved screen alone cannot tell you whether the next action will replay the failed update. For the consumer fixture, use [strict TSX](../SKILL.md#strict-tsx).
