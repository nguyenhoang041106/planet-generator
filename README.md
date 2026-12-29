# Planet generator

Whole planets out of a short text, in one browser page that works offline. Every seed gives another world, with mountains, seas, climate, clouds and stars. Turn it, dive down to the coast, fly over it, change it with sliders, and send somebody the code.

![A planet with rings, seen from space](docs/pictures/space.jpg)

*`silent-lagoon-915`. All pictures here were drawn by the page's own code in a test, without the buttons.*

## Assumptions

Nobody was asked while this was made, so these were decided on the way. [docs/decisions.md](docs/decisions.md) gives the reasons.

- It should run on an ordinary laptop with a double-click: one file, nothing to install, no network.
- Looks count for more than exact science. Sizes, slopes and colours are chosen to look good.
- Planets are small, 600 km in radius, about a tenth of the Earth, so that a flight shows something new every few seconds.
- "Share a seed" means a text that somebody else pastes into their own copy of the page. There is no server.
- The page is in English.

## Try it

Open `planet-generator.html` by double-clicking. It needs a browser with WebGL 2, which current versions of Chrome, Edge, Firefox and Safari have. **Guide** in the corner explains everything inside the page.

Seeds to begin with: `silent-lagoon-915` (Earth-like, with rings), `ashen-ridge-287` (green coasts), `early-ridge-766` ([a strange purple world](docs/pictures/strange.jpg)), `opal-garden-800` (lava).

| Coast from the air | A town at night |
| --- | --- |
| ![Green coast with shallow water](docs/pictures/coast.jpg) | ![Streets and lamps beside a dark sea](docs/pictures/night.jpg) |
| ![An island across the water](docs/pictures/flying.jpg) | ![A lava planet](docs/pictures/lava.jpg) |

### Looking and flying

| | From space (Orbit) | Flying (Fly) |
| --- | --- | --- |
| Drag | Turn the planet | Look round |
| Scroll or pinch | Come closer, down to the ground | Change speed |
| Right button, or two fingers | Tilt and spin the view | Look round |
| W A S D | Turn the planet | Fly |
| E or Space, Q or C | Go away, come closer | Rise, sink |
| Arrows | Turn the planet | Look round |
| Shift | Faster | Faster |

On a touch screen a stick and two buttons appear for flying. **Tour** flies by itself along coasts and mountains; drag or press a key to take over.

| Key | What it does |
| --- | --- |
| O, F, T | Orbit, fly, tour |
| N, B | New planet, back one step |
| P | Play or pause the day |
| R | North up |
| I | Save a picture |
| M, H | Hide the controls, hide everything |
| G | Guide |

### Changing a planet

A seed picks one of seven kinds (Earth-like, archipelago, desert, ice, lava, strange, barren moon) and sets every slider. Move a slider and the planet changes with it; the arrow beside it puts it back.

| Slider | Limits | What it does |
| --- | --- | --- |
| Sea level | 0 to 100% | The share of the planet under water. 0 is dry, 100 leaves no land |
| Mountain height | 1 to 20 km | About how high the peaks are |
| Noise scale | 0 to 100 | From small islands to wide continents |
| Roughness | 0 to 100 | Hills and small detail |
| Mountain ranges | 0 to 100 | Sharp crests |
| Twisted coasts | 0 to 100 | Bends the map |
| Stepped cliffs | 0 to 100 | Flat steps with steep edges, as in a canyon |
| Craters | 0 to 100 | How many pits |
| Temperature, Rainfall | -50 to 50 | Move the climate; forests, deserts and ice follow |
| City lights | 0 to 100 | Towns on the night side |
| Atmosphere | 0 to 200% | How thick the air is |
| Clouds | 0 to 100% | About the share of the sky they cover |
| Rings | 0 to 100 | How dense they are |
| Axis tilt | 0 to 90 degrees | How far the north leans towards the sun |

Those under "Land" make new ground, which takes a moment. The others work at once.

### Sharing

**Copy share code** gives the seed and the sliders that were moved, such as `silent-lagoon-915~sea:40~cld:10`. Paste it into the seed box of any copy of the page. Put online, the page also offers a link; opened from disk it does not, because nobody else could open it. The address of the page always holds the code, so a reload or a bookmark brings the planet back. **Save picture** writes a PNG at the highest quality.

## What is simplified

- The planet is a ball of 600 km with mountains of 1 to 20 km. For its size that is far steeper than the Earth, and shading makes slopes look steeper still.
- The ground is layered noise. There are no moving plates, no rivers, no real erosion; smooth valleys are a trick (see [docs/how-it-works.md](docs/how-it-works.md)).
- Climate comes from latitude, height and noise. There is no wind and no rain shadow behind mountains.
- Mountains cast no shadows on each other. Clouds, rings and the planet itself do cast shadows.
- Clouds are one thin layer, which melts away for a moment while the camera passes through it. They are not mirrored in the sea.
- Light that is scattered more than once in the air is an estimate.
- Night near the ground is shown brighter than it would be, as a camera would.
- The season stands still: it is always summer in the north.
- Detail stops at a few metres. There are no trees or houses, only their colours and lights.
- Ground that is still being made shows coarser shapes for a moment.

## What was checked, and what was not

136 tests run without a browser. They draw real pictures through ANGLE, the WebGL library that Chrome uses, and press every button of the page in a simulated one. Several compare the picture with a separate calculation: the colours of the sky against a slow, exact sum, the clouds, stars and rings against where they should stand, the height of the noon sun against the textbook. The ground of several planets is fixed in a test, so an old share code keeps its planet.

After that the page went through a review meant to break it, which found 13 faults; all are fixed. In a last check, 18 faults were put into the program on purpose, one at a time. At first the tests noticed only one of them. With 15 more tests they notice all 18.

**Not checked:** the page has never been opened in a real browser, on a real phone, or on Windows. Its layout was only looked at with a program that turns pages into PDF. How smoothly it runs on a real graphics card is unknown; it lowers its own quality when pictures take long, and **Picture quality** in the controls sets it by hand.

## How it is put together

- `src/core/` numbers: vectors, seeded random numbers, simplex noise.
- `src/planet/` the planet without any drawing: settings and share codes (`settings.js`), the height of the ground (`terrain.js`), climate and landscapes (`climate.js`, `biomes.js`), squares of ground and which of them to draw (`patch.js`, `ground.js`), making them in the background (`maker.js`, `world.js`), the cameras (`camera.js`, `flight.js`), the sun (`sun.js`).
- `src/render/` the picture: `shaders.js` holds the main programs for the graphics card; air, clouds, rings, stars and noise have files of their own.
- `src/app/` the page: buttons, keys, touch, sharing, picture quality.
- `tools/build.mjs` puts everything into `planet-generator.html`. `tools/picture.mjs` draws a planet into a PNG without a browser.

[docs/how-it-works.md](docs/how-it-works.md) explains it in plain words, [docs/decisions.md](docs/decisions.md) says why it was done this way, and [PROGRESS.md](PROGRESS.md) lists the steps.

## For developers

Needs Node.js 22 or newer. The page itself uses no libraries; the three packages are for tests and pictures.

    npm install
    npm test
    npm run build
    node tools/picture.mjs silent-lagoon-915 planet.png 1600 1000

MIT licence, see [LICENSE](LICENSE).
