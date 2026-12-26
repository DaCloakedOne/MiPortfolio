# Rider kit

A 3D rider on an army green motorcycle that follows the mouse cursor.

| Path | What it is |
|---|---|
| `public/rider.glb` | Model with animations |
| `src/rider-guide.js` | Cursor following and a small scripting API |
| `demo/index.html` | Self-contained demo: download and open in a browser |

## Add it to a site
Copy `rider.glb` to the static folder, `rider-guide.js` to the source folder, then `npm install three`.

```js
import { createRiderGuide } from './rider-guide.js';
const rider = await createRiderGuide({ modelUrl: '/rider.glb' }); // browser only
// on unmount: rider.destroy()
```

Options: `size` (360), `speed` (520 px/s), `follow` (true), `gap` (24), `start` ({x, y}), `zIndex` (999).

## Script your own routes
Coordinates are viewport pixels, measured to the rider's centre.

```js
await rider.driveTo(200, 500);           // stops following the mouse
await rider.driveToElement(projectsEl, 'right');
rider.wave();
rider.follow(true);                      // back to following
```
Also: `place(x, y)`, `setVisible(bool)`, `position`, `isMoving`, `three`.

## Model
- glTF binary, metres, +Z forward, Y up
- Clips: `Idle` (engine thump, scarf sway), `Drive` (wheels, thump, flying scarf, smoke), `Wave`
- Named nodes: `Steering`, `FrontWheel`, `RearWheel`, `Head`, `ArmL`, `ForearmL`, `ArmR`, `ForearmR`,
  `ScarfTail0`-`ScarfTail5`, `SmokePuff0`-`SmokePuff11`
- Use an environment map for lighting, or the metal parts look dark
- With "reduce motion" turned on, the rider does not follow the cursor or animate

On touch screens the rider drives to where the visitor taps or drags.
