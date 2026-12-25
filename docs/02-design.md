# 02. Experience and visual design

Read with [`research/04-ux-and-visual-design.md`](research/04-ux-and-visual-design.md), which holds the evidence and the sources for the flows, and [`research/13-visual-identity.md`](research/13-visual-identity.md), which holds them for the look. This document is the decision. A living visual reference is in [`design/concept.html`](design/concept.html), drawn with the owner's real layout.

## 1. Design goals

1. A grower standing at the plot can answer "what needs doing today?" in five seconds and record having done it in two taps.
2. A grower on the sofa in January can lay out the year without reading a manual.
3. The plot on screen looks like their plot, and looks lovely.

## 2. Information architecture

Four tabs in a bottom bar. Settings sit behind a cog on every tab. The title and the buttons beside it stay in one place from page to page, whatever stands under the title.

| Tab | Job | Key content |
|---|---|---|
| **Today** | Operate | The day in a sentence, frost banner, weather, "Needs water", jobs (overdue, today, this week), ready to harvest, upkeep for the month, suggestions |
| **Plot** | See and arrange | The map, View and Edit modes, layer switcher, season scrubber, bed sheet |
| **Plan** | Plan the year | Draft my plan, grow list, crop timeline by bed or crop, sowing calendar, rotation table, crops, seed box |
| **Journal** | Remember | Harvest log and totals, notes, photos, problems, bed histories |

- Default tab: Plan from November to February, Today from March to October. The user can pin either.
- With room beside the page, the tab bar becomes a rail at its left, with the settings cog at the end of it, and a sheet becomes a panel at its right. That is a screen at least 1024 px wide, and a phone on its side (at least 656 px wide and no more than 480 px high), which has no height to spare. Same components, different container. A sheet that is open while a phone is turned goes along, with what has been typed in it and at the place it was read to. Nothing to read or to press is under the Dynamic Island.
- Routes (hash-based): `#/today`, `#/plot`, `#/plot/bed/:id`, `#/plot?sheet=view`, `#/plot?tool=date`, `#/planting/:id`, `#/plan`, `#/plan/list`, `#/plan/rotation`, `#/plan/crops`, `#/journal`, `#/crops/:id`, `#/crops/new`, `#/crops/:id/edit`, `#/problems/:id`, `#/plan/seeds`, `#/seeds/new`, `#/seeds/:id/edit`, `#/settings`. `#/crops` leads to `#/plan/crops`, and `#/seeds` to `#/plan/seeds`. A sheet's open action is in the address too, and so is what it starts with: `#/plot/bed/:id?do=plant&crop=leek&variety=musselburgh` opens the planting form filled in, which is how suggestions and the seed box plant something. `packet` in it names a packet in the seed box, `method` a way of starting the crop, `item` a crop on the grow list, and `planting` a plan to change or to move to that bed.

## 3. The Plot tab

### 3.1 View mode (default)

- One-finger drag pans, pinch zooms about the midpoint, double-tap zooms to the bed. The next double tap goes back out to the whole plot, or straight on to another bed. Zoom and fit buttons are always present for one-handed use.
- **Beds never move in View mode.**
- **The plot lies the way round that fills the screen.** On a phone held upright, a plot that is wider than it is tall is turned a quarter, if that draws it at least 15% larger. It lies level again when the phone is held sideways. This is worked out when the map first opens and when the phone is held the other way, also while the plot is edited. It waits there for a finger that is moving something, for a number that is being typed and for the choices of an action, such as the copies that Repeat lays out, because "Across" is as the plot is seen. A little more or less height never turns the plot, because the bars of a browser come and go, and so does the size of the plot while its sides are pulled: that counts once the editing is over. Only a mode that leaves no more than a low strip of the map, as the sketch does on a small phone, has it lie level until it is over, because on its side it would be tiny there. The north point says how it lies, and pressing it turns the map a quarter, which is remembered on that phone until it lies again as it would by itself. An arrow runs round its needle, because a compass alone does not look like something that turns the map. Names, plants, shadows and drops stay upright whichever way the plot lies.
- The controls (north point, View, scale bar, whole plot, out, in) stand in a row under the plot on a phone held upright, and in two columns at its left and right on a phone on its side and on a wide screen. At rest they cover nothing. They ride on the sheet when it opens, in a row where it leaves too little height for a column. A panel leaves the map of a phone on its side too narrow for two columns, so beside it they stand in a row as well. A map narrower than 358 px has no room for the scale bar, and there the metre grid is the scale. In a browser whose letters are set larger only View grows with them, because it has a word on it. Where the row is still too wide, beside a panel, the three that zoom stand in a second row above the others.
- Tap a bed, tree or structure: it is marked out with a string line and the bottom sheet opens at its peek height. The map pans so the selection stays visible above the sheet, or beside the panel. The plot keeps its size and lies the same way round: one that shrank, grew or turned with every tap would never sit still. Planting brings the bed close, and the whole plot is back when the sheet closes, unless the user has moved the map.
- **View** opens a low sheet with everything about how the plot is looked at: which layer is on (§3.3), the metre grid, turning the plot to the left or the right, and a list in place of the map. While it is open the whole plot stands above or beside it, a little smaller, so each choice shows at once what it does. A map that someone has moved stays where they left it. It closes like any other sheet (§3.5), and a bed that is tapped takes its place. The choice of a layer has a row to itself and everything else shares one, so that about two thirds of a phone held upright are left for the plot.
- **The metre grid** is on until somebody switches it off, which is remembered on that device. It is hairlines over the ground and the soil and under everything that grows or stands there: one a metre, and a stronger one every five metres to count by. Each is a dark line with a light one beside it, so that it shows as well on soil as on grass. It never has figures, because the scale bar has them.
- **The year** lies between the plot and the tabs as a strip of twelve months, for looking at another day (§3.3). It is there before anybody asks for it, because a slider that has to be switched on first is not found. On a phone on its side, which has no height to spare, it stands at the right end of the title bar. Where a panel leaves too little of that bar there is a button "Date" in its place, and the strip comes once that is pressed.
- Long-press a bed: quick actions (Watered, Log harvest, Add note, Report problem).
- Labels: each bed's name on a plate inside the bed (§5.2). A name that does not fit across its bed is turned to run along it, then shortened (Bed 12 to 12, Rhubarb bed to Rhubarb), and one that fits no way is hidden until the map is zoomed in, leaving the bed's water mark if it has one. A plate never covers a neighbouring bed. (The owner's previous tool fails at exactly this.)
- Level of detail: individual plant glyphs when the drawing of a plant is at least about 12 px across; otherwise the bed's rows are drawn as drills (§5.2).

### 3.2 Edit mode

Entered from the "Edit layout" button in the title bar, or from "Move or resize" in the sheet and the long-press menu of the thing that is in the wrong place. The title bar turns to ink and says "Edit layout", the metre grid is on and gets finer as the map comes closer (50 cm, then 10 cm), and Undo, Redo, Add and "Done" take the place of the tab bar. The sheet rests on those four buttons, so they stay in reach while it is open.

- Select first, then drag. Dragging an unselected object pans the map. A path or grass lies under everything else, so a tap selects it only when nothing is selected, and a drag that starts on a bed standing on it pans.
- **The map comes closer by itself** when something small is selected, until its handles stand on its corners with room for a thumb between them. From further off they stand 96 px apart, on a dashed frame around it. It stays there from one thing to the next, and "Done" brings the whole plot back. Once someone moves the map themselves it stays as they left it, because whoever zooms out to carry a bed further has a reason. What an arrow, a number or Undo moves stays in view too. While a finger holds something, nothing but that finger moves the map, which goes along when it reaches the edge. That is not somebody moving the map: when the finger lets go, the thing is shown with its handles again. A handle can stand near the edge itself, so the finger also has to be well further out than where it took hold.
- Handles have a hit area of at least 48 px regardless of zoom. The rotate handle sits outside the box, on the side that is seen at the top. A live label floats above the finger: the size ("1.2 × 3 m"), the angle, the place ("2.4 m from the left"), or the length of the two sides that a corner of an L or an odd shape changes ("Side B 1 m").
- Snapping: neighbour edges and centres, the plot boundary, equal gaps along a row, and the size or angle of a neighbour of the same kind, within 8 px and never more than 15 cm. Otherwise a 10 cm grid (5 cm when zoomed in). Guides are solid lines, unlike the string line round what is selected, and equal gaps show their length. Rotation snaps to 15° with a strong detent at 0° and 90°.
- **Numeric entry** for position, width, length and rotation in the sheet. People measure beds with a tape. A number counts once it is typed to its end, and not when another app comes in front halfway. One that is longer than the plot is read as centimetres, so 282 is 2.82 m, and a step more from there is 2.92 m. For a height the limit is 30 m for a tree and 10 m for anything else. "Across", "down", "left" and "top" are always as seen on the screen, whichever way the plot lies.
- **Shape** gives a bed or an area another outline in the same place: a rectangle, an L-shape, a round one or an odd one. A tape measures sides, so each side of an L or an odd shape has a letter on the map and its length in the sheet. A square corner stays square when one of them is typed. That changes the length of one more side, and it is never one that was measured before if there is another way. Whichever side is typed first, an L comes out as it was measured. When the numbers do not add up, the one that was measured first gives way, and a line under the picture says so: "Side A is 8 m now, to fit side E." The left and top edges stay where they are, as they do when the size of a rectangle is typed. The missing corner of an L is chosen as it is seen. An odd shape has up to 12 corners. Each is dragged by itself, or chosen with a tap on the map or in the sheet and moved with the arrows there. One can be added in the middle of a side, and any can be removed. An outline never crosses itself. The four can be tried one after another: each is made of the outline from before the first, and nothing is stored until something else is done, so the way back gives everything again, the crops too. A small picture in the sheet has the same letters as the map, and stays in view above the fields when the sheet covers the map, unless the screen is too low for both. It is a sketch: a small notch or a thin arm is drawn large enough for its letters.
- **The plot** itself has a button in the title bar: how far it goes across and down, and which of its corners stays where it is with everything measured from it, what lies between the beds, and which way the top of the map faces, as the compass of a phone says it. Whatever then stands over the edge is named below the size, with one button that moves it all onto the plot, but for what is locked. The leaves of a tree may reach over it. The map shows the whole plot while this sheet is open.
- **Add** opens a list of everything that can stand on a plot (§3.4), each with its picture as the map draws it and the size that it usually has. A new bed is like most of the others on the plot, but empty and open. What is chosen lands as near as it can to the middle of what is in view, on the grid, clear of the rest and with a path around it if there is room for one. Paths and trees lie under and over other things, so they land in the middle itself, unless another path or trunk has its middle there. The new thing is selected at once, ready to be moved and resized.
- **Duplicate** puts a copy beside the first, a path's width away, or partly over it where there is no room, but never exactly on it. A tree needs room for its trunk only: its leaves may reach over beds, and over the edge of the plot. **Repeat** makes rows of them, as for nine beds alike: how many across and down, and the gaps between them. The map shows all of them where they will be while the numbers change, and the mode's buttons are "Cancel" and "Add 3 beds" meanwhile, so that the numbers and the map stay in view together. A copy that would be off the plot is left out. They are one step to undo. Copies count on from the last name: Bed 10, Bed 11. A copied bed is made like the first, but what grows in it, lies on it or was noted about it is not copied, and neither is what a water butt holds.
- **What it is** turns a thing into another kind, for a hedge that is really a tree stump. It stays where it is, and a name that says what it was says what it is now: "East hedge" becomes "East fence". A height that somebody measured goes, because the new kind has one of its own, and so do the rootstock and the winter leaves of a tree that is another tree. A message offers "Undo", because choosing the first kind again is no way back to all that.
- Lock and delete.
- Undo and redo buttons are always visible, except while copies are laid out; history persists for at least 50 steps. Presses of an arrow or a stepper that follow each other within about half a second are one step. Deleting shows an "Undo" toast for 6 seconds instead of a confirmation dialog. So does making a bed too small for what grows in it: "1 crop no longer fits in Bed 8", or "1 crop has less room in Bed 8". Undo and Redo say it too, when a crop was planted in the meantime on ground that goes.
- Every gesture has a button equivalent. The arrows (10 cm a press) and the quarter turn are at the sheet's lowest height, in reach of the thumb that holds the phone, and the arrow keys do the same.
- Objects marked `needsConfirm` in the starter layout show a small "Check me" mark, a yellow square with a question mark, until the user edits or confirms them.

### 3.3 Layers and time

- **Layers**, chosen in View, one at a time: Natural, Moisture, Rotation, Soil, Sun, Harvest, Gaps, Water butts. Turning a layer on replaces each bed's soil with one flat colour for its state. Crops are left out, or drawn as plain drills on a layer that is about the ground between them, and nothing is faded (§5.2). The layer "Water butts" is about things beside the beds, so it leaves the beds as they are (§3.4). While a layer is on, its name and its key are above the map, with a cross that takes it off. The key is one line, which is pulled sideways when it is long, so that the map has the same height with every layer. There is nothing there otherwise, so the plot has the room. Edit mode shows the plan itself, so the layer and its key go off there, and come back with Done.
- **Nothing is encoded by colour alone.** On a layer, the plate of a bed says in a word or a figure what its colour means, in place of its name. Where that does not fit there is a shorter one, down to a letter that is in the key. A bed with nothing to tell is white and dashed, and keeps its name. A screen reader hears the name of every bed and then the whole of what the layer says, not shortened.
- **The list says the same in words.** The list that View has in place of the map starts with a strip of the layers. Natural is everything on the plot. Any other layer is one list of the beds with a few words for each: "Alliums in 2026. Legumes in 2025", "Manured Nov '25", "Full sun, about 9 hours on a clear day in June", "Leeks in about 3 weeks", "About half free for 6 weeks, until leeks". For Moisture that is the stamp of its water, with how much or how soon: "Water today about 40 litres, or 4 cans", "Water soon in about 3 days". The beds to see to come first: the driest, those that have had nothing, the ones to pick from soonest and those that are free for longest. Water butts are not beds, so that layer is not in the list. Its tips open from the sheet of every roof and butt instead (§3.4).
- **Moisture** has the four steps from wet to dry: "Wet", "Fine", "Water soon" and "Water today". Only the last two are requests, so only they have the mark of a drop, on the same beds as on the Today screen. A bed that can wait for rain says "Dry", and so does any dry bed when the plot is shown on another day.
- **Rotation** has the family that each bed has this season, by name or by letter. Families that share a bed are side by side in it. What each bed had the season before hangs on a plant label at its foot, which has a point, so that it cannot be taken for the plate. The key starts with one of each, "This season" and "The season before". A bed is in the season of what grows in it: garlic that went in in October is of next year. Trees and other crops that stay are "Perennials".
- **Soil** has what went on each bed in the past year (two years for lime), with its month: "Manure Nov '25". Of several it shows the one that says most about what may grow there next: a green manure that is growing, then manure, compost, a green manure that was dug in, leaf mould and lime. The list has them all, and feeds as well. The sheet of a bed has less, because it is about the bed as it is now (§4.3).
- **Harvest** has when there is next something to pick: "Now", in how many weeks, or the month. That is "Now" on the days that the Today screen has the crop to pick, and until the last of it is logged for what waits in the ground to be lifted, such as leeks. **Gaps** has the ground that is free for three weeks or more, and for how long until the next crop. It leaves out the beds that are kept for something, as those for fruit, for seedlings or for a rest are, and those with a tree in them.
- **Sun** says how many hours of direct sun each bed gets on a clear day in one month, in figures on its plate. A screen reader hears them after the name of the bed. The month is June at first, because gardeners tell full sun (6 hours or more) from part shade (3 to 6) and shade by the sun at midsummer. Light that comes through leaves counts as shade, as gardeners have it. Bare branches take about a third of the sun away, and more as the leaves come out. Low sun, under 10°, is not counted: something beyond the plot is nearly always in its way. The key is two lines: the month, and the three colours. The month opens a short sheet, "Sun and shade", with a strip for the time of day and one of the twelve months. At a time of day each bed is in two flat colours, "sun" and "shade", with slanted lines of shade for "some sun", where it comes through branches that are not in full leaf. The same shadows lie on the grass and the paths, in the tone of every shadow on the plan. The names stay on the plates, and a screen reader hears after each whether the bed is in the sun, partly in shade or in shade. The plot stays in sight above that sheet and changes with each tap. On the smallest phones some beds are too narrow for a plate, so their figure comes with zooming in, as names do.
- Influence zones (root zone, hedge strip, rain shadow) are drawn as dashed lines or open hatches (§5.2) when a tree or a hedge is selected, and always in the Moisture layer. A bed only says whose roots are in it: "Show roots of Apple tree and 2 more" draws them, and hides them again, because they cross half the plot. The sheet has the same dashed line beside the words, and lists the beds or the trees with their share of the water, so that the map is never the only place that says it. The rain shadow behind a wall is only half a metre wide, so it is not drawn, but the water that each bed needs counts it.
- **Season scrubber: the plot on another day.** The flag on the strip of the year (§3.1) stands on today. Pull it, or tap a month, and every bed is drawn as it was or will be then, to the week, with each crop as big as it is by that time. The map keeps up with the finger, and it stays where it is: nothing moves or changes its size when this begins or ends.
  - *It is a mode*, so the title bar turns to ink. It has the date, and in one sentence what there is to see: "7 of 12 beds are empty. Frost is likely." The tabs make way for a week back and a week on, which go on while they are held, the same week of the year before or after, and "Today", which ends it. So do Back and Escape. The strip is a slider to a screen reader and to the arrow keys. A tap on the flag opens the mode without another day, and so does Enter.
  - *Before today* the plot shows what was logged, and *after it* the plan. The flag says which: "Logged, 9 Mar", "Plan, 17 Aug". It goes from the first year with anything in it to the next year, or as far as there is a plan. Before the first thing that was logged an empty bed says nothing about the plot, so the title bar says "Nothing was logged then."
  - *The layer that is on stays on*, for that day, and another can be chosen in View. How wet a bed is, is only known for the days that there is weather for, and the key of Moisture says from when to when that is. There are no water marks on another day, because nobody waters then. The strip has the frosts of the year along its foot.
  - *The sheet of a bed is about that day too*: what grows there then, from when to when, what comes after it, and how much is free for how long. It stays open while the day changes. It has none of the buttons that write down what was done, because those are about today. Neither has the plot: the tips for water butts and the list are back with today. While a form is open beside the plot the strip is not there, because another day would take the form away.
  - What each bed had the season before is on the Rotation layer (above).

### 3.4 Structures

In the Add list the user sees no difference; in the data model they split three ways. **Structures:** shed, greenhouse, polytunnel, cold frame, compost bay, water butt, tap or trough (kind `tap`), fruit cage, gate, bench, stump. **Areas:** path, grass, hedge, fence, pond. **Bed covers** (a property of a bed, not an object): fleece, mesh, cloche, cold frame. Each has a footprint, an optional height (for shade) and type-specific properties. A water butt has capacity, the roof it collects from and a current level, which its sheet asks for once it stands on the plot.

**A water butt keeps count of itself.** Its sheet says how full it is, in the words of a look over the rim ("Half full, about 100 of 200 litres"), and why: what has run in and what was taken out since it was last seen, and what the next rain will do. "How full does it look?" puts that right in one tap, from empty in quarters to full. Two weeks of its level are a chart (§5.3), with the days in words behind a button. Below that are its size and what fills it: a roof on the plan, all of it or one side, a roof elsewhere in square metres, or the user. Two butts that share a roof say so beside what it brings. A change here counts from now on, so what is in the butt stays in it. The sheet of a shed, greenhouse or tunnel says what its roof sheds in an ordinary year and in 10 mm of rain, and lists the butts that it fills. A watering can come from a butt (§4.1), which takes it off the level.

**Where a butt would help** is worked out from the roofs, the walk to the beds and the way past (03 §5.9). The layer "Water butts" marks each place with a dashed ring, and each butt with how full it is on the date of the map. A butt is dashed when nobody has said how big it is, and the key asks for that. The key is one line: how much there is in all of them, and a button with the number of tips. That button, or a tap on a ring, opens a tip in a short sheet under the map, with the one reason that matters most. One button there puts a butt in the place, linked to its roof, and "Not needed" is remembered. Several places have letters, because many a bed has a number, and "Next tip" goes from one to the next. The same tips are in the sheets of the roof and the butt they are about, with all their figures, and the ring shows while such a sheet is open. A butt that stands beside a roof and is not linked to it raises a question instead: "Does the shed fill the water butt?"

### 3.5 The bottom sheet

Three heights: peek (about 96 px), half and full. At its full height it ends below the Dynamic Island. Beside the page (§2) it is a panel as high as the screen, which shows all of it from the start. Its name and its close button stay at the top while the rest is read, and what was used there is in view when the phone is held upright again. Never stacked. It has a visible close button and responds to Back, and so does a sheet about the whole plot, such as View. An action that needs choices shows them in place of the sections, from their top and at half height or more. When it closes, the sheet is as high and scrolled as far as it was.

**Bed sheet**

- Peek: name, size, crop chips, water state badge with "days until water needed", condition badges.
- Half: primary actions as large buttons (Watered, Plant, Log, Condition), then what is growing with the next job for each.
- Full: sections, collapsed by default except the first.
  - **Growing now and next**: plantings with their mini timelines; add planting. The trees that stand in the bed are in it too, with when they are picked, so a bed that holds nothing else is not called empty.
  - **Water**: 14-day chart of rain, watering and soil water; the reason line; soil check ("I checked: wet / moist / dry"); rain-gauge entry.
  - **Condition**: the ledger (§4.3) and current badges.
  - **Rotation**: the last five years of families with any warnings, and what to leave out for now, with the year each can be back. That goes by the season something planted today would be for: this year's until August, then the next. "Add what grew here before" fills in the years before the app: a tap for each crop, no dates. Diseases that stay in the soil join the warnings once the problem library is in.
  - **Sun and shade**: how much sun the bed gets on a clear day in June, what gardeners call that, and how much it gets in December. Then a chart of the year (§5.3), what the estimate rests on, and what stands in the way, with its hours in June and in March, or the months in which it does if June is not one of them. A tap on one of those opens the thing itself, where its height can be put right. A bed that nothing shades in any month says so, with no chart. In part shade, a bed for any crop lists those that grow there all the same.
  - **Problems and notes**: per-bed log.
  - **Bed settings**: name, what the bed is for, soil type and depth, raised or open, cover, mulch, slope, exposure. Each answer is saved at once. What it is for decides what the app suggests for it, and the field says so: any crop, only those that stay for years, or none, for a bed of seedlings and one that rests this year. A bed for crops that stay is left to its trees, if any stand in it.

**Tree sheet**: type, rootstock or size, canopy radius (also draggable on the map), height, the beds it affects and by how much, pruning and feeding jobs. A hedge has the same section, "Size and roots", with its height.

## 4. Key flows

### 4.1 The Today screen, and watering in two taps

Today opens with what the day comes to, in a sentence or two: "5 beds need water and 3 jobs are due. 3 more can wait and 2 crops are ready." A block for each thing follows. One with nothing to say is not there. Other features add blocks of their own (03 §3).

- **Frost.** Only for a frost that would harm something that is out, and it says what: "Cover the courgettes in Bed 3 with fleece before dark." Tonight's is the full-width block in `--alert` above everything else. One that is further off, or one of last night to look at in the morning, is a plain notice. One button says that it has been dealt with.
- **Weather.** What the day is like and how cold tonight gets on the plot. That is the same night, and the same figure, as in the frost warning. Until dawn, "tonight" is the night that is still going on. The week ahead is a tap away. When beds are thirsty, bars compare the rain of the last week with what sun and wind took and with the rain to come. On other days a sentence is enough. An old forecast says how old it is.
- **Needs water.** The thirsty beds, driest first, each with the cans (or minutes) that it wants. A tick logs a good soak for one of them, and **Water all** for all that are left. The toast says how much that was and offers "Undo" and "Change amount" (light, good soak, number of cans). On a plot with a water butt that also says where the water came from. The next watering is taken to come from the same place, as long as the butt holds enough for all of it. Once that is closed, the toast comes again with the amount as it is then, so that all of it can still be undone. Beds that the same rain matters to stand together under one sentence: "Rain is on its way, but young plants can’t wait for it." The beds that can wait come last: "Hold off: about 9 mm of rain is expected on Thu 14 May (80% likely)." Seedlings, new transplants and covered beds never hold off. The same action is on the bed sheet and on long-press.
- **Jobs.** Overdue, for today, and coming up this week: about seven at first, with the others behind "Show more". The user's own jobs for later are there as well, because nothing else lists them. Each job says where, by when, and why in one sentence. A tick means "done today". A tap on the row opens the job: it was on another day, only some of the beds, show it again (tomorrow, on Saturday, in a week or in two), or not needed. A job that is still to come offers only the days after it starts. Pulling the row to the right is a shortcut for done, and to the left for the first of those days, which is mostly tomorrow. The same job in several beds, or for several trees, is one row. A few jobs have a question before they are done, such as what a bed was covered with. What cannot be ticked off yet has an hourglass in place of its box: a sowing that waits for warmer soil, a planting that waits for the last frost, and a crop that is not ready. Whoever did it all the same says so with a tap on the row. "Add a job" is for the user's own, once or every week, month or year.
- **Ready to harvest.** The crops with their pictures, and first those that spoil soonest. A tap asks how much, with last time's amount chosen already, so a harvest is two taps. "That was the last of it" ends the crop, or for one that stays, its season. "Not ready yet" asks again in four days.
- **This month (R33).** The upkeep that no crop, tree or bed asks for, such as checking the stores or cleaning the tools. It comes after everything that has a day, because none of it is ever late, and the opening sentence does not count it. A job is there only if the plot has what it is about, and the title says what that is: "Clean the polytunnel and cold frames". There are four a month at most, first those whose season ends soonest, with the others behind "Show more". Each one that is done leaves one less, and after four it says that the rest can wait. A row works like that of a job: a tick, a tap for more, and a pull to either side. The sheet says why, how in two to four steps, until when, and where the advice comes from. It can be shown again next month, when its season comes round, or never. "Jobs for the month" in Settings turns all of them off, and lists those that were put off or hidden, each with "Show again".

What is ticked stays where it is for two seconds, so that nothing moves under a thumb that is about to tick the next one. A second tap takes a slip back. Everything that is saved can be undone from its toast. While something is being saved, the buttons that save it are off, so a quick second press does not write it down twice.

### 4.2 Adding a planting

1. From a bed ("Plant"), or from a crop ("Choose a bed", below).
2. Pick a crop. What the grow list still has for the season comes first, then what is good to start now, then the rest by when their time comes, each with that time ("Sow outdoors now, until mid Jul"). A crop that was in the bed too recently says so with a stamp and the reason. One search finds crops, other names and varieties, and first those that are on the grow list. Kinds of crop become filters once the library is too long to scroll.
3. One screen then has everything filled in. It opens with the question that people want to settle first, which is when: at the best time, some time in a month, on a day, or "Growing now". A month or a day decides how the crop is started as well, until the user picks another way: sweetcorn in April is sown indoors, and in June outdoors. So does the variety, where it has a season of its own: Aquadulce Claudia takes broad beans to November. Under that stands the plan in a sentence ("80 leeks. Sow in a seedbed from 6 to 20 Mar, and lift from about late Sep."), with the dated chain below it. Then comes the variety, with what there is of the crop in the seed box first (4.8). It is optional, and a line under it says when the chosen one is best started, or which ones to look for when this sowing is only for a few. After that come where in the bed (the free part, or a rectangle that the user draws), rows or a block, and how many plants. The map shows the plants in the bed at their true spacing while the user changes things. Warnings on the time, rotation, condition and room stand there as stamps with their reasons, and never stop anyone.
4. If the bed is full, the plan starts when ground comes free, and says what has to be out by when. If it is full of something that the crop does well among, it goes in among that (below). "Growing now" is for a crop that was there before the app. It opens with a guess, and the day that the user gives decides which way of growing it was: beans sown in November are for early summer. A day that cannot be right is refused at its field.
5. Optional: "Repeat sowings" (every so many days, how many, and no more than the season has time for).
6. Save, with undo. The button says what it does: "Plan 80 leeks", or "Add 80 leeks" for what is growing already. Jobs appear on Today when they are due.

**A planting has a screen of its own.** It says how the crop is doing in a sentence, then lists its steps from sowing to clearing. A tick means "done today", and a tap on the date opens it: to say on which day it was done, or to move the plan. The dialog says what the change does to the harvest before it is saved. Each date that is logged re-flows the later ones. A step that nobody noted, before one that was done, has no box to tick, since it was not done today: a tap says when it was. Its variety is there to be changed, and the packet that it is from, which a tap opens in the seed box. A crop that is picked every year shows its next season, is never late for one that is over, and stays until the user clears it or plans to. Once no season is left before that day, clearing it is the only step that is left. Repeat sowings are linked: a new date can be for this one or for this and the later ones, the variety for one or for all, and any one of them or all can be deleted.

In the bed's sheet, "Growing now and next" lists the same plantings, each with the job that is due within two weeks as a tick box under it. The trees that stand in the bed come between what grows now and what comes next, and a tap opens the sheet of the tree. What is over is folded away.

Status of a planting moves through planned → sown → (pricked out) → hardening → planted out → harvesting → cleared.

**Crops that share the same ground (R30).** The owner asked "how the three sisters would be represented", and how to manage "parts of beds with different crops". Side by side, each planting has its own part of the bed. Crops that grow among each other are plantings of their own too, each with its dates, number and harvest, and they are set out round one another.

- *In one step.* The form of a crop that others do well among ends with a box, "Grow something among the sweetcorn". Once it is ticked, those crops are listed, each with a box of its own, how many there is room for, when they go in, and what one does for the other: "21 plants. Sow outdoors from 11 to 26 Jun. They climb the sweetcorn, so they need no canes." What is ticked is drawn on the map with the rest, and the others make room for it. One that has no room left says so and cannot be ticked. What could only be there once the sweetcorn has gone is no choice at all, and a line under the list says so: "It is too late to start climbing French beans there." Above the list is what to know before starting: the three sisters want a warm bed, and beans that are for drying. The button then says "Plan 3 crops", and one Undo takes back all of them.
- *One that comes later.* "Grow something among it", on the screen of a planting, opens the same list, with the choice of all crops below it. And when a crop is picked for a bed that another one fills, its form has the box "Among the sweetcorn" under the plan in a sentence, with what it would come to there. It is ticked to begin with when the two are known to do well together and nothing speaks against it, neither for this crop nor for those that are there. When something does, the box says what: "Loose-leaf lettuce: they would crowd each other." So beans go up the sweetcorn this summer, and do not wait for a year until the bed is free. The list of beds knows this as well: for beans, a bed of sweetcorn is a good place, "Among the sweetcorn. They climb the sweetcorn, so they need no canes." An empty bed still comes first.
- *The main crop can come last.* Sweetcorn that is planned for a bed of squash has the box "With the winter squashes", which is ticked under the same conditions. The form then lists what is in the bed already and grows among the sweetcorn from then on. That keeps its place and its number, and its dates too unless they do not go with those of the sweetcorn, which is said: "It was planned for 14 to 24 Apr." No plan loses plants by itself. When there are not places for all of them, or when repeat sowings would come closer together, the box is not ticked and says so: "Climbing French beans: room for 21 of the 30." One Undo takes them apart again. In the same way, sweetcorn that failed can be sown again among its beans and squash.
- *Each has its own place in the lists.* The bed's sheet has a row for each, which says what it grows among: "Among the sweetcorn. Sow outdoors 11 to 26 Jun." The screen of each says under "On the same ground" what they do for each other and what to look out for, and leads to the others.
- *They stay together.* A plan that is changed or moved to another bed takes along what is planned among it, with the dates that suit there, and what waits in pots to go in among it, unless that would have to wait for another year. Each has as many plants as before, also in a bed with fewer places, so that nothing is lost on the way through it. One that had all the places there were has all of them again. The form lists what that comes to, with what to look out for under each, such as "Room for 3 of the 9", or beans that become too strong for sweetcorn that goes in late. A plan that is moved to a bed of something that it does well among joins that, and waits for it if it has to: beans for May get dates in June, once the sweetcorn can carry them. "Plan it again", for a main crop that was missed, takes them along to its next season too. When it leaves the bed, a box says "With the climbing French beans and winter squashes", and without it they stay where they are. The sketch has one tile for the main crop, with "+2" on its corner, and moves all of them.

**What holds a crop up (R31).** The owner asked for "options of types of cane supports". Every planting has a support, which is the usual one for its crop until another is picked: a double row of canes for runner beans, netting for sweet peas, a cane for each tomato.

- *On the form*, "Held up by" comes before the number of plants, because how many fit follows from it: a usual bed takes 30 runner beans along two rows of canes, or 18 round two wigwams. What suits the crop comes first, then "No support" and "Something that is there already", such as a fence, and then every other kind. Under it stands what to have ready: "18 canes of 2.4 m, tied together at the top, for 2 wigwams." Crops that stand by themselves have no such question. Bush varieties do, and theirs begins with "No support". Beans that climb the sweetcorn have none either, and get back what was picked for them once they stand by themselves.
- *On the screen of the planting*, the same is under "Support". "Change the support" opens the form of a plan at that question, and the plan then takes the ground that its plants need in the new way, at the same end of the bed. One that has all of its bed fills it again, with as many as there is room for that way. Where there is room for fewer than before, the form says so. What has been started keeps its ground, so there a small dialog says how many of the plants have no room that way.
- *On the map* every kind has its own drawing, over the plants that grow on it and to scale: the canes of a wigwam meet in the middle, a net is a line of crosses, an arch is hoops and rails. A view that hides the crops or shows them as rows, such as Moisture, hides it too. For a plan it is dashed.
- *Among the jobs*, "Put up 2 wigwams" comes in time for the crop, with what it takes, and taking them down goes with clearing the bed.

**The grow list: before there is a bed (R32).** The owner asked for "some way to draft a plan without the commitment", and for a list: "will grow this, not sure where yet". So a crop needs neither a bed nor a date to be in the plan.

- *On the list in one tap*, from the page of a crop or with the plus beside it in the Crops view. The message that offers Undo names the season: "Leeks are on your grow list for 2027".
- *Everything else is optional.* Its page then shows what the list knows, to be changed there: when to start it (at the best time, some time in a month, or on a day), how, which variety, a rough amount, and whether to keep it coming. A month or a day that does not suit the crop is kept, with a line that says when a better time is. So is a way of growing that does not suit the variety, with a line that names some that it does.
- *The Grow list view* of the Plan tab shows the season's list: first what has no bed yet, then what is in one, with its bed and what comes next. From September it opens with the list for next year, which is when autumn sowing for it begins. A crop opens its page, and "Sketch on the plot" opens the whole list on the map (below).
- *Where to put it.* "Choose a bed" lists the beds for this crop at that time, the best first, in three groups: good places, those that could work, and those that are better left. Each says why: what is free then or what it would share its ground with, what grew there before, what is on record about manure and lime, trees that stand in it or take much of its water, and whether its settings keep it for something else. A bed that is kept for its trees is among those that are better left, whatever the crop. "Choose on the plot" shows the same on the map. It is not there for a crop that is to come from a packet, because the sketch does not know about packets.
- *A plan until something is done.* The form of the chosen bed opens with what the list knows, and with the date in sight. Its button says "Plan 80 leeks", and it is only a plan until a first step is ticked. From whichever screen a crop is planted, the list keeps what it knew about it, except for what the user sets on the form. Until then the screen of the planting starts with "Change the plan" and "Move to another bed". Both open the same form, for that bed or another, with its dates as they are. It ends with "Take it out of the bed", which puts the crop back on the list with what was asked for last, and "Drop it", which takes it off the list as well. Repeat sowings that nobody has started on go along, and the buttons say how many.

**Sketching on the plot (R32).** The owner wants "to be able to sketch it into the plot". This is a mode of the map: "Sketch" on the Plot tab opens it, and so do "Sketch on the plot" on the grow list and "Choose on the plot" for one crop. The crops of the season that have no bed yet wait in a strip at the foot of the map.

- *Pick it up and put it down.* A crop goes into a bed with two taps, one on its tile and one on the bed, or it is dragged there. A plan is dragged from bed to bed in the same way, and back to the strip, which takes it out. It lands at the end of the bed that was pointed at, with the time, the way of growing and the amount that the list knows, and is a plan like any other. Nothing is asked. When others are still in the way at its time, it waits for them, but never into a later season than the one that it is wanted for: it rather takes the little room that there is in time. A plan that is moved keeps its dates, also when they went by a few days ago, until it is too late for the crop. What has been sown or planted already stays where it is, but for what waits in pots to go in among a plan that is moved.
- *Signs for a good place.* While a crop is in hand, every bed has a sign: a star for the best one or two, then good, could work, and better not. Each is a shape of its own, the soil of a bed that suits is coloured as well, and the key at the top has the words. Over a bed, the title bar says why not: "Bed 8: better not. Too soon for this bed." The crop then does what the sign said. What nobody would expect is said both before the finger lets go and after: that the ground is only free from mid Jul, that the crop shares it with the sweetcorn, that what is there already is to start later now, that there is little or no room, that a bed has room for 20 of the 40 plants, also of those that go along, or that it is too late for this season, so that the crop goes in for the next one. "Beds" opens the list of beds with all the reasons. The signs advise, and every bed takes any crop.
- *A tile for each crop.* It stands in the bed where the crop does, dashed for as long as it is not there yet on the day that is drawn. Repeat sowings that are still to come share one, and those that have been made have another. A small sign on its corner says that the plan is not in a good place. A tap opens its sheet: when it is sown, planted out and picked, what speaks against the bed, and "Move", "Change" and "Take out". The last one is "Drop" when the list has no place for it any more, because the first sowings have been made or another bed has the crop that it was for. The list has no place for the notes of a plan either, so the sheet and the strip say when some would be lost. A tap on bare soil asks what goes in that bed.
- *Spring, Summer, Autumn, Winter* show what is in the ground then, so that a bed can have one crop after another. After a crop is put down, the plot shows a season in which it is there.
- *Every step can be undone* with the buttons at its foot, also one from an earlier visit. The plot then shows the season again that it showed before the step. "Done" goes back to where it began. All of it works with keys and a screen reader too: each bed says its sign with its name.

**From the crop.** The Crops view of the Plan tab is the library. One search finds crops, their other names and their varieties. A strip picks the kind of crop, what can be started now, or the crops that there is seed of in the seed box, and vegetables stand under a heading for each family. Each row has the crop's picture and when it can be started next. What only some varieties are for shows while it is the time for that, and says so ("Some varieties: sow outdoors now, until mid Nov"). What the search does not find can be added there and then. The search and the strip are kept in the address, so Back returns to the same place in the list.

The page of a crop opens with one sentence: when to start it and when to pick it. Under it are two ways into the plan, and neither commits the owner to anything: "Add to grow list", and "Choose a bed". Below them are the packets of it that are in the seed box, each with its state, and then the year chart, what the crop needs, and when it is ready. Everything that is looked up now and then is folded under its own heading: other ways to grow it, signs to watch for, jobs, varieties, what can go wrong, and the sources. A way of growing that is only for a few varieties names some of them, and each variety says when it is best started. One that the user adds can say which ways suit it. A crop of the user's own starts from the crop that it grows most like, so that only what its packet says has to be filled in: its months are kept as they are typed, and the form says so when they do not add up. From then on it is a crop like any other, marked as your own. It can be changed at any time, and deleted while it is not planted, on the grow list or in the seed box.

### 4.3 Bed condition

"Condition" on the bed sheet opens a row of large chips: Manured, Composted, Mulched, Limed, Green manure sown, Dug, Weeded, Covered, Uncovered, Fed, pH tested. One tap logs it today and inks the block, and the list stays open, because several in a row is usual. A tap on an inked one opens what it was, how much, and the day. "Covered", "Mulched" and "pH tested" ask one thing first, such as what the bed was covered with. The ledger shows as a dated list, and derived badges show on the bed ("Manured Nov '26", "Limed Feb '26", "Covered"). Rules warn at the right moment, for example choosing carrots for a bed manured this winter, or liming within three months of manure.

### 4.4 Logging at the plot

- Harvest: tap the crop on Today or the bed sheet → preset amounts (handful, bowl, trug, or count, or grams by stepper) → done.
- Problem: camera or pick from likely problems for that crop and season → bed is pre-filled → optional note. Logged problems with soil persistence (clubroot, white rot) create a long rotation exclusion for that bed.
- Note: free text or dictation via the keyboard, optional photo.

### 4.5 First run

The bare address opens the welcome until it has been through once on the device, or until anything was entered or restored there without it. From then on the plot is somebody's: no other layout ever takes its place, also not from a tab that still shows the welcome. A plot from before is never asked. The tabs are away meanwhile, and Back goes a page back.

1. On an iPhone or iPad in the browser, and in Safari on a Mac: **"First, put the app on your home screen"**, or in the Dock. The app there has records of its own, so this comes before anything is entered. The steps are in the words of the browser that it is open in, with "Carry on in the browser" below them. Whoever has entered something already is told to make a backup first, above the steps.
2. **"Where is your plot?"** Search a place name, use device location, or type coordinates. "Not now" skips it. This sets weather and frost dates.
3. **"What is on it?"** Start from the plan that is here (the owner's starter layout), a half plot, a full plot, an empty one, or a backup from another device. Each shows its picture as the map draws it. One tap starts, and Undo brings back the plan from before, as long as the message is there. The buttons of Edit layout never reach that far back, because by then the plot may be in use.
4. Land on the Plot with one message: "Tap a bed to see it. Edit layout changes the map."

After that, **"Set up"** on Today says what is left: the home screen, things with a question mark on the map, the soil, what is growing now, a plan for the season (4.10) and a first backup. The weather asks for the location at the top of the same page, as long as it is not known. Nobody ticks the list off. What is done is told from the records, wherever in the app it was done. It shows the most useful one, and the rest when asked. It can be put away, and Settings has it still, with the location.

**"Time for a backup"** comes on Today a week after the last one, if anything has changed since, with one button for the share sheet and "Later" for another week.

### 4.6 Suggestions and gaps

- **"What could go here?"** is an action on any bed with free space (and on a free region when adding a planting). It opens a list of up to eight crops, best first. Each row shows the crop glyph and name, the dated summary ("Sow direct now, harvest from late Sep") and one or two reason chips ("3 years since brassicas", "Limed in Feb", "Seeds in your box"). Cautions show in amber ("Thirsty crop beside the apple tree"). Tapping a row opens the normal planting summary card pre-filled; Save plants it.
- **Gaps** is a view in the Plan tab: a list of free bed-windows of three weeks or more through the year ("Bed 9: free 8 Jul to spring"), each with its top two fillers and a "Plant" button.
- Today shows at most two suggestion cards, and only when a bed is empty now or about to be.

### 4.7 Problems and alerts

- **Alert card** on Today: an icon and title ("Blight weather Thursday and Friday"), which plantings it affects, what to do, and when it stops applying, with Done, Snooze and Dismiss. Frost tonight is the only alert promoted to a banner.
- **Problem picker** (from "Log" or long-press): first the camera button, then "Likely now" (problems for that bed's crops that are active this month), then search of the full catalogue, then "Something else" with free text. Severity is three chips: a few, some, bad.
- Each catalogue problem has a page, which the pages of its crops lead to: how to tell it, what to do and how to prevent it, its months on a year chart, the crops that it harms most, and which of your beds have had it, with the year until which such a bed is out of use.
- A logged soil-persistent problem shows as a red corner flag on the bed in the Rotation layer with "Avoid alliums here until 2041".

### 4.8 Crops and the seed box

The Plan tab's view switcher has Timeline, Calendar, Rotation, Gaps, Grow list, Crops and Seeds, and scrolls sideways when the views do not fit. **Crops** is the catalogue (`#/crops`) with a "Seed box" filter and an "Add to seed box" action on each variety. A variety that is in the box shows its packets, and the action goes once one of them is good. The crop picker in "Add planting" (4.2) is a shorter list of its own over the same search, so both find the same crops.

**Seeds** (`#/seeds`) is the seed box. The owner's words for it: it should "help me manage what I have and what could be planted and what should be replaced" (R28). The view has one segment for each of those three questions, and each segment shows a count.

1. **In the box: what do I have?** Every packet, by the name of its crop: the variety, the year on the packet, how much is left (full, most or some of it, or the number that was counted) and its state in words: Good, Use this year, Test first or Replace. Between the last sowing of a year and new year, "Use this year" reads "Use in 2027". What is used up stands under a heading of its own at the end, without a state. A box of more than a dozen packets has a search. Tapping a packet opens it. That gives the reason for the state, when it can next be sown and what the plan has for it. One tap on a strip changes how much is left. A number that was counted goes down with a stepper, so that no stray tap can lose it. The actions are Sow from this, Still fine (for one to test or replace), Edit and Remove.
2. **Sow now: what could I sow from it?** Everything with something left in it, by when it can next be started on this plot: "Now" ("Sow indoors now, until late Mar"), "In the next four weeks", "Later this year" and "Next year". A packet has one row, for the way of starting it that comes first, and within a group the first to close is at the top. Old seed is there with its state, because it may still come up. Old sets, tubers, cloves and plants are not. A row that the plan already uses says so ("In your plan: Bed 4, mid Mar", and "Bed 4, sown 14 Mar" once it has been). Until a packet has a bed, "Plan it" asks for one and opens the planting form (4.2) filled in from the packet, with the way of starting it that the row names. What is sown in turns, such as lettuce, can be planned again as soon as it has been sown. In midwinter the segment starts with when the first sowing opens: "Nothing to sow from your box until mid Feb."
3. **Replace: what should I buy?** A shopping list with tick boxes, what the plan waits for first, each line with its reason:
   - an empty packet: "Leek seed ‘Musselburgh’. None left";
   - seed too old for the crop: "Parsnip seed ‘Gladiator’. Parsnip seed rarely keeps beyond a year, and this will be a year old at its next sowing";
   - sets, tubers or cloves left from an earlier season, which do not keep as seed does: "Seed potatoes ‘Charlotte’. Seed potatoes do not keep until the next planting season";
   - seed at the end of the crop's usual life, or past the sow-by date on the packet. These stand under "Test first", with how to do that, because a few tried on damp paper can save buying more;
   - too little left for what the plan sows from it: "Your plan needs about 75 seeds. About 40 seeds left" when the seeds were counted, or "3 sowings planned from it. Only some left";
   - a crop in the plan or on the grow list with no packet at all: "In your plan, and not in the box".

   A tick means bought: it puts a fresh packet in the box, dated for the crop's next sowing. The line stays where it was, ticked, until the segment is left, so that nothing moves while a whole order is ticked off, and taking the tick out takes the packet away again. Tapping a line opens it, with the beds that wait for it, Bought it, Still fine and Not growing it. Still fine is only offered while there is something in the packet, and records that a test passed; for a packet with little left it reads "It is enough". Not growing it takes that variety off the list for the season, and reads "Not buying it" when the plan has it. "Copy list" puts the whole list on the clipboard as plain text, one line for each thing, ready to paste into a seed order or a note.

Rules for the seed box:

- **Adding a packet** starts with one search for whatever is printed on it. A variety is enough to find its crop. One that the library does not know goes in as it was typed, once the user has said which crop it is. One page follows with everything filled in: the variety, "Seed" or "Sets" for a crop that is grown from both, such as onions, the year and how much is in it. The year defaults to this year and the amount to full. Both are one tap and never typed, a packet without a year has a button of its own, and the state follows at once. For sets, tubers, cloves and plants the app fills in the year of their next planting instead, and the last day to plant them by. "Add it, then another" goes back to the search, for emptying a whole box of packets into the app. The sow-by date, a count, the supplier and notes are optional, and wait behind a button.
- **Using a packet.** The planting form (4.2) starts its question about the variety with "From your seed box": the packets of that crop, each with its year, how much is left and its state, and with a switch. A packet that is on ties the sowing to it and settles the variety, and for a crop that is grown from both seed and sets, such as onions, which of the two it is. One that goes without saying is on from the start: a good packet of the variety that is wanted, or of the only variety in the box. The user can turn it off, for seed from somewhere else. What to know about the packet stands under it, such as that it holds too few for this bed. The choice is kept with the plan, on the grow list too, for as long as the variety and the way of growing leave it true.
- **One question after a sowing.** When something that is from a packet is ticked off as sown or planted, on whichever screen, the app asks "How much is left?" The answers are "Most", "Some" and "Empty", and never more than there was, or the number that should be left in a packet that was counted. It is asked once, it can be skipped, and the answer can be undone. A plan that names no packet is asked about as well if only one in the box fits it, and the answer then notes on the planting that it is from there. Nobody is asked about a second packet after saying that the first is empty, nor about something that is added as growing already without a packet.
- **Age is a judgement, not a verdict.** A state comes from the year on the packet, the sow-by date and how long that crop's seed usually keeps. Sets, tubers, cloves and plants are good for one planting season. The app never calls seed dead or expired: it says "test first" or "replace", says "about", and shows its reason. A packet with no year counts as good, and says that its year is missing where its state is explained.
- **Today** shows at most one seed card at a time, and only when it helps: "Before you order seed" between November and January, with the crops on the list, and "From your seed box" in the first two weeks of the season of a packet that the plan does not use. Either can be put away for the season.
- Left out on purpose: prices, suppliers' catalogues, barcode scanning and ordering.

### 4.9 Watching growth, forecasting harvest and adjusting the plan

The evidence and the per-crop numbers are in [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md). The idea in one line: **the forecast counts from the latest thing the grower has seen**, so it gets firmer as the season goes on, and the final call is a ten-second readiness test, not a date.

**Observing.** Every planting (and every fruit tree and bush) has an "Observe" action, on its row in the bed sheet and under "Log". It opens one screen of large chips, with the most likely one for that crop and week first:

- **Milestones for the crop, in order, reached ones ticked.** Broad beans: Up, First flowers, Pods forming, Pods filling. Sweetcorn: Up, Tassels, Silks showing. Onions: Bulbing, Tops falling. Potatoes: Up, Flowers open, Tops dying back. Apple: Bud burst, Full blossom, Fruit set, Colouring. One tap logs it today; the date can be changed.
- **How much of the crop**, only where it matters: tops fallen (some, about half, most), seedlings up (patchy, most).
- **"How is it doing?"** Behind, On track, Ahead.
- **"How tall?"** Offered only for crops where height says something (peas, broad beans, runner beans, climbing French beans, sweetcorn, tomatoes, Brussels sprouts): Ankle, Knee, Waist, Chest, Top of the canes, or a stepper in 10 cm steps beside a 1 m cane for scale. Never asked for roots, leaves, onions or squash.
- Optional photo and note. Photos sit on the planting's timeline so that next year can be compared with this one.

The app also asks at the right moment, as a Today job: "Are the broad beans flowering yet?" with **Yes**, **Not yet** and **Skip**. "Not yet" is recorded and moves the forecast, so the answer is never wasted. Limits: one prompt per planting per week, two prompts a day at most, only inside the window when the milestone is expected, and never a leaf count or a growth-stage code.

**Sowings that have not come up.** Each direct sowing gets an expected emergence date from the crop and the soil temperature. If it has passed with no "Up", Today asks "Any sign of the carrots in Bed 7?" with Up, Patchy, Nothing yet. After about one and a half times the expected wait it offers "Re-sow?" and says whether a re-sow is still worth it ("still worth re-sowing until about 5 Jul").

**Forecast.** Each planting row shows its forecast in words, never as a single date:

> **Picking from about 10 to 24 Jun, most likely the week of 17 Jun.** Rough estimate.
> Counted from first flowers on 6 May; pods usually follow 5 to 7 weeks later. A cool April put it about 8 days behind plan.
> *Tell me when the pods start to fill and I can narrow this to about a week.*

- Three confidence words set by the width of the window, shown with a bar of matching length: **Firm** (10 days or less), **Rough** (up to three weeks), **Early guess** (wider).
- Crops driven by warmth (sweetcorn, beans, tomatoes, courgettes, peas) are counted in warmth since the milestone, so a cold spell visibly moves them. Crops driven by day length or by winter (onions, garlic, overwintered beans and brassicas, fruit) are counted on the calendar and say so.
- After a season or two the forecast uses the plot's own record: "On your plot peas have run about a week slower than the book."
- On the timeline the planned harvest bar is an outline and the forecast is solid, so drift is visible at a glance.

**The readiness test.** When the window opens the date gives way to a test: "Check the sweetcorn: press a thumbnail into a kernel. Milky juice means ready." with **Not yet**, **Nearly** and **Ready**. Ready starts the harvest. Crops that spoil fast once ready (sweetcorn, calabrese, cauliflower) say so: "Pick within about 5 days."

**While it crops.** Pick-over crops remind at their own rhythm only while they are cropping ("Runner beans: pick every 2 to 3 days, or they stop flowering"). The end of cropping is forecast from the crop's usual run, cut short by first frost, blight or bolting, and stretched while pickings are still being logged ("Still cropping: extended a week"). After about ten quiet days it asks "Finished?". "That was the last of it" on a harvest log closes the planting and frees the bed.

**Late or early, and why.** When a milestone has not appeared by its cautious date, or arrives well off the likely date, the app says so once and names the most likely cause from what it already knows, in this order: temperature ("the last three weeks ran 2 °C cool"), water (the bed was dry at a critical stage), light (the bed is shaded by the apple tree), a check at planting out (plants were held too long in pots), day length (the date will not move), then logged pests and disease.

**Adjusting.** When a forecast moves a bed's free date by more than about a week and something depends on it, one card appears on Today and on the bed sheet:

> **Broad beans in Bed 4 are running about 10 days late.**
> The leeks were due to follow on 1 Jul. Leeks are happy to wait: **pot them on and plant on 11 Jul**.
> [Accept] [Other options] [Dismiss]

The proposal depends on how long the follow-on can wait and its latest worthwhile planting date:

1. It can wait: hold it, with a "pot on" job ("Kale can wait about two weeks in a bigger pot").
2. It cannot wait (courgettes, squash, sweetcorn, cauliflower and fennel dislike holding), or the latest date would be missed: "Other options" ranks what an experienced grower would do, each with its consequence: plant between the rows now (leeks or brassicas between early potatoes as they are dug); clear part of the bed and plant there; use another bed that is free; switch to a crop that still fits ("too late for calabrese; kale, chard or lettuce still fit"); or sow a green manure.
3. The first crop is early: bring the follow-on forward, or fit a 4 to 6 week catch crop (radish, salad leaves, turnips).
4. A crop has failed or bolted: clear it and offer what fits now.

Later sowings in a succession are nudged the same way so that pickings stay evenly spaced. Accepting changes the plan and can be undone. A dismissed proposal does not come back unless the forecast moves by another week. **The app never changes the plan by itself.**

**Fruit and perennials.** A tree or bush gets a yearly diary of up to seven taps (bud burst, full blossom, fruit set, June drop over, colouring, first pick, last pick). Blossom date forecasts picking for apples, plums and strawberries, and a blossom frost warning appears only for plants logged as in bloom or inside their usual bloom window. Young plants follow establishment rules ("No rhubarb pulled in year one"; "Asparagus: cut for six weeks this year").

**Short-season guard rails** for tender crops, worked out from the first autumn frost: "Stop the outdoor tomatoes at four trusses", "A squash that sets after about 10 Aug will not ripen", "Sweetcorn needs silks by about 20 Aug".

### 4.10 Draft my plan: a starter plan for the whole plot

The owner asked for "some form of automatic planting suggestion if I give you a list of what I'm interested in growing": "easily tweakable, but a starter for ten based on previous crops and manure and stuff as well" (R29). Later they added "some optimisation logic for where to put it", and "some way to draft a plan without the commitment". So the result is a proposal and never a decision. It says where on the plot each crop on the grow list could go, and when, and nothing becomes a planting until the owner uses it.

**Where it starts.** "Draft my plan" is the first button of the Grow list view (4.2), for the season that the list shows. It takes the crops as they are on the list, with the amount, the time, the way of growing and the variety that were asked for. Coming back to it later shows the same draft, with everything that was moved or locked in it.

**Step 1: what do you want to grow?** One screen to fill the list quickly, and no typing is needed.

- Crops are chips to tap, in three groups: "From your seed box" (with "Add all"), "You grew last year" and "Popular on allotments". Search finds anything else in the catalogue.
- Each chosen crop takes a rough amount in one tap: a little, some or a lot. The row then says what that comes to on this plot: "Some: about half a bed, 10 plants". Of a herb that is a few plants, and each of several sowings is half of what a single one would be.
- Two optional switches per crop: "Keep it coming" (repeat sowings, offered only for crops that suit them) and "Must have", which finds a place first when space is short.
- A running line compares what is asked for with what there is: "Your list takes about 7 of your 8 beds". Asking for too much is allowed, because the draft says what did not fit and why.

**Step 2: the draft.** It is there at once, because it is worked out on the phone.

- A picture of the plot shows the crops of the draft in their beds, dashed like everything that is not real yet (5.2), beside what stands there already. Spring, Summer, Autumn and Winter change the day that it shows, as in the sketch, so that one crop can be seen after another. It has only what is in the ground on that day, which is why the words below it list all of them. A tap on a bed goes to what is said about it below.
- Under the picture come a line that sums it up ("18 of your 20 crops have a place") and a section for each bed. It has a row for each crop, in the order in which they go in: how much of the bed, from when to when, and after which other crop ("Half the bed, Jul to Feb, after the early potatoes"). The row shows the two strongest things that speak for the place, and every caution as a stamp. What is in the bed already has a row too.
- A tap on a row opens the sheet of that crop: when it is sown, planted out and picked, everything that speaks for the place and against it, a sentence each, and the actions in the table below.
- "No place yet" lists the crops that are left, each with the reason and what would help: a smaller amount and the bed that has room for it, a place before the others, or leaving it out this year. One that came onto the list after the draft says that there is room, and one tap puts it there with all the others left as they are.
- Crops that stay for years are listed with "Choose a bed" (4.2). The draft does not decide where rhubarb goes for the next ten years.
- Where the app knows too little, the draft says so and offers the fix. A bed for which nobody has noted what grew there says that the rotation cannot be checked, with the way to add last year's crops.

**Tweaking.** Each change is on the screen at once, and can be undone.

| Action | What it does |
|---|---|
| Move | Lists the other beds, the best first, under how well they suit the crop, as "Choose a bed" does. Each says why, and what would have to make way: "The onions go to Bed 2". A tap moves the crop, which then stays where its owner put it. |
| More or less | A little, some or a lot. The crop gets a place of the new size, in its bed if there is room, and the others stay. |
| Earlier or later | Sets the time on the grow list. The crop keeps its place, and what follows it in the bed waits for it. |
| Keep it in Bed 3 | Locks a crop in the place that the draft chose. |
| Leave out | Takes the crop out of the draft. It stays on the list. |
| Try another | Finds other beds for everything that is not locked, wherever that does about as well. Undo brings the last one back. |
| Draft again | Works out everything that is not locked from the start, such as after new crops or new records. |

**Using it.** "Use this plan", which is at the end of the page as well, as "Use all of it", turns the draft into plans with their dates and jobs, in one step that a single Undo takes back, and shows them on the plot in the sketch (4.2), where each can be dragged on. A bed can also be used by itself. From then on they are plans like any other, which can be changed, moved and taken out again. The list then shows them as in the plan, and the draft has only what is left. A plan that is taken out of its bed is back on the list, and can be drafted again.

**What it weighs.** First, that every crop finds a place, and the must-haves before the others. Then what would harm a crop, and last what does it good:

1. The season: whether there is time for it once its bed is free, from the frost dates and the cover of the bed.
2. What grew there before: its family, the years since, and diseases in the soil that were logged. A place that the rotation rules out is never proposed.
3. The soil, from the ledger: hungry crops where manure or compost went, roots away from fresh manure, brassicas after lime and potatoes not.
4. Sun and wind: crops for full sun out of the shade, and tall ones where they keep the light off no other bed and are out of the wind.
5. Water: thirsty crops away from the roots of trees and hedges, and near a butt or a tap where there is a choice.
6. Company in the bed: one family together, so that one net covers it and next year is simple, but no tomatoes beside potatoes, because of blight. After it, a crop that likes to follow it.

Reasons are shown with the strongest first. A caution is always shown, and never hidden behind a good score.

**Limits, said plainly in the app.** It is a starter. It gives each crop one part of one bed. It does not grow one crop among another, which the planting form does (4.2). It leaves everything alone that is planted or planned already, and every bed that is kept for something else, such as one for fruit trees. And it only knows the beds of the plot, so it cannot offer to grow a crop in pots at home.

## 5. Visual design: "Living Plot"

The evidence, the audit of the first design and the typeface tests are in [`research/13-visual-identity.md`](research/13-visual-identity.md).

An allotment already has a graphic language, and it is a printed one: the cropping plan, the seed packet, the plant label and the job list in the shed. All four are flat ink on a plain ground, and all four were made to be read outdoors with soil on your hands. Living Plot is those four things made live. It borrows their structure and none of their age: no faded paper, no worn textures, no ornaments.

The app is used in full sun, in one hand. Sunlight squeezes every pair of colours towards the same small contrast, so what survives is what is furthest apart in lightness and is drawn large and thick. The rules below follow from that as much as from the look.

**Seven rules.** Every screen is judged against them (§7).

1. **Print, not glass.** Flat opaque inks on a white ground. No gradients, blur, glow, translucent panels or soft shadows. A tree's canopy is the one thing drawn see-through, because the beds under it matter.
2. **One ink for words.** Text is `--ink`. A softer second ink, `--ink-muted`, is allowed for supporting sentences and a test holds it above 7 to 1. There is no grey text. Rank comes from size, weight and position.
3. **Ruled, not boxed.** A section starts under an ink rule with its heading. Rows are divided by a line. Nothing sits in a rounded card. Outlines are kept for things that can be pressed and for labels.
4. **Shape says what a thing is.** A fact is written on a pointed plant **label**. A state is a **stamp**: a small square that holds the state's mark, with its word beside it in ink. An action is a **block**, with its word inside it. A quiet stamp is outlined and one that asks for action is solid. A stamp's word is never inside a fill, so a state cannot be taken for a button, even with all colour removed.
5. **Colour means something.** Green is "do this": primary actions, the active tab, done. Blue is water. Yellow is "soon". Red is "today" or a problem. The thing that is chosen is ink reversed out to white. Colour is never decoration and never the only signal.
6. **The plot is the picture.** The map is where the colour and the drawing are, and the only place boldness is spent. Everything around it is plain, sturdy and quiet. A crop is always shown by its own drawing on a square of soil, never by an emoji or a stock icon.
7. **Words do the work.** Whole short sentences ("3 mm of rain in 9 days against 31 mm lost"), not facts joined by dots. No capitals for labels, no label above a heading, no emoji.

### 5.1 Tokens

`src/ui/tokens.css` holds the values, and `tokens.test.ts` holds them to the rules and keeps the concept page's values equal to them. The light theme is shown. Every theme defines the same names.

| Token | Light | Use |
|---|---|---|
| `--ground` | `#FFFFFF` | The page. `--surface` (sheets and dialogs) is the same white: one paper. `--parchment` is the old name of `--ground`, kept until nothing uses it |
| `--wash` | `#EEF1EC` | Pressed and resting fills behind controls. Never the only sign of a state |
| `--ink` | `#0E1A14` | Words, rules, outlines |
| `--ink-muted` | `#3B4A41` | Supporting sentences. 9 to 1 on white |
| `--leaf` | `#1F5A3A` | "Do this": primary blocks, the active tab, ticked boxes. Text on it is `--on-leaf` |
| `--water` | `#1259B5` | Water: watering actions, rain, the drop. `--water-deep` is water text on `--water-soft` |
| `--caution` | `#F2A100` | "Soon": the solid square of a Water soon stamp, with its mark in `--on-caution`. It always keeps an ink outline, because yellow has no edge on white |
| `--amber` | `#7A4400` | The same warning as text or an icon on white |
| `--alert` | `#C0221A` | "Today", problems, frost tonight. Text on it is `--on-alert` |
| `--rule`, `--control-line` | `#0E1A14` | Section rules and the outlines of controls, drawn at `--stroke` |
| `--line` | `#8A958E` | The line between rows that spacing already separates. It never carries meaning |
| `--stroke` | `2px` | The thickness of every rule and outline that carries meaning. 3 px in Bright sun |
| `--weight-text` | `400` | The weight of running text. 500 in Bright sun |
| `--shadow-card` | `none` | There are no soft shadows. `--shadow-sheet` is a hard ink rule along the top of a sheet |
| `--leaf-soft`, `--water-soft`, `--amber-soft`, `--alert-soft` | pale tints | Nothing uses them any more, and `look.test.ts` fails on one in a screen. They go, with `--parchment`, in the next contract PR. A tint is never how a state is told |

Dark theme: ground `#0F1512`, ink `#EEF3EE`, leaf `#8FD9A8`, water `#8FBCFF`, caution `#FFC24A`, alert `#FF8F80`, with dark text on the solid colours. **Bright sun**: pure white and pure black, a darker green, blue and red, `--stroke` at 3 px and running text at weight 500. Bright sun is a light theme and stays one, because light grounds read better in glare.

Map fills, as tokens `--map-<name>`: `soil` `#6B4A33`, `soil-wet` `#4A3223`, `soil-dry` `#A07D5E`, `soil-manured` `#553726`, `grass` `#9DBF7A`, `grass-shade` `#86AC66`, `woodchip` `#C9A46B`, `gravel` `#B9B5A9`, `paving` `#C8C2B4`, `fabric` `#373E41` (black landscape fabric), `timber` `#8A6A45`, `hedge` `#3E6B3A`, `canopy` `#5E9A55` at 70% opacity, and `shadow`, one flat tone. New with this design: `key` `#0E1A14`, the line round built things; `plate` `#FFFFFF` with `plate-ink` `#0E1A14`, for names on the map; `plate-water` `#1259B5`, the blue of a drop or a root-zone ring drawn on the plate colour; and `selection` `#0E1A14`, the ink of the line round what is chosen, which is drawn over a casing in the plate colour. A plate is light in every theme, so in the dark theme `plate-water` is a dark blue where `--water` is a pale one, and a test holds it, the key line and the selection line to 4.5 to 1 on the plate. Moisture: `--moist-wet` `#0A2E63`, `--moist-fine` `#3F86BB`, `--moist-soon` `#F2A100`, `--moist-today` `#C0221A`. Hours of direct sun on a clear day: `--sun-full` `#FFD940` for 6 or more, `--sun-part` `#A8A077` for 3 to 6, `--sun-shade` `#4A5470` for fewer. They step from light to dark, so that they can be told apart in grey, and so do the next two sets. What last went on the soil: `--soil-manure` `#3B2314`, `--soil-compost` `#7D5230`, `--soil-mould` `#CC9142` for leaf mould, and `--soil-lime` `#EFE3C2`; green manure has its colour of the table below. When a bed is next picked: `--pick-now` `#1F6B35`, `--pick-soon` `#85B236` within a month, and `--pick-later` `#DCE3B4`. On every layer a bed with nothing to tell is the plate colour with a dashed outline.

Rotation groups use the Okabe–Ito set, each with a letter and a token:

| `rotationGroup` | Letter | Token | Hex |
|---|---|---|---|
| brassica | B | `--rot-brassica` | `#0072B2` |
| legume | L | `--rot-legume` | `#009E73` |
| allium | A | `--rot-allium` | `#CC79A7` |
| solanaceae | S | `--rot-solanaceae` | `#D55E00` |
| umbellifer | R | `--rot-umbellifer` | `#E69F00` |
| cucurbit | C | `--rot-cucurbit` | `#F0E442` (dark outline) |
| chenopod | O | `--rot-chenopod` | `#56B4E9` |
| perennial | P | `--rot-perennial` | `#555555` |
| flexible | F | `--rot-flexible` | `#8A8F87` (hatched) |
| green-manure | G | `--rot-green-manure` | `#7A9A3A` (stippled; mustard counts as brassica, clover and tares as legume) |

**Type.** Two faces, both open-licence and self-hosted.

- **Besley**, bold, is the voice: screen titles, section headings, the name at the top of a sheet and large figures. It is a Clarendon, the sturdy slab serif of seed packets and show posters. Never smaller than 20 px, never italic, never in capitals. It always uses its own proportional figures: the font draws its bold tabular zero at the wrong weight, so `index.css` turns tabular figures off for headings and for the `font-display` class.
- **Fira Sans** is the workhorse: everything else. 400 for sentences, 700 for names, labels and buttons, italic only for botanical names. Its zero cannot be read as a letter, its I, l and 1 all differ, and it has tabular figures, which `index.css` turns on for the whole app so that columns line up.

| Class | Size / line, px | Use |
|---|---|---|
| `text-label` | 14 / 18 | Bold only: tab labels and names on map plates. The smallest type in the app |
| `text-small` | 15 / 21 | Supporting sentences. Bold on labels, beside stamps and on small blocks |
| `text-body` | 17 / 24 | Running text and list rows |
| `text-lead` | 20 / 26 | The one sentence a screen opens with |
| `text-heading` | 24 / 30 | Section headings, in Besley |
| `text-title` | 30 / 36 | Screen titles, in Besley |
| `text-numeral` | 40 / 44 | Large figures, in Besley |

Text is left-aligned. No capitals, no letter-spacing, no centred paragraphs. A fact that must be read at a glance, such as a state or an amount to water, is bold beside a stamp or is a figure of 24 px or more. "Semibold" is set to 700, because Fira Sans has no 600 and Besley is drawn at 700.

**Shape.** Corners go by role, not one radius everywhere: `rounded-control` and `rounded-card` are 6 px (blocks, fields, dialogs), `rounded-tag` is 3 px (tick boxes), a stamp's square has square corners like the plate it comes from, `rounded-sheet` is 0 because a sheet is a sheet of paper, and `rounded-full` is only for things that are round, such as a radio button or a water butt. Nothing is pill-shaped. A rule or outline that carries meaning is `--stroke` thick. Spacing is on a 4 px grid.

**Motion.** Interface transitions 150 to 250 ms ease-out, growth morphs 400 ms, and 340 ms for the plot to swing round when it is turned, so that nobody loses their place. Motion only answers an action or shows time passing on the scrubber: no entrance animations, no hover lifts, no pulsing. Everything respects `prefers-reduced-motion` and an in-app "Calm" switch.

**Icons.** The app's own actions and tabs (water, plant, log, condition, the four tabs, the sketch, frost, the weather, the drop that empties) get our own icons, in `src/ui/icons`: drawn for 24 px, with solid parts so that they hold in glare. Lucide is kept for ordinary utility icons (close, back, search, settings). Every icon's line is 2.5 px on screen at any size, ours and Lucide's alike: `main.tsx` sets it once for the whole app, because a stock icon's line is 2 px and thins further when the icon is drawn small. The drop is drawn smallest of all, in a stamp or on a plate, and its line is 2 px on screen at any size. No emoji anywhere. Plants and map objects are our own procedural art (§5.2).

### 5.2 Map art

The map is drawn as a printed plan that happens to be alive.

- **Two kinds of thing, drawn two ways.** Built things (the boards of a bed, a shed, a butt, a paved path) have square corners and an ink key line in `--map-key`, about 1.2 px on screen at any zoom and half as thick again in Bright sun. Living things (plants, trees, hedges, grass) are flat cut shapes in two or three tones with no outline.
- **Flat.** No gradients, grain, blur or filters. Texture is a few printed marks in a second tone (tufts on grass, flecks on woodchip, scallops on a hedge, joints in slabs, the weave of landscape fabric), sparse enough to stay quiet at fit zoom. Textures are small pre-rendered tiles scaled in world units. "Textures" in Settings switches them off. Then the ground and the soil are flat colours, and the only marks left are those that say something: manure, mulch, weeds, covers and landscape fabric.
- **Shadows** are flat, hard-edged and offset to a single sun direction. Everything that stands on the plot casts one tone, `--map-shadow`, except the plants. They cast a lighter one, the art's own shadow colour at 22%, or 12% under an open plant such as sweetcorn or a carrot (`src/art/style.ts`). Plants stand close together on dark soil, and in the full tone a young plant stands on a dark disc and a full bed turns muddy. A canopy casts none: it is already see-through, and a shadow seen through it only muddies the picture. Things of about one height, such as two beds, never shade each other, and a shadow stops where the plot does.
- **Beds**: a timber edge with the key line, then soil. Soil tone carries moisture (darker when wet, paler when dry) and texture carries condition (manured has darker flecks, mulched has straw dashes, covered has an open mesh hatch in the plate colour, weedy has scattered tufts). Tone is never the only signal, because the bed's plate says when there is something to do about it. A bed's edge always comes from its boards and key line, never from its fill: dry soil and woodchip are close in lightness.
- **Names sit on plates.** A bed's name is on a white plate (`--map-plate` with the key line, text in `--map-plate-ink` at `text-label`, 20 px high at any zoom) at the top left of the bed, like a label pushed into the soil. There is never text on soil, grass or leaves, and never a halo. Plates draw above canopies.
- **A plate never leaves its bed.** It is one line, and it is fitted in the order the map core uses for names: across the bed; if the name is too long for that and the bed is taller than it is wide, turned to read up the bed; then the bed's short name, if it has one, which is the number its name ends in or the name without the word "bed"; and if nothing fits, no plate at all, or the water mark alone at the top left. The name is still in the sheet and in the spoken label, and returns as the map is zoomed in. At the zoom that fits a whole plot on a phone, many beds will show a short name or none. That is intended: the picture and the marks are the overview.
- **The water mark.** A bed that somebody has to water has a square joined to the end of its plate, and it is the stamp that Today gives the same bed (§5.3): one third of a drop in `--on-caution` on solid `--caution` for Water soon, and an empty drop in `--on-alert` on solid `--alert` for Water today. Every other bed has none, also one that is dry but empty, or that can wait for rain. The first version had a drop on every plate, full and blue where there was plenty, and it was read as "water this": on a map a mark is an instruction. How wet a bed is, in all four steps, is in its sheet, in the list and in the Moisture layer, which writes it on the plates in words. In the list and in its sheet, a bed that can wait for rain says Dry, because "Water today" is an instruction as well. The mark stays upright when its plate is turned. It is always drawn whole: on a bed smaller than the mark it is centred on the bed, and where two would overlap, the one that asks for water sooner is drawn on top.
- **Plants**: a glyph grammar per family, drawn top-down at true spacing, in five growth stages (seed dot, seedling, juvenile, mature, fruiting or bolting). Variation comes from a random seed fixed per planting so rows look organic but never flicker.

| Family | Glyph archetype |
|---|---|
| Brassicas | Overlapping rounded rosette; purple flecks for sprouting broccoli, tight white centre for cauliflower |
| Alliums | Thin radiating strokes; leeks as a fan |
| Legumes | Paired leaflets around a cane dot; wigwam or row of canes for climbers |
| Potato family | Compound leaf cluster; potatoes as a ridged mound with tufts; fruit dots for tomatoes |
| Roots and umbellifers | Feathery top with a coloured shoulder ring (orange, cream, purple) |
| Beet family | Upright glossy leaves with coloured midribs |
| Cucurbits | Large lobed leaves on a trailing vine with fruit |
| Salads | Frilly rosette |
| Sweetcorn | Starburst of strap leaves |
| Strawberries, rhubarb | Trifoliate clump with red dots; large crinkled leaves on red stalks |
| Soft fruit | Scalloped bush with berry dots |
| Trees | Seasonal canopy (bare, blossom, leaf, fruit, autumn) drawn at 70% so that the beds under it show; a solid trunk dot in the key colour, ringed in the plate colour, so the tree can be found under its own leaves; a dashed root-zone ring. A tree that bears no fruit, which is one with no crop, goes from bare to leaf to autumn, and an evergreen is in leaf all year |
| Green manure | Even fine stipple across the area |

- **Level of detail.** Plants are drawn one by one when the drawing of a plant is about 12 px or more across on that day: a strawberry is drawn small in winter, however wide it is. Below that the bed shows its **drills**, as a cropping plan does: a line along each row in the crop's deep tone, with dashes in its pale tone, at the true row spacing. Plants that stand 30 cm apart or more and do not meet yet are dots along their row instead of a line, because each of them counts. A dot is never too small to be seen on the whole plot. A bed never falls back to a tinted swatch.
- **Not yet real is dashed.** A bed in which nothing grows shows a dashed outline in the plate colour, until one crop is planned for the whole of it. A crop that is still to come is dashes and nothing else: along its rows from afar, in the crop's pale tone, and close by a ring round the place of each plant. Rings never cross, so close plants have smaller ones. What will be scattered is short dashes all over its ground, at every zoom. A proposed planting (Draft my plan) is drawn as dashed drills with a dashed plate, and accepting it inks it in. The plan for a future date is drawn exactly like the record of a past one, and the scrubber's flag says which it is ("Plan, 12 Sep").
- **Selection** is a string line: `--map-selection` dashes over a casing in the plate colour, with a peg at each corner. Never a glow.
- **Influence zones** (root zones) are dashed rings or open hatches, never fills: dashes in `--map-plate-water` or `--map-key`, edged with the plate colour so that they read on soil, grass and every layer colour. Shade is not one of them. It has a layer to itself, where it is the state of the ground: on the beds it is a flat colour beside the flat colour of the sun, never a tone over the soil (§3.3).
- **Layers.** Turning on a layer replaces each bed's soil with one flat colour for its state. Nothing is faded to make room for it: crops are left out, and a tree is drawn as an outline with its trunk dot, so nothing tints the colour that carries the state. A layer that is about the ground between the crops (Gaps) keeps them as drills. A layer writes on the plates what its colours mean, so that they are never the only sign, and the key above the map shows each colour as a small bed beside its word. The key is a line, because it takes its height from the plot. Anything longer opens in a short sheet.
- **Plan furniture**: a north point, and a scale bar in alternating ink and plate, as on a printed plan. Each sits on a plate of its own, never lettered straight onto the grass. In the app they belong to the screen-space layer (03 §6), with the map's other controls (§3.1). The north point is a button that turns the map, and the bar's figure changes with the zoom.
- **Structures**: roofs seen from above with a ridge line and a flat shadow; water butts as lidded circles with a level arc; compost bays as slatted squares. All key-lined. What stands round beds (a greenhouse, a polytunnel, a cold frame, a fruit cage) has no fill. It is its wall, a band in the plate colour between two key lines, and over the plants inside its glazing bars, hoops or net as fine lines in the plate colour. Under a layer the wall alone is drawn, so that nothing lies over the colours that tell the state of the beds inside.
- **Ambience** (Release 2): seasonal trees, rain as short flat strokes, frost as pale marks on the beds, a lit shed window at night, cloud shadows as flat shapes. Any tint is flat, and all of it is off in Bright sun. Limited to one lightweight layer and paused when the tab is hidden.

### 5.3 Components

The kit in `src/ui/` carries the look, so a screen built from it has the look without its author choosing it. Each component's states are shown in the gallery route (`#/dev/gallery`), which is used for visual checks.

| Component | What it is for | Drawn as |
|---|---|---|
| **Label** | A fact about a bed, crop or packet: "Manured in November", "Onion family", "3 years since brassicas" | A pointed tag with an ink outline at `--stroke`, a white fill and `text-small` bold. Not pressable |
| **Stamp** | A state in a word, with its mark: "Water today", "Fine", "Firm", "Test first" | A 24 px square with square corners and an ink outline at `--stroke`, holding the state's mark, then the word in `text-small` bold in ink. Quiet states: a white square, its mark in ink or, for water, in blue. States that ask for action: a solid `--caution` or solid `--alert` square. The word is never inside the fill. A tick is never the mark, because a tick in a square means done. Not pressable. It is the square on a map plate (§5.2) |
| **Block** | An action | Primary: solid `--leaf`. Water actions: solid `--water`. Others: white with a `--control-line` outline. `rounded-control`, 48 px high or more, and 64 px for the row of main actions on a sheet, with the icon above the word. Pressing a block inks it. A block that cannot be pressed yet is dashed and empty: nothing is faded |
| **Choice strip** | Pick one of a few: layers, Plan views, amounts | Joined blocks that share their outlines. The chosen one is ink reversed to white. A cell can have a mark over its word, such as how full a butt is. It scrolls sideways when it does not fit |
| **Tick box** | Mark a job done, or turn a setting on | A 28 px square, `rounded-tag`, with an ink outline at `--stroke`, in a 48 px target. Ticked: solid `--leaf` with a white tick. A tick box leads its row and is empty until ticked; a stamp never leads a row and is never empty, so the two squares are not confused. There is no sliding switch: a setting that is on or off is a tick box, as on a paper form |
| **Section** | A group on a screen | An ink rule at `--stroke`, then a Besley heading. No box, no fill, no shadow |
| **Row** | One item in a list | At least 56 px high. The name on the left in bold, after an icon or a crop tile if it has one, a figure on the right, a stamp at the far right with the squares of a list in one column. A `--line` between rows. A row can end in a control of its own, outside its target, in place of the arrow: the outlined plus that puts a crop on a list, which is a tick reversed to ink once it is on. A row of a job can be pulled aside: to the right it uncovers a block that says "Done", to the left one that says "Later". The block is outlined until all of it shows. Then it is solid, green or ink, and letting go counts. Whatever a pull does has a button as well |
| **Sheet** | The bottom sheet | White and square-topped, with a hard ink rule along its top edge and a short ink bar as the handle. A short one is as high as what is in it, for a few choices about the page behind: the page shows at once what they do |
| **Tab bar** | The four tabs | White, under the same hard ink rule as a sheet. Each tab is an icon over its label in `text-label` bold. The active tab is a solid `--leaf` block |
| **Month strip** | The year at a glance, and the season scrubber | Twelve boxes between two ink rules, J to D. Frost is a band along the foot of the months, never behind the letters: hatched where it is usual, and an empty box where it may still come. The date is an ink flag on a pole, which follows a finger from week to week. It hangs to the right of its pole up to the middle of the year, and to the left after it. When it leaves today, a thick ink tick stays there |
| **Map key** | What the marks of a layer on the map mean, above the map | A 14 px bed for each colour, outlined at `--stroke`, with the letter that is on its plate and one or two words. A bed with nothing is white and dashed, as on the map. A mark that is not a colour stands there as it is on the map, a little smaller. It is one line, which is pulled sideways when it is long, and it names only what is on the map now |
| **Months** | One month out of twelve, for what needs no exact day | Two rows of six blocks. The chosen one is ink reversed to white. A month that suits has a solid `--leaf` bar along its foot, like the bars of the year chart, and the line under the field says what the bar means |
| **Amount** | How much was picked, in the ways people say it at the plot | A choice strip: a handful, a bowl or a trug, or numbers for a crop that comes in pieces. Any other way of measuring it waits behind a quiet button |
| **Balance bars** | Amounts that only mean something together, such as rain against loss | Bars on one shared scale, each with its figure and its word. What came is solid blue, what was lost is hatched ink, and what is still to come is dashed. Used in place of a row of big-number tiles |
| **Year chart** | When a crop is sown, planted and picked, on its page | One line of twelve months for each thing to do, with its name and its dates in words above it. Under cover is hatched, outdoors is solid `--leaf`, picking is solid ink, and frost is a hatched band along the foot. The months stand once, under the last line, with this month reversed to ink. Today is an ink tick through every line |
| **Water chart** | A bed's water over the past week and the coming days, in its sheet | Bars on two ink lines, one column a day. Rain (solid blue) and watering (hatched) stand on the upper line, which is the ground, on one scale with their millimetres above them. Under it, the water to spare in the soil is one joined level, which drains down to the line "Water needed". A day that asked for water hangs below that line in solid `--alert`. What is still to come is dashed, rain later today included, and today's letter is ink reversed. Each line is named at its end, and the days are listed in words beside the chart |
| **Level chart** | How full a water butt was over the past week, and will be if it is used as now | One joined level between two ink lines, "Empty" and "Full", one column a day in solid blue. What was taken out on a day is hatched on top of what was left. What is still to come is dashed, and today's letter is ink reversed |
| **Sun chart** | The sun on one place through the year, in the sheet of a bed | Twelve columns on an ink line, one a month. The hours of sun on a clear day are a block of `--sun-full` with an ink outline, and those that something in the way keeps off are hatched on top of it, so a whole column is as high as the day is long. The figures stand under the months, and a screen reader reads each one as a sentence |
| **Date dots** | When something happened in each year on record, such as the last frost. It shows how sure a date is, which a date alone does not | One ink dot a year on a ruled line of dates, stacked where they would touch. The dates that matter are ink flags on poles, each with its word and its day |
| **Water amount** | How much water one bed got, or each bed of a round | Strips to pick from in one tap: light or a good soak, then cans from 1 to 12, or minutes where the plot is watered with a hose or a drip line. "Measure it another way" opens the other one and a stepper for litres. Each tap is a whole answer and is saved at once |
| **Water source** | Where that water came from | A choice strip: the tap, then each butt by its name, with what is in the chosen one below. It is only there on a plot with a butt |
| **Crop tile** | The picture of a crop wherever one is needed | A square of soil with the crop's own glyph on it. It needs no outline |
| **Tile row** | Pick one thing by its picture, such as a crop to put in a bed | Blocks side by side, each with its picture over its name. The name has two lines, or one with a second for what tells two of them apart, such as the variety. The chosen one is ink reversed to white. The row scrolls sideways, and a tile can be pulled up out of it |
| **Notice** | Something to know: frost tonight, blight weather | Urgent: a full-width solid `--alert` block. Otherwise a section with an icon. Never a card with a coloured stripe down one side |
| **Toast** | A confirmation with Undo, and now and then a second action ("Change amount") | Ink reversed to white, with the actions in bold. Two of them take a line of their own. The newest message stands lowest. One with nothing to press goes when the next one comes. One with an Undo stays for its six seconds, but beside a newer one it shrinks to its words and "Undo". Every page ends with room for a message, so that its last button can be scrolled clear of it |
| **Dialog and field** | | White with a `--control-line` outline at `--stroke`. Fields are 48 px high with their label above in `text-small` bold |
| **Empty state** | | An icon in ink, a heading, one sentence and one block, set left like everything else |
| **Loading** | Holds the place of what is coming, where that takes longer than a moment | Dashed outlines of the rows to come, after 0.3 seconds. Nothing pulses or shimmers |

Buttons also come as quiet (text only, underlined) and destructive (outlined in `--alert`). The stepper, date picker (native), search field and timeline bar are built from the same parts. A stepper is three joined cells, and the cell that has reached the end of its range is dashed off from the number. The droplet gauge is the stamp's mark for water: a drop that empties. The butt gauge is the one for a water butt, a barrel with a lid and a level. Dashed, it is a butt that is not there yet or whose size nobody has said, in the key as on the map.

**The kit's names.** F0 named the components before this vocabulary, and package K1 (04 §3) redrew them without renaming them, so no screen had to change. `Button` and `IconButton` are blocks; `Button` takes `tall` for the row of main actions. `SegmentedControl` is the choice strip. A `Chip` is a small block that is its own switch, reversed to ink when chosen, and `ChipRow` sets several in a row that scrolls; for one choice out of a few, use `SegmentedControl`. `Tag` is a label, and its tone colours only its icon. `Stamp` is a stamp, and `StateBadge` is the water stamp, with `DropletGauge` as its mark; `inColumn` stands the squares of a list in one column. `BottomSheet` is a sheet with three heights and `ShortSheet` a short one. `Card` is a section, and `List` and `ListRow` are its rows; `lead` is for the tick box of a job, `swipe` for its two pulls, and `action` for a control at the end. `IconButton` takes `pressed` when it is a switch, and `word` where its icon says too little: one short word under it, in a block of the same size. Without a word it keeps to 48 px when the letters grow, which need the room more. `Tile` and `TileRow` are a tile row, and `CropTile` from `src/art` is the picture on each. `BedReasons` is what speaks for and against a bed, for the detail of its row, and `BedChoices` is the list of the beds for one crop, under a heading for each group. `MonthField` is months. `HarvestAmount` is an amount, and `More` is the quiet button that uncovers what few people need. `Stepper` is a stepper, and `SavedStepper` is one for a number in the user's records: it saves when the button is let go, and follows an undo. `stacked` puts the label of a stepper above it, so that two stand side by side. `StepBetween` is a small stepper for what nobody types, such as a year: its name and its two buttons are only spoken, and it stands upright where the buttons of a mode are in the rail. `useHeldPress` has a button that takes one step go on while it is held. `SaveBar` keeps the button that finishes a form in sight at the foot of a sheet. `TickBox` is a tick box, and `SwitchRow` is a setting with a tick box that is still a switch to a screen reader; its `aside` is for a stamp at the end. `SeedStamp` is the stamp for how good seed still is. `Dialog` is a dialog; its `closeLabel` can be "Skip", and one that nobody asked for has `isUnasked`, so that a tap meant for the page below does not close it. A screen is judged on what it draws for itself (§7).

Sections 3 and 4, and parts of 03 and 04, were written before this vocabulary. Read their words as follows.

| Where they say | Build |
|---|---|
| A chip that filters or picks: layer chips, condition chips, severity chips, amount chips | A choice strip, or a grid of outlined blocks when there are many |
| A chip or badge that states a fact: crop chips, condition badges, reason chips | Labels |
| A state badge, a pill or a droplet gauge | A stamp |
| A card | A section, or a notice |
| "Tinted", "faintly", "slightly lighter" | Outlined, dashed or hatched. A state is never told by a tint |
| A red corner flag on a bed | A solid `--alert` square on the bed's plate |
| A crop swatch, or glyphs that "collapse to swatches" | Drills (§5.2) |
| The kit as listed for F0 in 04: chip, card, state badge, droplet gauge | The same components, as K1 redrew them (above) |

The four seed states: Good and Use this year are outlined stamps, and Test first and Replace are solid yellow ones, each with its own word and mark. Red is kept for today and for problems, so that it stays rare.

### 5.4 Words

Plain UK English. Sentence case. Verbs on buttons ("Water all", "Plant", "Log harvest"). States as words people use: Wet, Fine, Water soon, Water today, and Dry for a bed that can wait for rain. Dates as "Thu 14 May" and ranges as "late Jul to Oct". Say "about" for estimates. Empty states do a job: "Nothing is due today. Next: sow broad beans from Tue 9 Mar."

Write whole short sentences. No middle dots joining facts, no arrows on buttons or links, no emoji, no capitals for emphasis. A number always has its unit and its noun: "4 cans", "3 mm of rain".

### 5.5 Defaults we refuse

Generated interfaces drift to the same few looks, and the first version of this design was one of them (research 13). Each line is a default this app does not use, with what to use instead. A reviewer checks screenshots against this list.

| Refused | Use instead |
|---|---|
| A cream or beige paper ground | White `--ground` |
| A fine, high-contrast serif for headings; an italic or coloured word for emphasis | Besley bold, upright, in one ink |
| A geometric sans chosen by habit | Fira Sans |
| Pill-shaped chips and badges | Labels, stamps and choice strips |
| A pale tint with coloured text as a status; a state's word inside a coloured box | A stamp: an outlined or solid square, with the word beside it in ink |
| Rounded cards with a hairline and a soft shadow; cards inside cards; grids of identical cards | Sections and rows |
| Grey secondary text | `--ink-muted` at most, with size or weight for rank |
| A row of big numbers with small labels | A sentence, or balance bars |
| Emoji as icons | Our icons, or the crop's glyph |
| Facts joined by middle dots | A sentence |
| Capital-letter labels with wide spacing; a small label above a heading | A plain heading in sentence case |
| Gradients, glows, glass, blur, translucent panels | Flat opaque fills |
| Soft drop shadows; a hard offset shadow on a control | No shadow in the interface. Cast shadows belong to the map |
| One-pixel hairlines that carry structure | Ink rules at `--stroke` |
| A coloured stripe down one side of a card | A solid block, or nothing |
| One corner radius on everything | Corners by role (§5.1) |
| Thin outline icons at stock weight | Heavier strokes with solid parts |
| An arrow on every link or button | A verb |
| Sections that fade or slide in; hover lifts; pulsing dots; bouncy easing | Motion only in answer to an action |
| A page that puts itself together while you look: placeholders, then text, then pictures | The finished page in its first picture, because everything it shows is on the phone already (03 §3) |
| A monospace face for figures | Fira Sans, whose figures are tabular |
| Text over a photo, a texture or a pattern | Text on a plate or on the ground |

The opposite failure is as common, so it is refused too: thick black borders on everything, offset shadows, rotated sticker badges and loud blocks of colour used as decoration. Here outlines are for things that can be pressed and for labels, content is ruled and not boxed, and colour appears only where it means something.

### 5.6 Designing a new screen

1. Start from the words: what must be read, and in what order, by someone standing at the plot.
2. Build it from the kit (§5.3). If a new shape seems to be needed, it is probably a label, a stamp or a block. If it really is new, it goes into the kit in its own PR, not into the screen.
3. Look at it at 390 px in the three themes, then as a greyscale screenshot. Check it against §5.5.
4. Take one thing away.

## 6. Accessibility and outdoor use

- WCAG 2.2 AA as the floor. Both inks reach 7 to 1 in the light and dark themes and 12 to 1 in Bright sun. Every other text pair reaches 4.5 to 1, and 7 to 1 in Bright sun. `tokens.test.ts` checks all of it.
- In the interface, every rule and outline that carries meaning is drawn at `--stroke`, and no icon stroke is thinner than 2 px. On the map the key line is 1.2 px, and 1.8 px in Bright sun; it edges shapes and never carries a state by itself. No text sits on a texture, a picture or a pattern. Every state reads with colour removed.
- Targets at least 48 px; 56 px rows on Today; at least 12 px between adjacent targets.
- Two taps within 400 ms in one place are one, made twice by a wet thumb. The shell keeps the second from whatever has come under the finger since the first (`src/app/taps.ts`), and tells the map of it, where two taps bring a bed close. A second tap on the same button is for that button to judge. One that writes something down is off while it does (`useSaving` from the shell).
- Every drag and multi-finger gesture has a single-tap alternative.
- Each bed on the map is focusable with a spoken label ("Bed 4, onions, water soon"), and every map view has an equivalent list ("Beds by dryness").
- Optional "Keep screen on" switch using the Wake Lock API.
- Safe-area insets respected; no reliance on hover; no pull-to-refresh on the map.

## 7. What "amazing" is judged by

A reviewer checking a UI package should ask:

1. Does it look right at 390 px wide, in the light, dark and Bright sun themes, with real data and with none?
2. Can the main action be reached with a thumb and done in two taps?
3. Is every number explained, and every state shown by more than colour?
4. Does it match the tokens and components here, with no one-off colours or font sizes?
5. Does it still feel fast with 60 beds and 400 plants?
6. Does it keep the seven rules in §5, and is it free of every default in §5.5?
7. As a greyscale screenshot, can you still tell what needs doing and which control does it?
8. Would it read in full sun: no grey text, no thin line carrying meaning, no text on a texture?

The kit carries the look, and `src/test/look.test.ts` fails on the defaults that a machine can spot: emoji, raw colours, capital-letter labels and pill shapes in a screen, and tints, shadows and fades in the kit. So questions 4 and 6 come down to what a screen draws for itself. A pill, card, tint, shadow, grey text or emoji that a screen makes for itself is a finding. If the kit lacks a shape a screen needs, the shape goes into the kit in its own PR (§5.6).
