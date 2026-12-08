# GTA Greensboro

A parody open-world driving game set in a stylized Greensboro, North Carolina. It runs in a desktop browser: low-poly streets, a chase camera, traffic, Greensboro PD, and a handful of odd jobs. Nothing here is affiliated with Rockstar Games, Take-Two, or the City of Greensboro, and it does not use their assets.

## Play

From a local checkout:

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173/) and click **Click to play**.

To build the static site:

```bash
npm test
npm run build
npm run preview
```

The playable files land in `dist/`.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move / steer / throttle | WASD or arrow keys | Left stick, RT to accelerate |
| Brake / jump | Space | A or LT |
| Handbrake / sprint | Shift | B |
| Enter, exit, start a mission, repair | E | X |
| Horn | H | Y |
| Radio station | Q | Right bumper |
| City map (pauses) | M | Back / Select |
| Skip the time of day | T | |
| Mute | K | |
| Pause | Esc or P | Start |

Click the city to capture the mouse and orbit the camera. The camera also follows behind you if you never touch the mouse. Scroll the wheel to zoom.

On the map, north is up. Yellow beams are missions. Get the red coupe on South Elm (the marker floats over it), press E, and a star means Greensboro PD is looking. Break line of sight to lose them. Cone Hospital heals you. South Elm Garage repairs a car for $120.

## What's in the city

The map is compressed and stylized, not a survey. You can still find:

- South Elm Street and Market Street downtown, plus Greene, Davie, Eugene, and Fisher
- Hopper Field, standing in for First National Bank Field and the Grasshoppers
- UNC Greensboro and NC A&T
- Friendly Center and Four Seasons Town Centre
- The Greensboro Coliseum, Cone Hospital, and a South Elm garage
- Bur-Mil Park and Lake Brandt
- I-40, I-85, I-840, I-73, and the Urban Loop, with Wendover, Gate City Boulevard, Battleground, Spring Garden, Lawndale, and others

Missions, all started at the yellow beams: **Hopper Run**, **Friendly Delivery**, **Four Seasons Parts**, **South Elm Heat**, and **Urban Loop Rally**. The minimap and the full map draw a street route to the current objective, with a turn hint and chevrons on the road. The distance in the mission line is that route, not a straight line.

A full day takes about 48 real minutes at the Normal time speed (two real seconds per in-game minute). T jumps between day and night. At night the streets stay a readable dark blue, with lamp posts, light on the pavement, and headlights. Mouse look matches a typical PC driving game: right turns the view right, and up looks up. W accelerates, S brakes and then reverses, and A and D steer from the driver's seat, including in reverse. Esc opens pause, where sensitivity and invert options are saved in this browser. The car radio (`Q`) is four fictional stations made of generated tones. There is no licensed music. It plays on foot and in a car. Press `F3`, or open the page with `?debug=1`, for a graphics panel (canvas size, WebGL renderer, draw calls, and whether the canvas is the element under the pointer). The corner stamp is the build that Pages deployed.

## GitHub Pages

`.github/workflows/pages.yml` builds `dist/` and deploys it with GitHub Actions.

The repository owner has to turn Pages on once:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.

The first deploy runs when that workflow finishes on `main`. The site will be at:

`https://<owner>.github.io/gta-greensboro/`

The workflow sets Vite's base path from the repository name. If the repo is renamed, the next build picks up the new path. Pull-request branches do not deploy; merge to `main` does.

## Tests

```bash
npm test
```

The tests cover neighborhood names, road clearance for spawns and missions, parking spots, mission flow, and the arcade vehicle step (acceleration, braking, walls, and car-to-car separation).
