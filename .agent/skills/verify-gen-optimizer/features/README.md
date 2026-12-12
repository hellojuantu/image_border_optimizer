# GenOptimizer verification map

Start with the [doctor](../SKILL.md#doctor) at the repository root. Run each journey in a fresh test context. The standalone tests load source directly. Editor journeys use the finished bundle.

- [Components](components.md) covers mount, batching, cleanup, retry and menu focus.
- [Scene input](runtime.md) covers pointer coordinates, key transitions and teardown.
- [Keyed lists](lists.md) covers row identity, move targets, keyboard focus and restored order.

Keep the proof log and browser artifacts. Report each failed or skipped entry point separately. A matching screenshot alone cannot establish DOM identity or event counts.
