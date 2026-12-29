# How it works

Written for somebody who can program a little but has never drawn anything in 3D. At the end are questions that an interviewer might ask, with short answers.

## From a seed to a planet

A seed is a short text such as `silent-lagoon-915`. It is turned into a number (a hash), and that number starts a random number generator. The generator picks a kind of planet and a value for every slider. The same text always gives the same numbers, so it always gives the same planet.

That only holds if every computer calculates the same. Adding, multiplying and square roots give identical results in every browser. Functions such as sine or power may differ in the last digit. So the ground is calculated without them.

## The ground

**Noise.** The basis is simplex noise: a formula that gives each point in space a value between -1 and 1 that changes smoothly, without any pattern one can see. It is read in three dimensions on the surface of the ball, so there is no seam and no squeezed pole, as there would be with a flat map wrapped round it.

**Layers.** One layer of noise gives soft lumps. Adding a second one with waves half as long and half as high, then a third, and so on, gives something that looks like land at every distance. The program adds three such stacks:

- *Land masses*: six layers with long waves. They decide where continents are.
- *Ranges*: noise folded at zero, `1 - |noise|`, which makes sharp crests. Each layer only counts where the one before was high, so crests get detail and valleys stay smooth.
- *Hills*: ordinary layers, but each is weaker where the ground is already steep. Real erosion does something similar, at a far higher price.

Before that, the map is bent by another noise, so that coasts wind instead of being round.

**Sea level.** "70% sea" cannot be turned into a height by a formula. So the program measures the height at 6,000 points spread evenly over the ball, sorts them, and puts the sea at the height below which 70% of them lie.

## Showing it without waiting

The planet is 3,770 km round, and close up one can see things a few metres across. Calculating all of it at that detail would take hundreds of billions of points. So it is only calculated where somebody looks, and only as finely as can be seen.

**Patches.** A cube has six square faces. Blow it up into a ball, and each face covers a sixth of it. Each square can be split into four, each of those again, up to 13 times. A patch is one such square with 33 by 33 points. Looking from space, some hundred large ones are enough. Near the ground, small ones are used close to the eye and large ones far off. The rule is always the same: split a patch if its cells would look bigger than about ten pixels.

**Leaving things out.** Patches outside the picture or behind the horizon are not drawn at all.

**Gaps.** Where a fine patch meets a coarse one, their edges do not fit exactly. Each patch has a skirt, a strip hanging down from its rim, which closes the gap.

**In the background.** Up to four workers, programs beside the page, calculate the patches, so the picture never stops. Until a patch is ready, the coarser one stays in its place.

**Small numbers for big worlds.** Graphics cards calculate with about seven digits. Measured from the middle of the planet, that is only good to a few centimetres, and everything would tremble close to the ground. So each patch holds its points relative to its own middle, and that middle is handed over relative to the camera.

## Colours

Each point has a warmth and a rainfall. Warmth falls towards the poles and with height. Rain comes in belts, as on Earth: wet round the equator, dry near 30 degrees, wet again further out. Noise breaks the belts up. The two numbers are looked up in a table with a landscape for each combination, such as jungle, steppe or tundra. Steep ground shows rock, cold ground snow, and low ground beside the sea a beach.

The Temperature and Rainfall sliders only move the place in the table. That is why they work at once, without new ground.

## Air, sea and light

**The sky is blue** because air scatters blue light more than red light. The program does what light does: it follows the ray from the eye through the air in up to 16 steps. At each step it asks how much sunlight arrives there, how much of it is turned towards the eye, and how much of that is lost on the way. Nothing is painted. Red sunsets and the blue rim seen from space come out by themselves, because low sunlight has a longer way through the air and has lost its blue.

**The sea** is not made of points. For each pixel the program works out where the ray meets a perfect ball. It then mixes what is mirrored (more at a flat angle) with what is seen through the water (less with depth). Small waves only tilt the mirror.

**Clouds** are one layer at 7 km. The noise is lying in the graphics card as a block of 64 by 64 by 64 numbers, which is much faster to read than to calculate.

**In three steps.** First the ground is drawn into a picture that also remembers how far away each pixel is. Then a second pass goes over every pixel and adds sea, clouds, air and rings, using that distance. A third one smooths jagged edges.

## The camera

There are three cameras: one looks at the planet from outside, one flies, one flies by itself. All give the same thing: a place, a direction and which way is up. Changing from one to the other glides between them. Speed follows height: the lower, the slower, so that flying feels the same everywhere. The tour looks at seven directions every two and a half seconds, gives each a mark for coasts, mountains and daylight, and gently turns to the best.

## Questions an interviewer might ask

**Why not use a library such as three.js?**
The page should be one small file that works offline, and most of what is special here (patches, precision, air) would have had to be written anyway. For a game with models and animation a library would be the better choice.

**How do you know that two computers get the same planet?**
The ground uses only operations whose results the language standard fixes exactly. A test holds the heights of several planets to the last digit. If a change to the program moved the ground, that test would fail.

**What was hard?**
Precision. Far away, everything fits into the numbers of a graphics card. A hundred metres above the ground it does not, and the ground trembles. Calculating relative to the camera solved that for the points, for the noise and for the sea.

**How do you test a picture?**
By asking about things that can be calculated in another way. The colour of the sky is compared with a slow, exact sum. For stars, rings and clouds, a separate piece of code works out which pixel should show them, and the test looks there.

**What happens on a slow computer?**
The program measures how long pictures take. If they take long, it draws fewer pixels, larger cells and fewer steps through the air. It waits before it tries a higher quality again, and longer each time that fails, so that it does not swing back and forth.

**What if a worker crashes or is not allowed?**
Then the page calculates the patches itself, a few milliseconds of work for each picture. It is slower, but nothing is missing.

**Where would it break first?**
At the most extreme sliders. Mountains of 20 km on a ball of 600 km have cliffs so steep that a grid of points can hardly show them; they look stretched.

**What would you add next?**
Rivers. They need to know the ground around them, not just at one point, so they do not fit a formula that works out each point alone. One would calculate them once for the whole planet on a coarse grid.
