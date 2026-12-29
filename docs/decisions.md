# Decisions

What was decided while building, and why.

**One HTML file, no libraries.** It has to open with a double-click and work offline. Browsers do not let a page opened from disk load other files freely, so everything is put into one.

**WebGL 2, not WebGPU.** WebGPU is newer and faster, but is still missing in some browsers. Nothing here needs it.

**A planet of 600 km, not the size of the Earth.** On a planet of real size, a flight at airliner speed shows the same landscape for an hour. At a tenth of that, coasts and climates change within seconds, and the curve of the horizon shows already from a mountain. Mountains keep their real height, or they would vanish.

**Height counts from the sea, and the sea is found by measuring.** The slider can then mean "percent covered", which a person can imagine. A height in kilometres would give a wet planet with one seed and a dry one with the next.

**No sine or power in the ground.** Their last digits differ between browsers, and noise magnifies small differences. Share codes would then give slightly different coasts.

**A cube blown up into a ball.** A grid of latitude and longitude crowds its points at the poles. Triangles from an icosahedron are more even, but harder to split and to number. With the chosen formula the squares of the cube come out fairly equal in size.

**Skirts instead of fitted seams.** Fitting the edges of neighbouring patches needs to know the neighbours, which change all the time. A skirt costs some points and needs nothing. At normal slopes one does not see it.

**The noise block for the graphics card is made on the page.** Calculating noise anew for each pixel was too slow for the number of layers. A file with noise would have made the page larger. Making it takes a fraction of a second at the start.

**Climate sliders do not touch the ground.** Warmth and rain are stored with each point without the sliders, which are added when drawing. So these sliders follow the hand.

**Sea, clouds and air in one pass over the picture.** They lie on perfect balls, for which one can work out the distance exactly. That is sharper than any grid, and needs no sorting of see-through surfaces.

**Air calculated for each pixel, not from a table.** Tables prepared beforehand are faster, but take time after each change of the Atmosphere slider. With a short formula for the light on its way in, 8 to 16 steps are enough.

**Exaggerated slopes in the shading.** With honest shading, mountains can hardly be seen from space. Slopes are therefore lit as if they were up to 2.4 times as steep, less so close to the ground.

**One layer of clouds.** Clouds with volume need many more steps for each pixel, too many for a laptop. Flying through a flat layer looked wrong in the review: everything jumped at once. The layer now melts away within a few hundred metres above and below it.

**Town lights change with distance.** A single pattern looked like glowing blotches from close by. Now a town is a glow from space, main roads from a high flight, streets from a low one, and lamps near the ground.

**The season stands still.** A year would change which pole is light, and somebody who shares a planet wants the other person to see the same.

**Quality adjusts itself.** The only number that matters is how long a picture takes, and only the user's computer can tell. The setting by hand is there for those who prefer beauty or battery.

**Share codes hold only moved sliders.** They stay short and can be read. The price: the way a seed picks its sliders must never change, or old codes would give other planets. Tests hold it in place.

**Seeds are tidied.** Accents typed in different ways, and signs that cannot be seen, would otherwise give different planets for texts that look alike.

**Links only when the page is online.** A link to a file on somebody's disk would show their folder names and work for nobody else.

**No saving of a list of planets.** The address of the page holds the planet, so bookmarks do that already.
