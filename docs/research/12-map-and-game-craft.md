# 12 Map and game craft

Research date: 23 Dec 2026. Status: **draft in progress; sections marked "Pending" are still being researched. The requirements in section 11 are usable as they stand and grow as each section is finished; ids never change once written.**

What makes map apps and calm building or garden games feel exceptional, turned into testable requirements for this app's plot map: its behaviour, legibility, interaction, feedback timing and performance.

**Scope.** The app's visual identity (palette, illustration style and the look of the design concept) now belongs to the visual design thread. This file does not cover colours, drawing style or the concept's look, and three sections planned for it have moved (sections 7, 12 and 13). Where a requirement here needs a visual answer, it states the behaviour and leaves the look to that thread.

**Evidence marks.** [V] means the source was read during this research (in this session or the earlier one, at the URL given). [U] means a search summary, a secondary account or memory. No requirement rests only on [U] evidence. Quotations are verbatim and short.

**Limit.** This file studies principles and mechanisms. Nothing in it proposes copying any game's or app's look, characters, assets or name. Where a product is named it is as evidence for a mechanism.

## 1. Method and sources

Pending (research under way; see the sections already filled).

## 2. Game feel and "juice"

### 2.1 What the literature says

| Finding | Evidence |
|---|---|
| Game feel has three separable jobs: *physicality* (tuning how things respond), *amplification* (juice: extra feedback) and *support* (quietly helping the player do what they meant). A utility app needs the first and third far more than the second. | Pichlmair and Johansen's survey of over 200 sources groups game-feel design into these three domains. [V] https://arxiv.org/abs/2011.09201 (read at https://ar5iv.labs.arxiv.org/html/2011.09201) |
| Juice is feedback beyond what the mechanics need. It makes actions feel significant, and it has a cost: it hides which parts of the screen matter. | "Juice amplifies interactivity by providing excessive amounts of feedback in relation to user input"; a juice-rich screen "makes it hard to learn what aspects of interactivity have mechanical importance". [V] same survey |
| More is not better. Medium and high juice beat both none and extreme. | The survey reports Kao's study: "medium and high levels of juiciness outperformed extreme levels and the absence of juiciness" on experience, motivation, play time and performance. [V] same survey. Kao's abstract: a study with "N = 3018" comparing four otherwise identical versions (none, medium, high, extreme); none and extreme were significantly worse on all four measures. [V] https://doi.org/10.1016/j.entcom.2020.100359 (abstract read through the OpenAlex index, because the publisher page returned 403) |
| Juice raises how good a thing *seems* without making people better at it, and may make them worse. | Juul and Begy, 46 players, two mechanically identical games: quality rated 3.74 (juicy) against 3.26, ease of use 4.43 against 4.57, mean score 40,340 against 49,682; none statistically significant. Their abstract: "players rated the juicy game higher. At the same time, players performed worse". [V] https://www.jesperjuul.net/text/juiciness.pdf (FDG/DiGRA 2016) |
| Feedback should carry one chosen feeling, not be sprinkled. | Lisa Brown, quoted in the survey: "you're actually picking a feeling that your game should communicate and juicing that feeling". [V] same survey |
| Polish is layered: reactive motion, proactive motion, sound and effects that agree with each other. | Fullerton's definition quoted in the survey: "the impression of physicality created by layering of reactive motion, proactive motion, sounds, and effects". [V] same survey |
| "Support" elements forgive imprecise input: late presses still count (coyote time), early presses are remembered (input buffering), aim is nudged (assisted aiming). The map equivalents are tap slop, inflated hit areas and snapping. | Survey table I. [V] same survey |
| The classic demonstrations add many small feedback layers to a dull game. They are about action games; the lesson that transfers is that feel is built from many small tweaks, not one effect. | GDC listing for "Juice it or lose it": "neat little tricks you can apply to any game to make it more satisfying to play". [V] https://gdcvault.com/play/1016487/Juice-It-or-Lose . Nijman's talk walked through 30 small tweaks. [V] https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games |

### 2.2 The response-time floor

- 0.1 s is "about the limit for having the user feel that the system is reacting instantaneously" and the "limit for users feeling that they are directly manipulating objects in the UI". [V] https://www.nngroup.com/articles/response-times-3-important-limits/
- Apple's interface team on lag: "people are really, really sensitive to latency"; with any lag "It doesn't feel like an extension of you anymore." [V] https://developer.apple.com/videos/play/wwdc2018/803/ (WWDC 2018, "Designing Fluid Interfaces", transcript)
- The same talk gives the rules that make direct manipulation feel right, all of which apply to a map: content tracks the finger one to one ("the contents should stay attached to the gesture"); every animation can be interrupted and redirected; momentum is kept and projected; boundaries are soft; overshoot is used only when the gesture itself had momentum ("you should reward that momentum with a little bit of overshoot"), so a tap never bounces. [V] same talk
- Durations: most interface animations should sit between 100 and 500 ms; simple feedback about 100 ms; large changes 200 to 300 ms; "At 500ms, animations start to feel like a real drag"; ease-out by default; the more often an animation is seen, the shorter and subtler it should be. [V] https://www.nngroup.com/articles/animation-duration/
- Apple's guidance for apps, as distinct from games: "Aim for brevity and precision in feedback animations", "generally avoid adding motion to UI interactions that occur frequently", "Let people cancel motion", "Make motion optional". [V] https://developer.apple.com/design/human-interface-guidelines/motion

### 2.3 Where more feedback stops helping

1. When it hides state. The map's job is to show bed state; anything that moves or flashes competes with droplet badges and warnings (survey, above).
2. When it repeats. An effect that delights once tires on the hundredth watering (NN/g and Apple, above).
3. When it delays. Any feedback that makes the user wait before the next tap breaks the two-tap rule in principle 1 of `docs/01`.
4. When it makes the app look better than it works. Juul and Begy's result is a warning for reviewers: a pretty animation can raise the rating of a build whose interaction is worse.

### 2.4 Translation to a calm utility app

| Game-feel idea | What it becomes here | What it must not become |
|---|---|---|
| Tuning (physicality) | Camera inertia, rubber-band limits, snapping strength, sheet springs: numbers in section 11 | Bounce on taps; springy beds |
| Support | 12 px tap slop, hit areas larger than the art, snap within 8 px, hold-to-nudge, lift-off tolerance | Hidden magnetism that fights the finger with no way to turn it off |
| Amplification, low dose | One short confirmation per completed act: when "Watered" is logged the bed and its droplet badge change state at once and settle within about 400 ms; a new planting appears where it was put | Particles, screen shake, score counters, streak flames, sounds by default |
| A single feeling to amplify | "Tended": the plot visibly looks better for what the user just did | Excitement, urgency or reward schedules |
| Persistence | The effect of an act stays visible (darker soil until it dries, a "Watered today" tick) | Effects that vanish and leave no trace of what changed |
| Idle animation ("illusion of life") | At most one ambient layer, off by default at the plot (section 10.3) | Anything that moves while the user is reading a number |

The level of juice this app should aim for is the "medium" band of Kao's study: every user act gets an immediate, visible, proportionate response, and nothing gets more than one.

## 3. Calm builders and garden or farm games

### 3.1 What their makers say

| Lesson | Evidence |
|---|---|
| Take the score away and people look at the thing they are making. | Townscaper's developer: "When you keep score, you play to the score... You stop watching the actual world you're building"; "I wanted the visuals and the joy of creation to be the whole point." [V] https://www.pcgamer.com/townscapers-developer-on-how-its-radically-casual-design-is-inspiring-a-new-wave-of-low-stress-builders-to-adapt-the-blueprint/ (18 Jan 2024) |
| A tiny verb set, with the system doing the dressing. The player places or removes; rules add the detail (gardens appear in enclosed courtyards, stairs appear where needed, fences grow gates where a path meets them). | Same article: "how simple the interaction model is and how clear the division of labor between the user and the algorithm is". [V] |
| The first touch already makes something. No tutorial, no goals. | A mobile review of the same builder: the game "relies on its own ease of use and intuitive design to let you figure it out"; a tap makes a piece appear, tapping it again builds upward; the phone version has a portrait layout "that lets you build one-handed". [V] https://148apps.com/news/heres-what-you-need-to-know-about-townscaper-on-ios |
| Controls are the product. Features are iterated many times until they stop being noticed. | Tiny Glade's developers: features have "gone through five or six iterations"; if something "doesn't feel intuitive enough, it will derail the enjoyment of the game"; "We don't artificially inflate events." Watching the thing assemble is itself the reward: "tangibly pleasant to watch something being built up in front of your eyes". [V] https://80.lv/articles/exclusive-tiny-glade-developers-discuss-bevy-proceduralism-publishers-cozy-games/ |
| Every rule is authored. Procedural does not mean random. | Same interview: "I create every single rule that goes into the system". Dorfromantik's team: "less of a fully procedural system and more of a modular one"; they "curate every tile". [V] https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design |
| Pillars are used to say no. | Dorfromantik: "Does the game really need this? Does it actually improve the experience?" and most often the answer was no. Unpacking: "subtractive design is all about strengthening the core of a game by removing anything that isn't serving the core ideas". [V] same 80.lv interview; [V] https://www.gamedeveloper.com/design/unpacking-the-design-pillars-of-a-chill-puzzle-game |
| Touch-first farming worked when one finger stroke did a whole row of work. | Supercell's team looking back on Hay Day: the turning point was "realising their own spin was the touch controls for simple actions like weeding or sowing crops". [V] https://www.pocketgamer.biz/supercell-looking-back-10-years-of-hay-day-part-one (21 Jun 2022). That the mechanism is "pick a tool once, then drag across many plots" is from a search summary of a 2012 review whose page is gone. [U] |
| A separate edit mode with bulk tools, a holding area, and forgiving saves. | Supercell's release notes for its layout editor mention a "Remove All" tool, a "move all" tool, a stash, and: "wrongly placed buildings are automatically moved to stash when saving", replacing a save that "would just fail without an explanation". [V] https://supercell.com/en/games/clashofclans/blog/game-updates/quality-of-life-improvements-june21 |
| Validity is shown before commitment, and the tool is chosen for you. | Stardew Valley's phone controls: a blocked destination "will be highlighted in red"; tapping an object "will auto-select the correct tool for the job". The same page records the cost of ambiguity near screen edges: "It is very easy to accidentally change the selected tool". [V, community wiki] https://stardewvalleywiki.com/Mobile_Controls |
| Undo is expected even in the most minimal builder. | Islanders added undo of the last placement in a later update. [U, search summary] https://en.wikipedia.org/wiki/Islanders_(video_game) |
| Colour plus shape on a neutral ground is what colour-blind players report working. Detailed backgrounds make colour coding harder. | Mini Metro "was designed to include a combination of colors and shapes alongside a neutrally colored background"; in Mini Motorways "terrain that requires a more detailed background" made this "more of a challenge". [V] https://www.gamedeveloper.com/audio/-i-mini-motorways-i-and-the-delicate-art-of-marrying-complexity-and-minimalism (18 Aug 2021) |

### 3.2 How calm games avoid pressure

The clearest statement is the Project Horseshoe report on cosy games. [V] https://lostgarden.com/2018/01/24/cozy-games/ (24 Jan 2018)

- Cosiness is "how strongly a game evokes the fantasy of safety, abundance, and softness". Safety means "nothing is high-risk, and there is no impending loss or threat", and "activities should be voluntary and opt-in".
- What destroys it: "notifications, sudden noises or nagging remove a player's autonomy over their focus". Pop-ups use "intense stimuli (noise, vibration, movement, colors) to generate a need that must be dealt with".
- "Compulsory mechanics often detract from a game's coziness." An activity must be "in and of itself, satisfying".
- What builds it: seasons and ritual ("The visual passing of seasons is heavily connoted with coziness"), natural materials, "Smooth Transitions: Gentle gradients between states", and giving "players control over pacing".

This matters because a garden app has real deadlines (frost, drought) that a game does not. The transfer is: urgency lives in words on the Today tab and in a small badge on the map, never in the map's motion, colour temperature or sound. The map should look calm on the day a bed needs water.

### 3.3 Mechanisms worth adopting

| Mechanism | How the games use it | Translation for the plot map |
|---|---|---|
| Ghost preview | The object is shown where it would land, before commitment | In Edit mode a new or moving object is drawn as a ghost at its snapped position; the original stays faintly in place until drop |
| Validity before commitment | Red or blocked state shown while aiming | A bed overlapping another bed or leaving the plot shows a hatched outline and the words "Overlaps Bed 4", not only a red tint; dropping is still allowed, with the warning kept (the user knows their plot) |
| Pick up and put down | Tap to lift, tap to place, as an alternative to drag | Satisfies WCAG 2.5.7 as well: select, tap "Move", tap the destination |
| Sweep to batch | One stroke applies the chosen tool to everything it crosses | "Water" or "Weeded" mode on the map: drag a finger across beds to mark each one, with one undo for the stroke |
| Edit mode | Layout changes only in a clearly different mode | Already decided in `docs/02` §3.2; add a stash ("Set aside") so that an object can leave the map without being deleted |
| Forgiving save | Invalid placements never block saving | Never block "Done"; list warnings instead |
| System does the dressing | Rules add detail the user did not draw | Edging, shadows, plant rows, path texture and labels all follow from the data; the user never draws decoration |
| No score | Nothing counts up | No points, streaks or completion percentages on the map |
| Undo | One step back, always | Already decided; add that a sweep is one step |

### 3.4 Pacing reward without a reward schedule

The builders above pay out continuously and immediately: each placement makes the picture richer. The garden pays out slowly, so the app should make slow change visible:

1. The scrubber lets the user see the plot fill, which is the same pleasure as watching a build assemble (Tiny Glade's point above).
2. Growth stage changes on the map when an observation is logged, so that logging is repaid on the map at once.
3. Seasonal dress changes on its own (blossom, leaf, bare), which is the "ritual" the cosy-games report describes.
4. None of these is withheld to bring the user back, and none is counted.

## 4. Cartography and legibility

Pending (research under way; see the sections already filled).

## 5. Touch editing of spatial layouts on a phone

Sizes in this section: on a 6.1 inch phone that is 390 px wide, one CSS pixel is about 0.17 mm, so 48 px is about 8 mm, 56 px about 9 mm and 24 px about 4 mm (our arithmetic from a 460 ppi screen).

### 5.1 What the research says about fingers and precision

| Finding | Evidence |
|---|---|
| Touch errors have two causes: the finger hides the target, and nobody can tell which point under the finger counts. | Vogel and Baudisch name "occlusion of the target by the user's finger and ambiguity about which part of the finger defines the selection point". Bare touch reached error rates "as high as 81%" on the smallest targets (2.6 mm). [V] https://www.patrickbaudisch.com/publications/2007-Vogel-CHI07-Shift.pdf |
| An always-on offset pointer fixes small targets and slows everything else. Help should appear only when the target is small. | Same paper: for targets of 24 px and more (about 10 mm on their device) the offset cursor was 1.57 times slower than plain touch. Their callout was a 26 mm circle placed 22 mm above the touch point, shown only when a small target was under the finger. [V] same |
| Continuous feedback until the finger lifts gives fewer errors than acting on first contact. | Potter, Weldon and Shneiderman: a strategy "providing continuous feedback until a selection was confirmed had fewer errors". [V, abstract] https://doi.org/10.1145/57167.57171 |
| Lifting the finger moves the pointer. | Shift's authors saw "a brief rolling motion" on lift that moved the pointer off the target, and advise "discarding motion immediately before take-off". [V] Shift paper above |
| A thumb needs a target of about 9 mm. People aim with visual features on top of the finger, and the systematic error is about 4 mm. | 9.2 mm for single taps, 9.6 mm for runs of taps. [V, abstract] https://doi.org/10.1145/1152215.1152260 . Error offsets of 4 mm with ordinary sensing. [V, abstract] https://doi.org/10.1145/1978942.1979308 |
| A finger has a floor of absolute precision that going slower does not remove. | Bi, Li and Zhai model touch endpoints as two distributions, one of which "captures the absolute precision of finger touch independent of the speed-accuracy tradeoff". [V, abstract] https://doi.org/10.1145/2470654.2466180 |
| Pixel-level placement by touch is done with discrete taps or with a change of gain, not by dragging harder. | Albinsson and Zhai's Cross-Keys uses "discrete taps on virtual keys" and their Precision-Handle amplifies precision by leverage. [V, abstract] https://doi.org/10.1145/642611.642631 . Benko and colleagues adjust "the control-display ratio with a secondary finger". [V, abstract] https://doi.org/10.1145/1124772.1124963 |
| For one thumb, direct touch is the fastest technique and the least accurate. | Roudaut and colleagues: direct touch, "although faster, is too error prone". [V, abstract] https://doi.org/10.1145/1385569.1385594 |
| Snapping helps a great deal, and classic snapping has one flaw: nothing can be placed close to a snap position without switching it off. | Snap-dragging places guides by heuristics and "compares favorably in power and ease of use with grid or constraint techniques". [V, abstract] https://doi.org/10.1145/15886.15912 . With snapping on, to place an object near an aligned position users "first need to deactivate snapping"; with it, alignment was up to 138% (one axis) and 231% (two axes) faster than without. [V, abstract] https://doi.org/10.1145/1054972.1055014 |
| The same holds on touch screens, and for rotation. | "Oh Snap": "a 40% performance improvement over no snapping" for moves on one or two axes and for rotation; classic snapping makes objects "jump", "preventing placement very close to those locations". [V, abstract] https://www.cs.ubc.ca/labs/imager/tr/2011/OhSnap |
| A two-finger gesture that moves, turns and scales at once spoils careful layout. Separate handles make fewer errors but are slower. | Nacenta and colleagues: a user scaling an object "might find that the object was also slightly translated and rotated"; their handle and filtering techniques "significantly reduce errors in layout, while the Handles technique was slowest". [V, abstract] Graphics Interface 2009, read through the OpenAlex index (no DOI listed) |
| What the hand hides can be shown somewhere else. | Vogel and Balakrishnan's viewer "displays them in a non-occluded area using a bubble-like callout". [V, abstract] https://doi.org/10.1145/1753326.1753365 |

### 5.2 What phone apps for slides, floor plans and whiteboards do

| Mechanism | Evidence |
|---|---|
| A reading view in which nothing can be moved, and an editing view entered on purpose. | Keynote on iPhone: "To avoid accidentally moving objects or bringing up the keyboard as you view, scroll and interact with text and objects, you can use reading view." [V] https://support.apple.com/en-gb/guide/keynote-iphone/tan7ca38348e/ios |
| Exact size and position are typed. | Keynote: "Resize to specific dimensions: Tap , tap Arrange, tap W or H, then enter values for Width and Height." [V] https://support.apple.com/en-gb/guide/keynote-iphone/tanc0606ae81/ios . X and Y are typed under Arrange. [V] https://support.apple.com/guide/keynote-iphone/tanb46504b79/ios . A floor-plan app lets the user tap the measurement on a wall and set it in a "Change Measurement" window. [V] https://help.magicplan.app/change-dimensions-of-your-floor-plan |
| A typed measurement is protected from later drags. | The same floor-plan app: "Dimensions will become locked after being manually edited" and "will not change when assembling rooms or adjusting other elements' dimensions". [V] same |
| Nudging by one unit, and by ten. | Keynote moves an object "one point at a time" when a second finger swipes, and by 10, 20, 30 or 40 points with two to five fingers. [V] https://support.apple.com/guide/keynote-iphone/tanb46504b79/ios |
| Alignment guides for edges, centres and equal spacing, which can be turned off. | Keynote: guides "appear as you drag an object on a slide in alignment with, or equidistant to, another object". [V] https://support.apple.com/en-gb/guide/keynote-iphone/use-alignment-guides-tan738df74cb/ios |
| The snap distance is fixed on screen, not in the drawing. | tldraw: "The snap threshold is editor.options.snapThreshold screen pixels (default 8), scaled by the current zoom level." Objects outside the viewport are not snap targets, and gaps between objects are snap targets too. Snapping is a preference that can be off. [V] https://tldraw.dev/sdk-features/snapping |
| Rotation by gesture is followed by a one-finger drag, shows its angle, and can be typed. | Keynote: "After you start the rotation, you can continue by dragging with a single finger. A guide appears that shows the angle of rotation"; or "enter a degree value". [V] Keynote resize and rotate page above. The floor-plan app uses a "curved arrow" handle. [V] https://help.magicplan.app/edit-furniture-objects |
| Locked objects show no handles. | Keynote: "If you can't see blue dots around the object, the object is locked". [V] same Keynote page |
| One size applied to many objects; duplicate in one tap. | "Apply measures to..." and "Duplicate" in the floor-plan app. [V] https://help.magicplan.app/edit-furniture-objects |
| Undo is one tap and can be repeated. | Keynote: "Tap multiple times to undo all your recent actions." [V] https://support.apple.com/en-gb/guide/keynote-iphone/tan2fd9e39d8/ios |

Published touch constants, for comparison (all [V]):

| Constant | Android | tldraw | Leaflet | d3-zoom | MapLibre |
|---|---|---|---|---|---|
| Movement before a press becomes a drag | 8 dp | 6 px for touch, 4 px for a mouse, 25 px on interface controls | 15 px | 10 px | 3 px |
| Long press | 400 ms | 500 ms | | | |
| Double tap window | 300 ms, and at least 40 ms | 450 ms | | | |
| Handle radius for touch | | 20 px (12 px for a mouse) | | | |
| Extra margin for hit tests | | 4 to 4.5 px | option on each renderer | | |
| Edge scrolling while dragging | | starts after 200 ms within 8 px of the edge, plus 12 px for a finger | | | |

Sources: https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/master/core/java/android/view/ViewConfiguration.java , https://tldraw.dev/sdk-features/options , https://leafletjs.com/reference.html , https://d3js.org/d3-zoom , https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/MapOptions/ . Apple's drag threshold is "usually 10 points" and its long press 0.5 s (see `11-what-makes-apps-exceptional.md` section 3.4).

### 5.3 What users complain about

| Complaint | In the user's words | Source |
|---|---|---|
| Panning or zooming moves things | "when zooming or scrolling through the plot you end up accidentally moving the plants around" | Review of a garden planner, quoted in `06-app-review-mining.md` candidate A37 [V there] |
| The wrong object is grabbed | "I want to resize a shed but it constantly resizes the garden bed" | Same, A37 [V there] |
| No way back | "Just needs an "undo"." | Same, A37 [V there] |
| Dragging is too coarse and snapping cannot be turned off | "it moves 5-10 pixels on each drag. I cant do precise edits"; "There appears to be no way to disable the snapping" | Users of a tablet image editor, 2023 and 2024. [V] https://community.adobe.com/t5/photoshop-ecosystem-discussions/move-tool-on-ipad-is-not-smooth-and-precise/td-p/13487045 |
| The nudge control was taken away | "Nudge is an EDITING tool that allows for fine tuning placement of items." | Users of a tablet design app, 2025. [V] https://community.adobe.com/questions-329/ipad-adobe-express-missing-nudge-tool-1223245 |
| The planner is not practical on a phone at all | The maker of the leading garden planner tells phone users to print the plan | `04-ux-and-visual-design.md` section 1 [V there] |

### 5.4 Feedback during a drag, and ways to avoid dragging

| Rule | Evidence |
|---|---|
| Dragging is quick for rough placement and poor for exact placement, so pair it with an exact method. | Drag and drop "can be inefficient, imprecise, and even physically challenging"; its downsides "can be addressed by an accompanying more-precise interaction". [V] https://www.nngroup.com/articles/drag-drop/ |
| Two kinds of feedback are needed: that the object is held, and what will happen on release. | "(1) feedback that the object was "grabbed", and (2) feedback previewing what will happen before the user "drops" the object". [V] same |
| Leave a finger-sized clear area to grab, and keep feedback out from under the finger. | "at least 1cm x 1cm of unused space for dragging and that fingers don't cover any important feedback". [V] same |
| Magnetism must be visible. | "you need to clearly indicate to the user when the drop zone is active". [V] same |
| Show the dragged thing as a see-through copy, and show whether the place will take it. | "Translucency helps distinguish the representation from the original content and lets people see destinations as they pass over them"; "Show people whether a destination can accept dragged content." [V] https://developer.apple.com/design/human-interface-guidelines/drag-and-drop |
| Every drag needs a way that is not a drag. | WCAG 2.5.7: "For any action that involves dragging, provide a simple pointer alternative." Its examples include a map with "up/down/left/right buttons to move the view", a rectangle set by tapping one corner and then the opposite corner, and a typed value beside a slider. [V] https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html (read in W3C's source repository) |
| Act when the finger lifts, and let a drag be abandoned or undone. | WCAG 2.5.2: "The most accessible way to incorporate pointer cancellation is to make activation occur on the up-event"; for drag and drop "the need for an Abort or Undo function increases". [V] https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html (same route) |
| Undo must show what it did, and go back many steps. | "Show the results of an undo or redo"; "Let people undo multiple times." [V] https://developer.apple.com/design/human-interface-guidelines/undo-and-redo . "Prefer letting people undo a drag-and-drop operation." [V] drag-and-drop page above |

### 5.5 What follows for the editor

1. Keep the two modes. The complaints in 5.3 and Keynote's reading view both say that viewing must never move anything (QM-01, QM-02).
2. Treat the drag as the rough tool and give two exact tools beside it: nudge buttons and typed numbers (QM-11, QM-12). This is what the research on precision (discrete taps), the slide app and the angry forum threads all point to.
3. Never hide the changing number under the finger (QM-06), and discard the wobble of the lifting finger (QM-07).
4. Snap in screen pixels, show every snap, and make sure snapping can be switched off and never stops a wanted position (QM-08 to QM-10).
5. Keep rotation off the pinch. A handle, buttons and a typed angle are slower than a twist, and they do not disturb size and position (QM-13, QM-14).
6. A standard bed at whole-plot zoom is only about 47 by 118 px, which cannot carry eight 48 px handles. The editor has to drop handles, move them outside the outline, or zoom to the selection (QM-05).
7. Show the result before the finger lifts, including conflicts, in words and pattern as well as colour (QM-15, QM-16), and let every edit be made by taps alone (QM-17) and undone in one tap with the result shown (QM-18, QM-19).

## 6. Camera feel

### 6.1 Rules from the people who build touch interfaces and map libraries

| Rule | Evidence |
|---|---|
| Content stays attached to the finger. | "One-to-one tracking is extremely important. When swiping or dragging, the contents should stay attached to the gesture." [V] https://developer.apple.com/videos/play/wwdc2018/803/ |
| A pinch zooms about the fingers, not about the middle of the screen. | Zooming about the centre is the exception that libraries offer as an option: Leaflet's `pinchZoom: 'center'` zooms "regardless of where the touch events (fingers) were"; MapLibre: 'If "center" is passed, map will zoom around the center of map'. [V] https://leafletjs.com/reference.html , https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AroundCenterOptions/ . A whiteboard app dropped its native iOS gestures because zoom did not centre on the pinch (`04-ux-and-visual-design.md` section 1). |
| Every movement can be interrupted. | "we built a fully redirectable interface". [V] WWDC talk above. d3-zoom interrupts any running transition when a new wheel, mouse or touch gesture starts. [V] https://raw.githubusercontent.com/d3/d3-zoom/main/src/zoom.js . "Let people cancel motion." [V] https://developer.apple.com/design/human-interface-guidelines/motion |
| Momentum carries on after release, from the speed at the moment of release. | "as soon as I let go of the content, it seamlessly coasts to a stop". [V] WWDC talk. Leaflet: inertia "Feels especially nice on touch devices", on by default, with a top speed of 1,400 px a second. [V] Leaflet reference |
| The release speed is measured over a short window ending at the lift, so a finger that stops before lifting gives no glide. | MapLibre measures over 60 ms and drops samples older than 160 ms, "so that a gesture held still before being released has a lower velocity, down to no inertia at all". Its glide for a pan is short: the release speed is scaled by 0.3 and capped at 1,400 px a second. [V] https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/src/ui/handler_inertia.ts |
| Below a minimum speed there is no fling. | Android: minimum fling velocity 50 dp a second, maximum 8,000. [V] https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/master/core/java/android/view/ViewConfiguration.java |
| Limits are soft while the finger is down and firm at rest. | Rubber-banding is "softly indicating boundaries of the interface"; on release "the content uses elasticity to pull back". [V] WWDC talk. Leaflet zooms "beyond min/max zoom and then bounce back when pinch-zooming", and its `maxBoundsViscosity` slows dragging outside the bounds. [V] Leaflet reference. d3-zoom has `scaleExtent` and `translateExtent`. [V] https://d3js.org/d3-zoom |
| Overshoot is for gestures that had momentum. A tap never bounces. | "we recommend starting with 100% damping, or no overshoot"; "if a gesture has momentum, and there isn't any overshoot, it can often feel broken". [V] WWDC talk |
| Part of the map must always stay on screen. | "Limit scrolling outside of your venue... keep at least part of your indoor map visible onscreen at all times". [V] https://developer.apple.com/design/human-interface-guidelines/maps |
| Double tap zooms in one step; a second finger is not needed to zoom. | Google's Android SDK: "Double tap to increase the zoom level by 1 (zoom in)" and "One finger zooming by double tapping but not releasing on the second tap, and then sliding the finger up to zoom out, or down to zoom in." [V] https://developers.google.com/maps/documentation/android-sdk/controls . Google Maps Help: "You can zoom in and out of the map with one hand." [V] https://support.google.com/maps/answer/6396990 . MapLibre's version turns 128 px of travel into one zoom level, and accepts a second tap within 500 ms and 30 px. [V] https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/src/ui/handler/tap_drag_zoom.ts , https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/src/ui/handler/tap_recognizer.ts |
| Fitting a target leaves room for panels. | Leaflet's padding options are "Useful if you have some control overlays on the map like a sidebar and you don't want them to obscure objects you're zooming to." [V] Leaflet reference. MapLibre's `flyTo` takes `padding`; Google's SDK moves controls "by adding padding" to the map. [V] https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/FlyToOptions/ , Google controls page above |
| A camera move that changes place and zoom should do both at once, on one smooth path. | Van Wijk and Nuij derive such a path. In their test with 26 users the preferred curvature averaged 1.42, and users found the paths "smooth, pleasant, and natural". [V] https://www.win.tue.nl/~vanwijk/zoompan.pdf . d3 and MapLibre both implement it; d3 exposes "the recommended transition duration", and MapLibre's default curve is 1.42 with a `maxDuration`. [V] https://d3js.org/d3-interpolate/zoom , MapLibre `FlyToOptions` |
| Short moves are short. | d3-zoom's double-tap zoom takes 250 ms. [V] d3-zoom source above. "At 500ms, animations start to feel like a real drag". [V] https://www.nngroup.com/articles/animation-duration/ |
| Reduced motion turns camera animation off. | Leaflet will not animate a zoom of more than one level "if the user prefers reduced motion"; in MapLibre only an animation marked essential "will not be affected by prefers-reduced-motion". [V] Leaflet reference; https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AnimationOptions/ |
| The map, not the browser, must own the pinch. | Safari 26.5 fixed a bug where "pinch-to-zoom could cause web content to jump or disappear", and one where `preventDefault()` on `pointerdown` did not stop the page scrolling. [V in `16-tools-and-platform-facts-recovered.md` section 4.8] |

The often-quoted formula for iOS rubber-banding (distance shown = (1 − 1 / (x × 0.55 / d + 1)) × d, for a pull of x on a view of size d) comes from a 2013 reverse-engineering note, not from Apple. [U, search summary] It is used below only to set a wide tolerance band, not as a requirement.

### 6.2 What this plot needs, and what it does not

- The whole plot fits on one screen at about 0.4 px per cm (our arithmetic: 15.2 m by 8.5 m turned to fill a 390 px wide map). The whole range of useful zoom is about tenfold, to about 4 px per cm, where the smallest crops reach the 12 px at which `docs/02` draws single plants. So long flights never happen, and no camera move needs more than half a second.
- Momentum matters less than on a street map, because there is nowhere far to go. A short glide is enough, and it is a Should.
- Interruption, pinch about the fingers, and the page never zooming matter more than on a street map, because the map sits inside an app with sheets and tabs, and a stuck or jumping map at the plot is a broken tool.
- Rotation by twisting is left out: the plot is small, north should stay where the user left it (section 4), and a twist that also zooms is the kind of mixed gesture that section 5.1 found to cause errors.

### 6.3 Selection and the bottom sheet

`docs/02` section 3.1 already says the map pans so that the selection stays visible above the sheet, and `src/map/types.ts` has `insets` and `reveal`. The evidence adds three details: move only when needed (a selection that is already clear must not move the map), keep a margin, and never change zoom unless the user asked for it (QM-33). A sheet at its peek height leaves the map live, so the map must still take gestures while the sheet is open (`11-what-makes-apps-exceptional.md` section 3.3).

## 7. Illustration craft for a top-down garden

Moved to the visual design thread; not covered in this file.

## 8. Data on the map

Pending (research under way; see the sections already filled).

## 9. Performance of SVG maps on phones

Pending (research under way; see the sections already filled).

## 10. Feedback, sound and haptics

Pending (research under way; see the sections already filled).

## 11. Map quality requirements

**How to read the tables.** Each row can pass or fail. Ids run from QM-01 and are stable: a row that is dropped keeps its number and is marked withdrawn.

"How to verify" is one of four kinds:

| Mark | Meaning |
|---|---|
| (a) | An automated test the repository can run now: Vitest, or Playwright on the iPhone (WebKit) and Pixel (Chromium) projects. Frame-time traces and CPU throttling work only in Chromium, so those run on the Pixel project. |
| (b) | An automated check that needs a new dev dependency, which is named. |
| (c) | A reviewer's manual check at 390 px wide in the preview build, written as steps. |
| (d) | The owner on a real phone. Kept to a few rows. |

Priority follows `docs/05-requirements.md`: Must is Release 1, Should is Release 2, Could is later or when a thread is in the area anyway. Packages are those of `docs/04-build-plan.md`. "px" means CSS pixels throughout. "Throttled" means the Pixel project with `Emulation.setCPUThrottlingRate` at 4, as in the existing M1 gate.

Evidence gives the section of this file that holds the finding and its source. Every row rests on at least one [V] source.

**Gesture tests.** In the installed Playwright the touchscreen API offers only `tap`, so drags in these tests are made by dispatching `PointerEvent`s of type `touch` to the map surface (this works in both projects), and real two-finger input by `Input.dispatchTouchEvent` through the Chrome DevTools Protocol (Pixel only). The camera's gesture reducer and the editor's pointer logic are pure, so most gesture rules are checked in Vitest with made-up pointer sequences, as `docs/03-architecture.md` section 6 already plans.

### 11.1 Touch editing (from section 5)

| Id | Requirement | How to verify | Evidence | Priority | Package |
|---|---|---|---|---|---|
| QM-01 | In View mode no touch changes the layout. After a scripted run of 30 drags, 5 long presses followed by drags and 5 two-finger gestures, all starting on beds, trees and structures, the exported layout is identical to the one before. | (a) Playwright, both projects: dispatch the touches, export before and after, compare. | §5.2, §5.3. Keynote reading view https://support.apple.com/en-gb/guide/keynote-iphone/tan7ca38348e/ios ; review quotes in `06-app-review-mining.md` A37 | Must | M1, P2 |
| QM-02 | In Edit mode a drag that starts on an object that is not selected pans the map and changes no record. Only a drag that starts on the selected object or one of its handles edits it. A locked object shows no handles and no drag moves it. | (a) Playwright, both projects: drag from unselected Bed 2 (camera moves, layout equal); tap Bed 2 then drag (only Bed 2 changes); lock it and repeat (no handle elements, layout equal). | §5.2, §5.3. `06-app-review-mining.md` A37; https://support.apple.com/en-gb/guide/keynote-iphone/tanc0606ae81/ios | Must | P2 |
| QM-03 | A touch that travels less than 10 px between down and up is a tap. It selects when the finger lifts, never when it lands. A drag starts only after 10 px of travel (4 px for a mouse). A press held 500 ms inside that distance is a long press. | (a) Vitest on the gesture reducer: travel of 9 px and 11 px; a down with no up selects nothing; holds of 499 ms and 500 ms. | §5.2 constants table; §5.4. https://tldraw.dev/sdk-features/options ; https://d3js.org/d3-zoom ; WCAG 2.5.2 https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html | Must | M1 |
| QM-04 | Every resize and rotate handle has a hit area of at least 48 by 48 px on screen at the minimum zoom, the whole-plot zoom and the maximum zoom. The drawn handle may be smaller. | (a) Playwright, both projects: at the three zooms select a bed and read the bounding boxes of the handle hit elements. | §5.1, §5.2. Thumb targets of 9.2 mm https://doi.org/10.1145/1152215.1152260 ; touch handle radius 20 px https://tldraw.dev/sdk-features/options | Must | P2 |
| QM-05 | With any object selected in Edit mode, at any zoom, no two handle hit areas overlap, and the object's own drag area keeps at least one 48 by 48 px square that no handle covers. The editor may hide edge handles, place handles outside the outline or zoom to the selection to achieve this. | (a) Playwright, both projects: at whole-plot zoom select Bed 1 (about 47 by 118 px) and then the smallest object in the starter plot; assert that the handle rectangles are pairwise apart and that a free square exists. | §5.4, §5.5. "at least 1cm x 1cm of unused space for dragging" https://www.nngroup.com/articles/drag-drop/ ; wrong object resized, `06-app-review-mining.md` A37 | Must | P2 |
| QM-06 | While a finger moves, resizes or turns an object, a readout shows the value being changed (position, size as "1.2 m × 3.0 m", or angle), updated in the same frame as the object. No part of the readout is within 56 px of the touch point or in the 96 px wide strip below it, and all of it is inside the visible map. | (a) Playwright, both projects: hold a synthetic touch drag at three points, one of them 30 px below the top edge of the map; read the readout's box and text. | §5.1. Callout placed 22 mm above the finger; occlusion as a cause of error https://www.patrickbaudisch.com/publications/2007-Vogel-CHI07-Shift.pdf ; https://www.nngroup.com/articles/drag-drop/ | Must | P2 |
| QM-07 | The wobble of a lifting finger is discarded: when the finger moved less than 4 px in the last 50 ms before lifting, the value saved is the one shown 50 ms before the lift. Faster movement at release is kept. (The mechanism is from the source; the two numbers are ours.) | (a) Vitest on the editor's pointer logic: a sequence ending with 3 px of drift in its last 40 ms saves the earlier value; one ending with 20 px in 40 ms saves the last value. | §5.1. "discarding motion immediately before take-off" https://www.patrickbaudisch.com/publications/2007-Vogel-CHI07-Shift.pdf | Should | P2 |
| QM-08 | The snap distance is 8 px on screen at every zoom (the tolerance in centimetres is 8 divided by the zoom). An object released within 8 px of an alignment snaps to it; one released 12 px away does not. | (a) Vitest at 0.25, 0.4, 1 and 2 px per cm; one Playwright spot check. | §5.2. https://tldraw.dev/sdk-features/snapping | Must | P2 |
| QM-09 | Every snap to another object is drawn. While an object is held at a snapped position, one guide line per snapped axis runs through the matching edges or centres of both objects, and an equal-gap snap marks both gaps. Guides are gone within 100 ms of the snap ending or the release. | (a) Playwright, both projects: drag Bed 2 until an edge lines up with Bed 1, count guide elements (one or more), release, count again (none). | §5.2, §5.4. https://support.apple.com/en-gb/guide/keynote-iphone/use-alignment-guides-tan738df74cb/ios ; "clearly indicate to the user when the drop zone is active" https://www.nngroup.com/articles/drag-drop/ | Must | P2 |
| QM-10 | Snapping never blocks a position. A visible "Snap" switch in Edit mode turns off all snapping for drags. Whatever the switch says, nudge buttons and typed numbers place an object at any whole centimetre and are not snapped afterwards. | (a) Playwright, both projects: switch off, drag, assert a position that is not on the grid; switch on, type x = 137 cm, assert 137 is stored; nudge once, assert 138. | §5.1, §5.3. Snap-and-go https://doi.org/10.1145/1054972.1055014 ; https://www.cs.ubc.ca/labs/imager/tr/2011/OhSnap ; forum thread https://community.adobe.com/t5/photoshop-ecosystem-discussions/move-tool-on-ipad-is-not-smooth-and-precise/td-p/13487045 | Must | P2 |
| QM-11 | With an object selected, four nudge buttons of at least 48 px each move it 1 cm per tap. Holding a button repeats, and a "×10" switch makes each step 10 cm. | (a) Playwright, both projects: tap right once (x + 1 cm); hold for 2 s (x grows by more than 5 cm); with ×10 on, tap once (x + 10 cm). | §5.1, §5.2, §5.3. Nudging by one point and by tens https://support.apple.com/guide/keynote-iphone/tanb46504b79/ios ; discrete taps for precision https://doi.org/10.1145/642611.642631 ; https://community.adobe.com/questions-329/ipad-adobe-express-missing-nudge-tool-1223245 | Must | P2 |
| QM-12 | The selected object's position (x and y), width, length and rotation can each be typed in the sheet, to the centimetre and the degree, with the numeric keyboard (`inputmode="decimal"`). The map shows the new value within 100 ms of the field being committed, and a typed size is unchanged by a later move. | (a) Playwright, both projects: type a width of 3.05 m; assert 305 cm stored and drawn; drag the bed; assert the width is still 305. | §5.2, §5.4. https://support.apple.com/en-gb/guide/keynote-iphone/tanc0606ae81/ios ; https://help.magicplan.app/change-dimensions-of-your-floor-plan ; WCAG 2.5.7 https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html | Must | P2 |
| QM-13 | An object can be turned in three ways: a handle outside its outline, "turn 90°" buttons, and a typed angle. The handle snaps to steps of 15° and holds at 0°, 90°, 180° and 270° from 6° either side. The angle is shown while turning. | (a) Vitest on `snapAngle`: 84° to 96° give 90°, 100° gives 105°. Playwright, both projects: turn by button and by typing, and check the readout during a handle drag. | §5.1, §5.2. https://support.apple.com/en-gb/guide/keynote-iphone/tanc0606ae81/ios ; rotation snapping https://www.cs.ubc.ca/labs/imager/tr/2011/OhSnap | Must | P2 |
| QM-14 | Two fingers never change an object. In Edit mode a pinch or twist zooms the map only, even with both fingers on the selected object. A second finger landing during an object drag cancels the drag: the object returns to where it started and no undo step is recorded. | (a) Vitest: the tool receives `cancel`, the draft is cleared and no transaction is written. Playwright on Pixel with two touch points sent through the DevTools Protocol. | §5.1. Nacenta and colleagues, Graphics Interface 2009 (abstract through OpenAlex); WCAG 2.5.2 abort https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html | Must | M1, P2 |
| QM-15 | What is shown is what is saved. During a move, resize or turn the object is drawn in every frame at the snapped position, size or angle that a release at that instant would save, and its starting outline stays visible until release. After release the stored record equals the last frame drawn. | (a) Playwright, both projects: read the draft shape in mid-drag, release without moving, compare with the stored record. | §3.3, §5.4. https://www.nngroup.com/articles/drag-drop/ ; https://developer.apple.com/design/human-interface-guidelines/drag-and-drop | Must | P2 |
| QM-16 | A conflict is shown before release. When the dragged outline overlaps another bed or structure, or crosses the plot boundary, the map marks it with a pattern or outline change and names it in words ("Overlaps Bed 4"), not by colour alone. Release is still allowed, the warning stays on the object, and "Done" is never blocked. | (a) Playwright, both projects: drag Bed 2 over Bed 1; assert the words and a marker that is not a colour; release; tap Done; assert that Edit mode ends and the overlap is saved. | §3.1, §3.3, §5.4. "Show people whether a destination can accept dragged content" https://developer.apple.com/design/human-interface-guidelines/drag-and-drop ; forgiving save https://supercell.com/en/games/clashofclans/blog/game-updates/quality-of-life-improvements-june21 | Must | P2 |
| QM-17 | Every layout edit can be made without dragging. The editor's acceptance script (move, resize, turn, resize a tree canopy, add, delete) passes using taps and typing only, and an object can also be moved by select, "Move here", tap the destination. | (a) Playwright, both projects, with a helper that fails the test if any pointer travels more than 10 px between down and up. | §5.4. WCAG 2.5.7 https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html ; "Offer alternative ways to accomplish drag-and-drop actions" https://developer.apple.com/design/human-interface-guidelines/drag-and-drop | Must | P2 |
| QM-18 | One act is one undo step: a drag from touch to release, a committed field, a held run of nudges. Undo and redo buttons of at least 48 px are on screen for the whole of Edit mode, and one tap undoes. | (a) Playwright, both projects: drag a bed through 50 pointer moves, tap Undo once, assert the starting record; hold a nudge for 2 s, tap Undo once, assert the same. | §5.2, §5.3, §5.4. https://developer.apple.com/design/human-interface-guidelines/undo-and-redo ; `06-app-review-mining.md` A37 | Must | P2 |
| QM-19 | Undo and redo show what they changed: if the object is outside the visible map it is brought into view, and a message names the change ("Undid: moved Bed 9"). | (a) Playwright, both projects: move Bed 9, pan away, tap Undo; assert Bed 9 is inside the visible map clear of the insets and the message names it. | §5.4. "Show the results of an undo or redo" https://developer.apple.com/design/human-interface-guidelines/undo-and-redo | Should | P2 |
| QM-20 | The drag grid follows the zoom so that one step is never under 8 px on screen: 5, 10, 20 or 50 cm, the smallest that qualifies (50 cm when none does). Nudge and typed entry stay at 1 cm. (The 8 px floor is ours, set from the constants below.) | (a) Vitest: 0.2 px per cm gives 50 cm, 0.4 gives 20 cm, 0.8 gives 10 cm, 1.6 gives 5 cm. | §5.2 constants table (platforms treat 6 to 10 px of travel as unintended); §5.3 (fixed coarse steps are a complaint, so steps get finer when zoomed in) | Should | P2 |
| QM-21 | Holding a dragged object within 20 px of the edge of the visible map for 200 ms pans the map that way until the finger leaves the band or the plot's limit is reached. The object stays under the finger. | (a) Playwright, both projects: hold a synthetic drag 10 px from the right edge for 1 s; assert that the camera has moved right and the object is still under the pointer. | §5.2. Edge scrolling after 200 ms within 8 px plus 12 px for a finger https://tldraw.dev/sdk-features/options | Should | P2 |
| QM-22 | Small things can be tapped. A selectable object drawn smaller than 48 px on screen has a hit area of at least 48 px around its centre. Where two such areas overlap the nearer centre wins, and a tap inside any object's real outline goes to that object. | (a) Vitest on the hit test with a made-up scene. Playwright, both projects: at whole-plot zoom tap 20 px from the centre of the stump and assert that it is selected. | §5.1, §5.2. https://doi.org/10.1145/1152215.1152260 ; error offsets of 4 mm https://doi.org/10.1145/1978942.1979308 ; hit-test margins https://tldraw.dev/sdk-features/options | Must | M1 |
| QM-23 | The area of a planting can be set without dragging: tap one corner and then the opposite corner (snapped to the bed), accept "Fill free space", or type its size. | (a) Playwright, both projects, taps and typing only. | §5.4. WCAG 2.5.7 gives this two-tap rectangle as its example https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html | Should | U1 |

### 11.2 Camera (from section 6)

| Id | Requirement | How to verify | Evidence | Priority | Package |
|---|---|---|---|---|---|
| QM-24 | A pinch zooms about the fingers. Through a two-finger gesture the world point that was under the midpoint at the start stays under the midpoint, within 1 px, in every step, also while the fingers travel together. A twist with no change of spread or midpoint leaves the camera unchanged. | (a) Vitest on the gesture reducer: 20 made-up steps of a pinch that also travels; a pure twist. | §6.1. https://leafletjs.com/reference.html ; https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AroundCenterOptions/ | Must | M1 |
| QM-25 | Panning tracks the finger one to one: in every step of a one-finger drag the world point under the finger stays under it within 1 px, with no smoothing or easing while the finger is down. When one of two fingers lifts, the map does not jump: the other finger carries on as a pan. | (a) Vitest on the gesture reducer: a drag of 50 steps; a pinch from which one pointer lifts, after which no step moves the map further than the remaining pointer moved. | §6.1. https://developer.apple.com/videos/play/wwdc2018/803/ | Must | M1 |
| QM-26 | A pan released while moving glides on in the same direction and slows to a stop without reversing. The release speed is measured over the last 60 ms before the lift. Released at 1,000 px a second the map travels a further 50 to 200 px in 250 to 600 ms. Below 50 px a second, or after the finger has rested for 100 ms, there is no glide. | (a) Vitest on the reducer and the glide function, with a made-up clock. | §6.1. https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/src/ui/handler_inertia.ts ; https://leafletjs.com/reference.html ; Android constants (URL in §6.1) | Should | M1 |
| QM-27 | Any touch on the map stops a glide or an animated camera move within one frame, and the new gesture starts from the camera shown at that moment, not from the move's target. | (a) Vitest: start an animated fit, send a pointer down part-way, assert that the camera equals the interpolated value and that later steps start from it. Playwright, both projects: tap "whole plot" and touch the map 100 ms later; the camera is not at the target. | §6.1. https://developer.apple.com/videos/play/wwdc2018/803/ ; https://raw.githubusercontent.com/d3/d3-zoom/main/src/zoom.js | Must | M1 |
| QM-28 | At rest the zoom is never below half the whole-plot zoom and never above the maximum, which is at least 4 px per cm; and the middle of the visible map (clear of sheets) is always over the plot. The "whole plot" button always brings every bed into view. | (a) Vitest on the camera limits. Playwright, both projects: 20 zoom-out taps, then 20 zoom-in taps, then long drags in four directions; read the camera after each. | §6.1, §6.2. https://developer.apple.com/design/human-interface-guidelines/maps ; https://d3js.org/d3-zoom | Must | M1 |
| QM-29 | Limits are soft under the finger. A drag or pinch past a limit still moves the map, by less than the finger: a pull 200 px past the pan limit shows between 40 and 120 px. On release the map returns to the limit within 400 ms and does not cross it. With reduced motion it returns in one frame. | (a) Vitest on the reducer and the return animation. | §6.1. https://developer.apple.com/videos/play/wwdc2018/803/ ; https://leafletjs.com/reference.html | Should | M1 |
| QM-30 | A single tap selects within 100 ms of the finger lifting and does not wait to see whether a second tap follows. A second tap within 300 ms and 30 px zooms to the tapped bed (or doubles the zoom about the point on open ground), and from there back to the whole plot. The move takes 200 to 300 ms. A second tap 600 ms later, or 120 px away, is an ordinary tap. | (a) Vitest on the reducer with a made-up clock. Playwright, both projects: time from `pointerup` to the selection in the store; two taps 150 ms apart change the zoom. | §5.2 constants, §6.1. https://developers.google.com/maps/documentation/android-sdk/controls ; https://raw.githubusercontent.com/d3/d3-zoom/main/src/zoom.js ; `11-what-makes-apps-exceptional.md` §3.4 | Must | M1 |
| QM-31 | One finger can zoom: a double tap held on the second tap and then dragged zooms about the tapped point, down for in and up for out, doubling for every 100 to 160 px of travel. | (a) Vitest on the reducer: 128 px down gives a zoom factor between 1.7 and 2.4. | §6.1. https://support.google.com/maps/answer/6396990 ; https://raw.githubusercontent.com/maplibre/maplibre-gl-js/main/src/ui/handler/tap_drag_zoom.ts | Should | M1 |
| QM-32 | Nothing on the map needs a gesture. Zoom in, zoom out and "whole plot" buttons of at least 48 px are on the Plot tab in both modes; each zoom press changes the zoom by 1.5 about the middle of the visible map. With part of the plot off screen, every bed can be brought into view by taps alone (pan buttons, or picking the bed in the bed list, which reveals it). | (a) Playwright, both projects, taps only: zoom to the maximum, then bring Bed 1 and Bed 9 into view in turn. | §5.4, §6.1. WCAG 2.5.7 names a map with buttons to move the view https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html ; WCAG 2.5.1 https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html | Must | M1, P1 |
| QM-33 | Opening a sheet never hides the selection. After a bed, tree or structure is selected and the sheet settles at its peek or half height, the whole object (or its centre, when it cannot fit) is inside the visible map with at least 16 px to spare. The map moves only when needed and does not change zoom. | (a) Playwright, both projects: tap a bed in the bottom row and compare its box with the top of the sheet; tap a bed that is already clear and assert that the camera is unchanged. | §6.1, §6.3. https://leafletjs.com/reference.html ; https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/FlyToOptions/ | Must | M1, P1 |
| QM-34 | An animated camera move (whole plot, zoom to a bed, button zoom, reveal) changes position and zoom together on one path, takes 200 to 500 ms, eases out, and keeps its target inside the visible map in every frame when the target was inside at the start. | (a) Vitest on the camera animation function: sample 20 frames of whole plot to Bed 5 and back. | §6.1. https://www.win.tue.nl/~vanwijk/zoompan.pdf ; https://d3js.org/d3-interpolate/zoom ; https://www.nngroup.com/articles/animation-duration/ | Should | M1 |
| QM-35 | With `prefers-reduced-motion: reduce`, or the app's Calm switch on, camera moves that the user did not make with a finger (whole plot, reveal, zoom to a bed, button zoom) finish in one frame. Finger tracking is unchanged. | (a) Playwright, both projects, with reduced motion emulated: tap "whole plot" and read the camera on the next frame. | §6.1. https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/AnimationOptions/ ; https://leafletjs.com/reference.html ; WCAG 2.3.3 https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html | Must | M1 |
| QM-36 | A gesture on the map never zooms or scrolls the page. The map surface has `touch-action: none`; after a pinch and a double tap on the map `visualViewport.scale` is 1 and the document has not scrolled. | (a) Playwright on Pixel with touch input sent through the DevTools Protocol; on both projects assert the computed `touch-action`. (d) The owner pinches and double-taps the map on the phone: the page must not zoom, and the map must not jump. | §6.1. `16-tools-and-platform-facts-recovered.md` §4.8 (Safari 26.5 and 27 release notes) | Must | M1 |
| QM-37 | The camera is remembered. Leaving the Plot tab and coming back, or closing a sheet, leaves zoom and position as they were, within 1 px. | (a) Playwright, both projects: zoom and pan, switch to Today and back, compare the camera. | §2.2 (spatial consistency in the WWDC talk https://developer.apple.com/videos/play/wwdc2018/803/ ); `11-what-makes-apps-exceptional.md` §2.2 | Should | P1 |

## 12. Art bible

Moved to the visual design thread; not covered in this file.

## 13. Critique of the concept

Moved to the visual design thread; not covered in this file.

## 14. Reviewer's checklist for map pull requests

Pending (research under way; see the sections already filled).

## 15. What the evidence says should change in docs/02 section 3 and docs/03 section 6

Pending (research under way; see the sections already filled).

## 16. Access log

| Source | What happened | What was used instead | What is still missing |
|---|---|---|---|
| web.archive.org | Blocked from this environment by instruction; not tried | Live pages only | Archived copies of pages that have gone (two 2012 to 2013 Hay Day articles on aol.com returned 404) |
| reddit.com | Blocked from this environment by instruction; not tried | Developer interviews, vendor help pages and release notes | First-hand player threads |
| w3.org (WCAG "Understanding" pages) | 403 to curl | The same documents in W3C's own source repository, `raw.githubusercontent.com/w3c/wcag` | Nothing |
| sciencedirect.com (Kao 2020) | 403 | Publisher abstract through the OpenAlex index; the Pichlmair and Johansen survey's account of the study | Full text |
| improbable.com | 403 | Not needed | Nothing |
| toucharcade.com (builder review) | 503 | A second mobile review (148apps.com) | The first review |
| docs.os.uk, first URL guessed | 404 | Found the right pages by search; read the Markdown versions the site offers | Nothing |
| developer.apple.com Human Interface Guidelines | Pages are rendered by script | The JSON data file each page itself loads (`/tutorials/data/design/human-interface-guidelines/<page>.json`) | Images |
