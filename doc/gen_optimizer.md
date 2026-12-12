# GenOptimizer

![Controls, components, and events in a scene](../src/public/img/structure.jpeg)

## Start a scene

The entry point in [main.js](../src/main.js) creates one optimizer. A scene registers its controllers before the first update and draw.

```js
GenOptimizer.instance(optimizer => {
    optimizer.runWithScene(MainScene.new(optimizer))
})
```

[MainScene](../src/scene/main_scene.js) adds the background, shape and text controllers in drawing order. The page controller connects those objects to the toolbar and side panels.

## Handle a toolbar action

Register the class of the element that receives the event. The target's `data-value` selects the handler.

```html
<button class="tools" data-value="action.copy">Copy</button>
```

```js
scene.registerPageClass({ tools: 'tools' })
scene.registerGlobalEvents([{
    eventName: 'click',
    className: scene.pageClass.tools,
    configToEvents: {
        'action.copy': () => pageControls.copyImage()
    }
}])
```

The optional `before` and `after` hooks receive the binding name, target, and event. The handler receives the target and event. Dispatch calls the hooks synchronously.

## Handle canvas and keyboard input

Register pointer and keyboard callbacks on the optimizer. The spelling of `resgisterMouse` matches the existing API.

```js
optimizer.resgisterMouse((event, action, {x, y}) => {
    if (action === 'down') startStroke(x, y)
})

optimizer.registerAction('Backspace', status => {
    if (status === 'up') deleteSelection()
})
```

Coordinates are in board units. The viewport applies pan, zoom and pixel density. The first shape in a panel is the top layer. Selection leaves that order intact. PNG export uses the drawing bounds or the imported image frame, independently of the visible area.

## Render a component

Bind a component once per scene. The default `buildWith` calls `builder` on every render and `setupEvents` on the first render.

```js
scene.bindComponent('attribute', Attribute.new(pageControls))
scene.getComponent('attribute').buildWith(panelControls.configAttribute())
```
