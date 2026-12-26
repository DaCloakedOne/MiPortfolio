# Rider guide

## Prompt to paste into Claude Code
> Add the rider guide to my portfolio. Copy `rider.glb` into the public/static folder and `rider-guide.js`
> into the source folder, install `three`, and call `createRiderGuide({ modelUrl: '/rider.glb' })` once
> after the page has mounted (client side only; call `destroy()` on unmount). Give each main section
> `data-rider-stop="Label"` and `data-rider-side="left"` or `"right"`. Check that the rider does not
> cover text or buttons on mobile.

## Model
- glTF binary, metres, +Z forward, Y up, origin on the ground between the wheels
- Animations: `Idle`, `Drive` (wheels spin once per second at timeScale 1), `Wave`
- Named parts: `Steering`, `FrontWheel`, `RearWheel`, `Head`, `ArmL`, `ArmR`, `ScarfTail0`-`ScarfTail5`
- Lighting: use an environment map (e.g. RoomEnvironment), or the chrome and silver look dark

## Options
`createRiderGuide({ modelUrl, size: 280, speed: 520 })` (size and speed in CSS pixels)
