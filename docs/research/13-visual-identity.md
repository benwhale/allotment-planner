# 13. Visual identity: why Claude-built interfaces look alike, and a look that fits this app

Research date: 23 Dec 2026. Scope: the look of the app (type, colour, shape, icons, the drawing of the map), not its behaviour. The decision taken from this file is [`02-design.md`](../02-design.md) §5. The picture of it is [`design/concept.html`](../design/concept.html).

**Evidence labels.** `[V]` = checked against the cited source in this session. `[P]` = the source gives partial or indirect support, or was read only as a search summary. `[U]` = unverified (my own knowledge, or a source I could not open). "Measured" means measured in this session, with the method given.

The owner's question was: what are the common failures when Claude designs an interface, what have people put into skills to correct earlier Claudes, and what would it take to get a look that is not generic Claude and that fits an allotment app used outdoors?

## 1. The short answer

1. Claude has a documented default look, and the app's first design was that look almost exactly (§2, §4).
2. Telling a model to "be bold" or "avoid the default" moves it to a second default. What works is a concrete alternative, chosen by comparing rendered options (§2.2, §3).
3. A concrete alternative for this app does not have to be invented. The allotment already has a printed graphic language of its own, made to be read outdoors: the cropping plan, the seed packet, the plant label and the job list (§5).
4. Sunlight sets hard limits that happen to point the same way: flat ink on white, one dark ink for words, thick strokes, nothing on texture (§6).
5. With several threads building screens at once, the look has to live in tokens, kit components and tests, with a named list of defaults that reviewers check by screenshot. Good intentions in a document do not survive parallel work (§8).

## 2. How Claude-built interfaces go generic

### 2.1 The default is real and it is documented

Anthropic's own prompting guide for its current models describes the default in detail `[V]` <https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-4-8>:

> a consistent default house style: warm cream/off-white backgrounds (~`#F4F1EA`), serif display type (Georgia, Fraunces, Playfair), italic word-accents, and a terracotta/amber accent

and says of it:

> This default is persistent. Generic instructions ("don't use cream," "make it clean and minimal") tend to shift the model to a different fixed palette rather than producing variety.

The same page gives the two approaches that "work reliably": specify a concrete alternative, or have the model propose several distinct directions before building and pick one.

Anthropic's earlier account (November 2025) names the cause as "distributional convergence": with no direction, a model samples the centre of what it has seen, which at that time meant Inter, purple gradients on white and little motion. The same post admits that its own corrective prompt produces a new centre: "You still tend to converge on common choices (Space Grotesk, for example)" `[V]` <https://claude.com/blog/improving-frontend-design-through-skills>.

### 2.2 The defaults come in waves

| Wave | What it looks like | Source |
|---|---|---|
| 2022 to 2024 | Purple gradients, glass panels, neon glow, Inter | impeccable's first example page; Anthropic's blog above `[V]` |
| "How Claude designs" | "Beige paper, an italic serif headline and editorial labels" | <https://impeccable.style/antipattern-examples/new-slop-2025.html> `[V]`, viewed as a rendered page |
| "How GPT designs", and the overcorrection | "Bold borders, hard shadows and sticker badges": neo-brutalism reached for as the opposite of the wave before | <https://impeccable.style/antipattern-examples/new-slop-2026.html> `[V]`, viewed as a rendered page |
| The serious-AI look | "the pale beige, narrow-serif aesthetic" listed as out for 2026 | Reboot, "Ins & Outs for 2026" `[P]` <https://joinreboot.org/p/ins-outs-2026> |

The lesson of the table is that each correction becomes the next default. A rule set that only bans things ("no purple", "no Inter", "no cream") pushes the model to whatever is next most likely. One rule set puts the test well: "a single fashionable choice provides weak evidence. Repeated context-free choices provide strong evidence" `[P]` <https://www.skills.sh/discountry/ritmex-skills/anti-ui-slop>. The fault is a choice made without reference to the subject, not any one typeface or colour.

### 2.3 What the default is made of

Measured on ten unstyled prompts by an independent benchmark `[V]` <https://dmwyatt.github.io/web-tools/claude-frontend-aesthetics-benchmark>: Inter in 8 of 10 pages; "hairline borders and rounded cards" the commonest decorative language; average originality 4.6 out of 10 as scored by three models. The lowest score went to a settings page and the highest to a personal blog `[P]` (search summary of the same report), which matters here because this app is all functional screens.

The design skill installed in this session (Anthropic's `frontend-design`, December 2026) lists the clusters that generated design falls into `[V]`, read in this session:

1. warm cream background, high-contrast serif display, terracotta accent;
2. near-black background with one acid accent;
3. broadsheet layout with hairline rules and zero radius;
4. the card kit: content cut into identical rounded cards, one radius on everything, the same soft grey shadow under each;
5. template chrome that appears whatever the subject: a tracked-out capital label above every heading, facts joined with middle dots, a monospace face for small data, an arrow on every link, a tinted near-black standing in for black.

It adds three typographic tells (one accented word in a headline, capitals for labels, a needless label above content) and one layout tell (a big number with a small label and supporting figures as the opening treatment).

The stack adds its own: Tailwind's stock palette and spacing, a component kit's default radius and shadow, and one thin-stroke icon set `[U]` (my own observation of generated projects; this project clears Tailwind's stock palette for that reason).

## 3. What people put into design skills for earlier Claudes

| Skill | What it tells the model to do | What it shows about the problem |
|---|---|---|
| Anthropic's first aesthetics prompt (2025), about 400 tokens `[V]` (blog above) | Choose distinctive fonts, commit to a cohesive theme, use motion, add atmosphere to backgrounds; avoid Inter, purple gradients, predictable layouts | Direction in the abstract. Its own text records the next convergence (Space Grotesk) |
| Anthropic's `frontend-design` skill as installed now `[V]` | Ground the design in the subject's "industry, subject matter, materials, and vernacular". Write a token plan first, review it against the brief and "work through a similar prompt to see if you arrive somewhere similar", then build and critique screenshots. "Spend your boldness in one place" | The cure moved from "be bold" to "be specific to the subject", and from one pass to plan, review, build, look |
| impeccable (Paul Bakaus) `[V]` <https://impeccable.style>, <https://github.com/pbakaus/impeccable> | Started from Anthropic's skill. Adds 24 commands and a detector with 63 deterministic rules, run as `npx impeccable detect`. Rules include "Cream/beige palette", "Italic serif display headline", "Kicker above heading", "Hairline border with wide shadow", "Side-tab accent border", "Hero metric layout", "Identical card grids", "Nested cards", "Shape-assembled illustration", "Hard offset shadow", "Bounce easing", "Em-dash overuse". Other rules flag any font, colour, radius or size that is not in the project's own `DESIGN.md` | Two ideas worth copying: tells can be detected mechanically, and the strongest rule is "nothing outside this project's own system" |
| taste-skill `[P]` <https://github.com/Leonxlnx/taste-skill> | Three dials (design variance, motion intensity, visual density) and a library of directions to sample from | Variety by sampling. It makes outputs differ from each other, which is not the same as fitting the subject |
| Vercel's web interface guidelines `[U]` (read earlier in the session; link not kept) | A craft checklist: visible focus, generous targets, tabular figures, no `transition: all`, nested radii, layered shadows | Craft floor, not identity. Several items are already rules here |
| Anthropic's `brand-guidelines` and `canvas-design` skills `[U]` (read earlier in the session; links not kept) | The first records Anthropic's own palette (an off-white ground and a clay orange) and type. The second asks for a written design philosophy before any drawing, and a second pass that refines instead of adding | Cream with clay orange reads as "Claude" because it is Claude's maker's own brand |

What the skills have in common, and where they stop short for this project:

- **They are written for one agent making one page in one sitting**, usually a landing page. Here several agents build many screens over days. Nothing in them keeps the fifth screen like the first.
- **They rely on the model's own judgement of "generic"**, which is the judgement that produced the default. The useful ones add outside checks: a detector, a screenshot, a list.
- **None of them knows the conditions of use.** A phone in sunlight, held in one muddy hand, overrules most taste.
- **The good advice is consistent**: start from the subject, state a concrete system, compare rendered options, look at screenshots, and take one thing away at the end.

## 4. The first design, audited against that list

The first version of `02-design.md` §5 and the first concept page were drawn by Claude before this research. Set beside §2:

| Tell | Where it was | What replaces it (02 §5) |
|---|---|---|
| Cream paper ground | `--parchment: #F6F1E7`, a near match for the documented `#F4F1EA` | White ground |
| Serif display from the documented list | Fraunces, named in Anthropic's own description | Besley, a Clarendon, chosen from the subject (§5) |
| Friendly geometric sans | Figtree | Fira Sans, chosen by test (§7) |
| Pill chips and soft-tint badges | Layer chips, crop chips, "Water today" as red text on pink | Joined square tabs, plant labels, outlined or solid stamps |
| Rounded cards with a hairline and a soft shadow | Every section on Today, the bed sheet | Ruled sections, no boxes, no shadows |
| Three big numbers with small labels | The water summary on Today | Two bars on one scale, and a sentence |
| Muted grey-green secondary text | `--ink-muted` at 5 to 1 | One ink; the second ink is held above 7 to 1 by a test |
| Emoji as icons | Sun, snowflake and droplet in the concept | Drawn icons |
| Facts joined with middle dots | "3 m × 1.2 m · Parsnip 'Gladiator'" | Sentences |
| Thin outline icons from one stock set | Lucide at its default weight | Heavier strokes, solid parts, and our own icons for the app's own actions |
| White text with a dark halo, on textured soil | Bed names on the map | Names on white plates |
| Rounded soft beds with blurred shadows | The map | Square boards with an ink key line; flat cast shadows |

It also failed the outdoor test in §6 on four counts: grey text, pale one-pixel hairlines, states told by tint, and text on texture.

None of these choices was wrong in itself. Each was the most likely choice, made without reference to the subject, and together they are the house style.

## 5. Where a look for this app can come from

The frontend-design skill's advice is to take the look from the subject's own materials. The allotment has four printed artefacts, all made to be read outdoors by people with soil on their hands.

| Artefact | What it is | What the app takes from it |
|---|---|---|
| **The cropping plan** | The Ministry of Agriculture's "Dig for Victory" Leaflet No. 1 set out how to lay out an allotment or garden over two pages, with a table of what to plant and each crop's period of use `[V]` <https://foodmuseum.org.uk/ehive/834012>. That its plot was ten rods and that a separate coloured cropping chart was issued are from search summaries only `[U]`. This app is that plan made live | The map as a ruled plan: square beds with a key line, rows drawn as drills, a north point and a scale bar, a key above it |
| **The seed packet** | A picture of the crop, a sturdy name, and the year as twelve boxes marked for sowing and harvest | The month strip; a crop always shown as its own drawing; slab-serif names |
| **The plant label** | A pointed tag pushed into the soil with a name written on it | Facts about a bed or crop are written on pointed labels; names on the map sit on label plates |
| **The job list** | A ruled sheet in the shed with boxes to tick | Ruled rows and square tick boxes in place of cards |

Seed packets, show posters and nursery catalogues were printed by jobbing printers in a small kit of sturdy faces. The most characteristic is the Clarendon: cut by Robert Besley at the Fann Street Foundry in London in 1845, the first typeface registered under the Ornamental Designs Act, designed as a bold to sit beside ordinary text, with heavy bracketed slab serifs and little contrast between thick and thin `[V]` <https://en.wikipedia.org/wiki/Clarendon_(typeface)>. Those are the properties that survive bad printing and bad light. Besley is an open-licence revival of it `[V]` <https://fonts.google.com/specimen/Besley>.

This is a source of structure, not a costume. The app takes the plan, the label, the boxes and the flat ink. It does not take aged paper, distressed textures, ornaments or vintage colour.

Not verified: the history of the twelve-box sowing calendar on seed packets `[U]`; how the plan in Leaflet No. 1 was drawn, since only descriptions of it were read and not a scan `[P]`. Ten rods is about 250 m².

## 6. What sunlight allows

In brief, with the sources:

| Finding | Source |
|---|---|
| In simulated sunlight, phones kept an effective contrast of only 1.2 to 3.3 to 1 at full brightness | <https://www.gsmarena.com/gsmarena_labs_announces_sunlit_legibility_display_test-news-4105.php> `[V]` |
| WCAG contrast ratios assume ordinary indoor flare | <https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html> `[V]` |
| Light mode reads better than dark, and more so as text gets smaller; glance reading is faster dark-on-light, and with 4 mm text than 3 mm | <https://www.nngroup.com/articles/dark-mode/> `[V]`, reviewing Dobres and others, 2017 |

In direct sun every pair of colours is squeezed towards the same small ratio. What survives is what starts furthest apart in lightness and is drawn large and thick. Hue differences and thin strokes go first.

Rules taken from it:

1. White ground and one dark ink. No grey text: a second, softer ink is allowed only above 7 to 1.
2. Anything that must be seen is at least 2 px thick, and rules and outlines go to 3 px in Bright sun.
3. A state is told by a word, an icon and a shape, and still reads with all colour removed.
4. No text on a texture, a picture or a pattern. Names on the map sit on a plate.
5. Facts read at a glance are bold and at least 15 px beside a solid or outlined stamp, or 24 px as figures.
6. Yellow has no edge against white (measured: 2.1 to 1), so a yellow block always keeps an ink outline.

## 7. Typeface tests

Sixteen pairings were rendered at phone size with the app's real strings, then the text faces were tested for the things this app prints most: figures. Method: each face set at 17 px in Chromium; the widths of "1111" and "0000" measured with `font-variant-numeric: tabular-nums`; the strings "Il1 O0 rn m 68 93 S5" inspected at 34 px; one sentence rendered at normal contrast and at about 2.4 to 1 to imitate glare.

| Face | Result (measured) |
|---|---|
| Atkinson Hyperlegible Next | Slashed zero by default, and no OpenType feature tried removes it. In glare a slashed 0 can read as 8. Rejected for a number-heavy app |
| Inclusive Sans | Slashed zero. Rejected for the same reason |
| Cabin | No tabular figures (1111 is 22 px wide, 0000 is 48 px). Zero is a circle identical to capital O. Rejected |
| Libre Franklin | No tabular figures (32 px against 47 px). Capital I and lower-case l identical |
| Schibsted Grotesk | Tabular figures space the punctuation badly |
| Source Sans 3 | Passes every test; lighter in colour than Fira Sans at 400 |
| Public Sans, Hanken Grotesk, Reddit Sans | Pass; wider, so fewer words per line at 390 px |
| **Fira Sans** | Tabular figures; plain oval zero distinct from O; I, l and 1 all distinct (the l has a tail); open shapes; sturdy at 400; economical in width. **Chosen** |
| **Besley** (display) | Bold proportional figures are sound. **With tabular figures the bold zero is drawn at the wrong weight**, a fault in the font. Display type therefore always uses proportional figures (`index.css` sets this for headings and the `font-display` class) |

Both chosen faces are under the SIL Open Font Licence 1.1 (package metadata, `[V]`) and are self-hosted.

## 8. The method: how the look is kept across many threads

What it takes to get outside the default, in the order it was done here, and what each step is for.

1. **Name the default exactly, and audit against it** (§2, §4). A vague wish to be "distinctive" cannot be checked. A list can.
2. **Take the direction from the subject and the conditions of use** (§5, §6), and write down what is taken and what is not.
3. **Replace, do not only ban.** Every refused default in 02 §5.5 names what to use instead. A ban with no replacement sends the next agent to the next most likely choice (§2.1).
4. **Decide by looking.** Faces were chosen from rendered specimens with real strings, and the concept was drawn, screenshotted at 390 px and corrected from the screenshots several times. Some faults were visible only there: a zero that read as a letter, a bed name hidden by a tree, month letters printed over hatching.
5. **Put the look where screens cannot avoid it.** Tokens and the UI kit carry it: Tailwind's stock palette, type scale, radii and shadows are cleared, so a screen built from the kit has the look without its author choosing it.
6. **Test what can be tested.** `tokens.test.ts` holds the inks above 7 to 1, forbids a soft shadow and a hairline stroke, and keeps the concept page's values equal to the tokens. A check of screen code for the refused defaults (emoji, pill shapes, raw colours, capitals) follows with the kit restyle.
7. **Review by screenshot against a list.** The independent reviewer looks at phone-size screenshots in the three themes and answers the questions in 02 §7, which now include the refused defaults and a colour-removed check. It earned its place on this design's own pull request. The first redraw set a state's word inside a solid box, and the reviewer saw that a solid "Water today" then read as a button once colour was removed, so a stamp became a square mark with its word beside it. The same review found the dark theme's blue drop invisible on its light plate (1.7 to 1), which is now a named colour with a test.
8. **Spend boldness in one place.** The map is the picture. Everything around it is plain, sturdy and quiet.

## 9. Not verified, and open

- No test here reproduces sunlight. The owner's check outdoors is the real one, and the Bright sun theme may need its weights and strokes adjusted after it.
- The lineage of Fira Sans and the glance-legibility studies comparing humanist with grotesque faces are from memory `[U]` and were not used to decide; the tests in §7 were.
- Whether the moisture colours should run in one direction of lightness (wet darkest to dry palest) is left for the water screens. Today the drop that empties and the outlined or solid stamp carry the order without colour.
- The map's ground colours (grass, woodchip) are unchanged in this pass. Dry soil and woodchip are close in lightness (measured 1.6 to 1 in the light theme), so a bed's edge must come from its boards and key line, never from its fill.
- The icon set for the app's own actions is drawn in the concept only. It needs drawing properly, in the kit.

## Implications for our design

1. `02-design.md` §5, "Living Plot", is rewritten as print: seven rules, new tokens, Besley with Fira Sans, a vocabulary of labels, stamps, blocks and ruled rows, the map direction, and a list of refused defaults with their replacements.
2. `tokens.css` keeps its names, so that code in flight compiles, and changes its values. New names: `ground`, `wash`, `rule`, `caution`, `on-caution`, `weight-text`, `map-key`, `map-plate`, `map-plate-ink`, `map-plate-water`.
3. The UI kit is restyled to the vocabulary as package K1 in `04-build-plan.md`, keeping its component names and props. Until then a screen is judged on what it draws for itself (02 §7).
4. The reviewer's questions in §7 of the design document gain three: the refused defaults, the colour-removed check and the sun check.
