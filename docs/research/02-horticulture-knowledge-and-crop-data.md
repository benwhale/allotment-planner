# 02 — Horticultural knowledge model and crop data (UK)

Research date: 23 Dec 2026. Scope: the growing knowledge the planner must encode, and where the crop data comes from.

**Verification key.** Unmarked facts were read from the cited page in this session. **‡** marks standard UK horticultural practice written from general knowledge and *not* checked against a source here — treat as a sensible default to review, not as a citation. Garden Organic and National Allotment Society pages could not be fetched (403 / not surfaced by search), so nothing below is attributed to them beyond one search snippet, flagged where used.

---

## 1. How timing really works

### 1.1 The event chain

Every crop is a chain of dated events, not a "sow in March" label:

`sow indoors → (prick out / pot on) → harden off → plant out → [direct sow] → first harvest → last harvest → clear bed`

Reference points read from sources:

- **Transplant age.** Dowding plants small module seedlings out about 4 weeks after sowing (tomatoes and aubergines excepted) and says to plant before roots fill the cell or leaves yellow. RHS: leeks are ready about 8 weeks after an indoor sowing (pencil thick, ~20 cm); tomatoes are pricked out at two true leaves and are ready about a month after that; sweetcorn goes out at 8–15 cm tall.
- **Hardening off.** RHS general advice is **2–3 weeks**, longer the warmer the plant was raised, shorter for hardy plants. Without a cold frame: week 1 out by day under fleece and in at night; week 2 one layer of fleece, removed by day towards the end, left out covered at night if mild; uncovered by end of week 3. RHS's beginner sowing guide gives a shorter **10–14 days**. Hardening off does *not* make tender plants frost-proof. Heavier fleece gives about 2 °C of frost protection.
- **Soil temperature.** RHS: most seed will not germinate below about **7 °C**. Per-crop figures read this session: beetroot ≥7 °C; sweetcorn >10 °C outdoors (18–21 °C indoors); runner bean 12 °C; parsnip best at about 12 °C (germination 14–30 days); tomato and courgette 18–21 °C indoors. Garden Organic lists 10 °C as the minimum for sweetcorn and tomato (search snippet only; page returned 403). RHS notes high heat stops some lettuce germinating (‡ commonly quoted threshold ~25 °C).
- **Frost anchor.** RHS: do not plant tender plants before the last frost; tomatoes go out when reliably above 16 °C; runner beans are direct-sown mid-May in the south, early June in the north.

### 1.2 Hardiness classes

RHS uses hardy / half-hardy / tender without defining them on the hardening-off page. Dowding's three working groups are more useful for a rules engine:

| Class | Dowding's definition | Examples | Planner rule |
|---|---|---|---|
| Cold-hardy | survives about −6 °C | peas, broad beans, onions, lettuce, spinach, brassicas, coriander | may be planted 4–8 weeks *before* last frost, ideally under fleece |
| Frost-killed but tolerates cool | — | tomato, sweetcorn | plant out on/after the safe frost date |
| Needs steady warmth | — | runner/French beans, cucurbits, aubergine | plant out 1–3 weeks after the safe frost date, and gate on soil ≥12 °C |

Add a fourth class for the data model: **overwintering** (sown/planted late summer–autumn, harvested next year): garlic (needs 1–2 months at 0–10 °C to form cloves — RHS), autumn broad beans ('Aquadulce Claudia', Oct–Nov), Japanese onion sets, spring cabbage, purple sprouting broccoli, winter leeks, kale, parsnips left in the ground, winter salads (Dowding: last salad sowings by 10 Sept).

### 1.3 Anchoring to frost, not months

Dowding's timeline is explicitly a Somerset (zone 8) calendar with **last frost mid-May and first frost mid-October**, and he gives shift rules: in cooler climates sow 1–4 weeks later in spring and 1–2 weeks *earlier* after the solstice. That asymmetry matters: spring events shift later with a later last frost; autumn-harvest and overwintering sowings shift earlier with an earlier first frost and shorter days.

**UK last-frost ranges.** No authoritative Met Office table was found; the available tables are commercial and disagree. Plantmaps/Airtasker *average* dates: London 11–31 Mar, Bristol 11–20 Mar, Cambridge 11–20 Apr, Birmingham/Leeds/Sheffield/Newcastle 21–30 Apr, York/Edinburgh/Aberdeen 1–10 May, Aberystwyth 11–20 May. These are roughly 50%-risk dates. Dowding's "mid-May" for mild Somerset shows growers plan against a much later *safe* date. ‡ Traditional rule of thumb: tender plants out late May in the south, early June in the north.

Design consequence: store two dates per site — **median last frost** and **safe last frost** (≈10% risk, typically 2–4 weeks later ‡) — computed from local historical minimum temperatures, then let live forecasts override.

### 1.4 Days to maturity (read from RHS)

Loose-leaf lettuce 4–6 weeks, hearting 10–14; beetroot 40–60 days; carrots 12–16 weeks (baby 4–6); first early potatoes from 12 weeks; full leeks ~6 months; sprouting broccoli 4–10 months then crops for up to 2 months. Seed-packet "days to maturity" count from transplanting for transplanted crops ‡ and stretch badly in the short days of spring and autumn, so the planner should store a range and prefer growing-degree-day adjustment later.

Sources: https://www.rhs.org.uk/prevention-protection/hardening-off-tender-plants · https://www.rhs.org.uk/advice/beginners-guide/vegetable-basics/seed-sowing-techniques · https://www.charlesdowding.co.uk/education/sowing-timeline · https://plantmaps.com/interactive-united-kingdom-last-frost-date-map.php · https://www.airtasker.com/uk/guides/first-last-frost-dates/ · RHS crop pages listed in §10.

---

## 2. Succession sowing

Three different things share the name; model them separately.

1. **Interval sowing** (same crop, repeated). RHS: lettuce "a short row every fortnight"; carrots every 3–4 weeks April–early July; beetroot in small batches spring to midsummer. Dowding's counterpoint: fortnightly only suits *hearting* lettuce; leaf lettuce picked repeatedly needs just 4–5 sowings a year (Feb–Mar under cover, 1 June, mid-July, early Sept for winter). So the interval depends on harvest method (cut-once vs pick-over), and should be a per-crop, per-method field. ‡ Typical defaults: radish 2 weeks, peas 3–4, dwarf French beans 3–4, spring onions 3–4, calabrese 4, coriander/dill 3–4.
2. **Follow-on (second) cropping** — a different crop takes the bed once the first clears. Dowding sows the follow-on crops in modules in June–July so that plants are ready the day the bed empties: June — beetroot, swede, kale, winter cabbage, purple sprouting, autumn calabrese; after the solstice — endive, chicory, kohlrabi, Florence fennel; July — carrots until mid-month, Chinese cabbage, chard; August — spinach, rocket, oriental leaves, turnip, spring onion, spring cabbage. He plants April-sown leeks in July after early potatoes and does not add compost before second plantings. ‡ Classic UK pairings: early potatoes (clear Jun–Jul) → leeks, kale, PSB, dwarf French beans; autumn broad beans (clear late Jun–Jul) → brassicas, beetroot, carrots; garlic/overwintered onions (clear Jun–Jul) → carrots, beetroot, lettuce, fennel, French beans; peas → brassicas; sweetcorn/squash (clear Oct) → garlic, broad beans, green manure.
3. **Intercropping and catch crops.** A fast crop uses space before a slow one closes canopy ‡ (radish or lettuce between brassicas, sweetcorn over squash, radish marking parsnip rows). Dowding calls sowing among a nearly finished crop "inter-sowing" (secondary report).

**How the planner should model it.** A bed has a timeline of *plantings*, each with `ground_from` and `ground_until`. The engine then (a) detects gaps longer than ~4 weeks inside the growing season; (b) ranks candidates whose sow/plant window fits the gap, which can still mature before first frost or are hardy, and which do not break rotation; (c) back-schedules a module sowing 4–6 weeks before the bed clears; (d) offers "repeat every N days until the last viable sowing date" for interval crops, stopping automatically at the crop's last-sow date.

Sources: https://www.charlesdowding.co.uk/education/sowing-timeline · https://charlesdowding.co.uk/july-early-august-2021-no-dig-potato-harvests-bindweed-seed-saving-sow-and-transplant-for-autumn-onwards · https://www.rhs.org.uk/vegetables/lettuce/grow-your-own · https://www.rhs.org.uk/vegetables/carrots/grow-your-own

---

## 3. Crop rotation

**RHS schemes.**

- 3-year: potatoes → legumes+onions+roots → brassicas.
- 4-year: legumes → brassicas → potatoes → onions+roots. Brassicas follow legumes; potatoes follow brassicas.
- ‡ 5-year variants split alliums from roots, or add a cucurbit/sweetcorn course.

**RHS groups.** Brassicas (incl. swede, turnip, radish, kohlrabi, oriental greens); legumes; onions (onion, garlic, shallot, leek); potato family (potato, tomato); roots (beetroot, carrot, celeriac, celery, Florence fennel, parsley, parsnip). **Flexible:** cucurbits, salads (lettuce, endive, chicory), sweetcorn, pepper and aubergine — "wherever convenient", but not repeatedly in one spot. **Outside rotation:** rhubarb, asparagus (and ‡ soft fruit, globe artichoke, perennial herbs). Note the RHS "roots" group mixes botanical families (Apiaceae + Amaranthaceae); store the real family *and* a rotation group.

**Disease-driven minimum gaps.**

| Problem | Persistence | Gap | Source |
|---|---|---|---|
| Clubroot (brassicas incl. mustard green manure, swede, radish) | resting spores up to 20 years | rotation alone will not clear it; lime, raise plants in ≥9 cm pots, improve drainage, resistant cultivars ('Kilaton', 'Kilaxy', 'Clapton', 'Crispus', swede 'Marian') | RHS |
| Onion white rot | sclerotia 15+ years; inhibited above 20 °C | rotation "impractical"; hygiene; flag bed permanently | RHS |
| Potato cyst nematode | eggs up to 10 years | 5–6 years minimum if present | RHS |
| Blight resting spores | — | ideally 4+ years for potatoes *and* tomatoes; remove volunteers | RHS |
| Carrot fly, allium leaf miner, leek moth | pupate in soil | move crop yearly so adults do not emerge under the mesh | RHS |

**No-dig view.** Dowding plays rotation down — secondary sources say he "rejects" strict rotation or finds less need for it under no-dig; no direct statement of his was retrieved, so treat as a paraphrase. His practice of double-cropping beds makes rigid four-block schemes unworkable anyway.

**Model.** Do not force a named scheme. Record family per bed per season, then compute *years since this family was last here* and warn against per-family thresholds (default 3 years for brassicas, alliums, Solanaceae, Apiaceae; 2 for legumes; 1 for flexible ‡), raising the threshold when a bed carries a disease flag. Offer the RHS 3- and 4-year schemes as optional templates.

Sources: https://www.rhs.org.uk/vegetables/crop-rotation · https://www.rhs.org.uk/disease/club-root · https://www.rhs.org.uk/disease/onion-white-rot · https://www.rhs.org.uk/biodiversity/potato-cyst-nematodes · https://www.rhs.org.uk/disease/potato-and-tomato-blight · https://www.allotment-garden.org/crop-rotation/four-year-crop-rotation-plan/ · https://en.wikipedia.org/wiki/Charles_Dowding

---

## 4. Soil and bed condition

- **Manure.** Must be well rotted before use or it scorches young plants; allow at least 6 months, a year if bedded on wood shavings (secondary UK sources, not RHS). RHS no-dig advice for carrots: mulch at least 5 cm thick, late autumn to late winter, with well-rotted manure or garden compost. The claim that carrots and parsnips fork in freshly manured ground is universal allotment lore (forum sources only; one common rule is no carrots/parsnips for 2 years after manure) — note that RHS now lists well-rotted manure as an acceptable *surface mulch* for carrots, so the planner should warn on **fresh or dug-in** manure, not on mulch. ‡ Hungry crops that want the manured bed: potatoes, brassicas, cucurbits, runner beans, sweetcorn, celery, leeks. ‡ Aminopyralid herbicide residue in manure is a known UK risk worth a note field.
- **Lime.** RHS: apply in winter for vegetables, before digging; surface lime acts slowly; pH above 6.5 needs no lime; pH tests within 3 months of lime, fertiliser or organic matter mislead. For clubroot RHS gives 500 g/m² on acid soil, then 270 g/m² in later years. **Never with manure** — nitrogen is lost as ammonia (Garden News, Crocus; gap quoted anywhere from 2–3 to 6 months; typical pattern lime in autumn, manure in spring). Lime encourages potato scab, so do not lime before potatoes (forum source). Traditional order: manure for potatoes, lime the *following* winter ahead of brassicas.
- **Green manures (RHS).** Overwintering: grazing rye (sow Aug–Nov), winter field beans (Sept–Nov), winter tares (Jul–Sept), Italian ryegrass (Sept–Nov). Summer: phacelia (Apr–Aug), buckwheat (Apr–Aug, half-hardy), mustard (Mar–Sept, *a brassica* — clubroot risk), crimson clover (Mar–Aug), red clover and trefoil (Mar–Aug, can stand 1–2 years), bristle oat (Apr–Sept), bitter lupin (Mar–Jun). Most stand 2–3 months; dig in or cut down before flowering. Legumes fix nitrogen only in summer. ‡ Leave 2–4 weeks between incorporating and sowing, longer after rye, which inhibits germination of small seeds.
- **Compost mulch / no-dig.** ‡ Dowding's practice is an annual surface mulch of about 2.5–5 cm of compost, usually in autumn, with no digging; second plantings get none (the last point is sourced).
- **Covering.** ‡ Bare winter soil leaches nutrients; cover with mulch, green manure, cardboard or sheet. RHS: cloches or clear plastic a few weeks before sowing warm the soil.
- **Leaf mould.** ‡ Low-nutrient conditioner taking 1–2 years to make; good on carrot and seedbed areas.
- **Feeding (RHS).** Mulched ground often needs none; fortnightly high-potassium liquid feed for tomatoes and courgettes once fruit swells, mainly in containers.

**Bed-condition attributes worth tracking.** Soil texture; pH and test date; last manure (date, type, fresh/rotted, dug in or mulch); last compost mulch (date, depth); last lime (date, rate); current cover (bare, mulch, green manure + species, sheet, fleece, mesh); dig/no-dig; drainage/waterlogging; weed pressure (perennials such as bindweed, couch); disease flags with year first seen (clubroot, white rot, PCN, blight); shade hours; tree-root competition; structure (open, raised, cloche, tunnel); plus the family history that drives rotation. Derived warnings: "limed <3 months after manure", "carrots on fresh manure", "brassicas at pH <6.5", "pH test invalid — amended <3 months ago".

Sources: https://www.rhs.org.uk/soil-composts-mulches/lime-liming · https://www.rhs.org.uk/soil-composts-mulches/green-manures · https://www.rhs.org.uk/disease/club-root · https://www.pressreader.com/uk/garden-news-uk/20181120/282965336139958 · https://www.crocus.co.uk/features/_/jobs-archive/seasoned/liming/articleid.1184 · https://www.growfruitandveg.co.uk/grapevine/forum/on-the-plot/new-shoots/85529-manure

---

## 5. Spacing

Store both an **in-row** and a **between-row** distance (the RHS format), plus an optional **equidistant** spacing for block planting.

- Rows: `plants = floor(bed_length / in_row) × floor(bed_width / between_row)`. Example: leeks 15 × 30 cm in a 1.2 × 3 m bed = 4 rows × 20 = 80.
- Blocks: Joy Larkcom's rule (reported on Dowding's forum) — equidistant spacing = (in-row + between-row) / 2. Leeks → 22.5 cm. On a square grid `plants = floor(L/s) × floor(W/s)`; staggered (triangular) rows fit about 15% more: `plants ≈ area / (0.866 × s²)`.
- Square-foot method: 1, 4, 9 or 16 plants per 30 cm square for 30, 15, 10 or 7.5 cm spacings.
- Multisowing (Dowding): beetroot, turnip, spring onion, leek, swede sown as clumps; ‡ clumps of 4 beetroot at ~30 cm, 6–8 spring onions at ~25 cm. Store `plants_per_station`.
- Draw each plant as a circle of its mature spread; subtract a half-spacing edge margin; keep beds ≤1.2 m wide so the centre is reachable ‡.
- Spacing is a yield dial, not a constant: closer gives smaller units (RHS: onions 10 cm, 15 cm for larger bulbs; baby leeks at 10 cm). Allow per-planting overrides.

Sources: https://forum.charlesdowding.co.uk/community/topic/equidistant-spacing/ · https://www.phipps.conservatory.org/assets/documents/Square_Foot_Gardening_Guide_2020.pdf · RHS crop pages.

---

## 6. Problems: timing, triggers, prompts

| Problem | Crops | When (UK) | Trigger | Prompt the app can give |
|---|---|---|---|---|
| Slugs & snails | seedlings, lettuce, beans, courgettes, maincrop potato tubers | spring to autumn; worst on spring seedlings | mild + damp, after dark | "Wet mild nights forecast — protect new transplants"; plant sturdy module plants, not direct sowings |
| Pigeons | brassicas, peas | all year, worst winter ‡ | — | net at planting; keep netted through winter |
| Cabbage white caterpillars | brassicas | ‡ May–Oct, two broods | — | fine mesh from planting (RHS-shop insect mesh is 0.85 mm); check leaf undersides |
| Cabbage root fly | brassicas | ‡ late Apr–Sept | — | collars or mesh at planting |
| Flea beetle | rocket, radish, turnip, young brassicas | ‡ Apr–Aug in dry warm spells | dry heat | ultrafine mesh; water; sow rocket/oriental leaves after midsummer (matches Dowding) |
| Carrot fly | carrot, parsnip, celery, parsley | eggs late May–June and Aug–Sept; active May–Oct. Warwick's forecasts have a tenth of the second eggs laid by 20 July on average, and AHDB traces most winter damage to eggs of late July and early August, so the app keeps the mesh on from May to October | — | sow after mid-May, harvest before late Aug, or cover completely — RHS found full covering beats barriers; 'Flyaway', 'Resistafly' less susceptible |
| Allium leaf miner | leek, onion, garlic | adults Mar–Apr and Sept–Nov; England and parts of Wales | — | mesh during both flights |
| Leek moth | leeks, onions | larvae May–June and Aug–Oct; southern England, spreading north | — | mesh all season |
| Late blight | potato, outdoor tomato | from June, earliest in the SW | **Hutton Criteria: two consecutive days each with min temp ≥10 °C and ≥6 h at RH ≥90%** | alert from forecast; at ~25% leaf infection cut haulm, lift 2 weeks later; grow earlies / Sarpo types |
| Clubroot | brassicas | infections midsummer–late autumn | warm, moist, acid soil | lime, big transplants, resistant cultivars |
| Onion white rot | alliums | cool wet summers | soil <20 °C | flag bed; no alliums |
| Blackfly | broad beans, runner beans | ‡ May–July | — | pinch out broad bean tips once pods set; autumn sowings largely escape |
| Pea moth | peas | eggs laid on flowering peas June–July | — | sow early or late to flower outside June–July; fleece/mesh (peas self-pollinate); mangetout unaffected |
| Rust | leek, garlic, broad bean | ‡ summer–autumn | humid, high nitrogen | wider spacing; 'Oarsman' leek resistant |
| Powdery mildew | courgette, squash, peas | late summer | dry roots | water at the base |
| Onion downy mildew | onions | ‡ cool wet weather | humid | spacing; Dowding notes overwintered sets can carry it into spring crops |
| Bolting | onion, beetroot, lettuce, leek, spinach, fennel | spring cold snap; summer heat and drought | cold spell after sowing; day length | heat-treated sets, 'Boltardy', sow fennel/chicory after the solstice |
| Blossom end rot / splitting | tomato | summer | irregular watering | watering reminders through dry spells |
| Parsnip canker | parsnip | autumn–winter | — | 'Albion', 'Picador' |
| Frost | potato shoots, strawberry flowers, tender plants | Apr–May | forecast min ≤2 °C | "earth up / fleece tonight" |

Sources: https://www.rhs.org.uk/biodiversity/carrot-fly · https://www.rhs.org.uk/biodiversity/allium-leaf-miner · https://www.rhs.org.uk/biodiversity/leek-moth · https://rhs.org.uk/biodiversity/pea-moth · https://www.rhs.org.uk/biodiversity/snails · https://www.rhs.org.uk/disease/potato-and-tomato-blight · https://potatoes.ahdb.org.uk/development-and-implementation-of-a-new-national-warning-system-for-potato-late-blight-in-great-britain-hutton-criteria · https://www.rhs.org.uk/vegetables/onions/grow-your-own · https://www.rhs.org.uk/vegetables/beetroot/grow-your-own

---

## 7. Companion planting — evidence only

- **French marigold with tomatoes vs glasshouse whitefly** — supported. Newcastle University (PLOS ONE, 2019): limonene from marigolds repels whitefly; shown in greenhouse trials, works best planted from the start.
- **Undersowing/interplanting brassicas with clover or trefoil vs cabbage root fly** — supported. Warwick (Finch & Collier): 36% of flies laid beside cabbages in bare soil against 7% in clover; trefoil sown in calabrese modules cut egg-laying by up to 48%. Mechanism is visual ("inappropriate landings" on any green non-host — green card worked too), not scent. Undersown clover also competes with the crop.
- **Onions with carrots vs carrot fly** — weak and conditional. A 1984 UK study found reduced attack only while onions were young and leafy, vanishing once they bulbed; Finnish 7-year trials found only slightly less damage; 1940s trials found none. Mesh is far more reliable.
- **Sweetcorn in blocks** — a pollination requirement, not companionship (RHS).
- ‡ **Flowers for hoverflies/pollinators** (phacelia, calendula, poached egg plant) — plausible and harmless; RHS suggests leaving some poached egg plant to flower.
- **Folklore — do not encode as rules:** "carrots love tomatoes", basil improving tomato flavour, beans "hating" onions, fennel antagonism, and most love/hate charts. The OpenFarm rescue dataset's own README warns that its companion data is unvetted wiki content.

**Second look, 30 December 2026.** Lists of companions contradict each other, and many are about American pests (squash bugs, squash vine borers, tomato hornworms) that are not a problem here. So a pairing counts as known only if a trial or the RHS speaks for it, against something that there is in Britain. The owner asked for the traditional ones too, worded as such: those that British gardeners do name, against pests that there are here, are offered after the others, say that they are not proven, and count for little in where a crop goes. Abstracts and summaries were read, and not always the whole paper.

| Pairing | What there is | In the app |
|---|---|---|
| French marigold with greenhouse tomatoes | Newcastle, 2019: less whitefly if they are there from the start, little once it has built up. No more fruit. | Offered |
| French marigold with outdoor tomatoes | The RHS advises it against whitefly, thrips and aphids. No outdoor trial found. | Offered, as "may help" |
| Borage with strawberries | Sussex, 2020, in British gardens and allotments: 35% more fruits and 32% more weight. It has to flower with them. | Offered |
| Onions beside carrots | UK, 1984: fewer carrot flies while the onions were young, no fewer once they made bulbs. Finland, seven years: slightly less damage. | Settles which of two like beds is better. The mesh stays |
| French marigold by runner beans | One RHS page says it helps against aphids, another that gardeners do it in hope. | Can be picked, not offered |
| French marigold with carrots | UK, 1984: no effect. A Polish trial found some. | Left out |
| French marigold, nasturtium, sage or thyme with cabbages | A 1979 trial found no difference. A Polish one found fewer aphids and flea beetles with marigolds. | Left out |
| Nasturtium to draw blackfly off beans | Garden Organic says so. The RHS names nasturtiums by runner beans, but for the insects that they bring in. No trial found, and growers report blackfly on both. Thompson & Morgan name runner and French beans (search only, the page returned 403). | Offered for runner and climbing French beans, as tradition |
| Basil or summer savory with broad beans | Trials of 2002 to 2005: fewer black bean aphids. Basil is tender, and broad beans are nearly over by the time that it can go out. | Left out |
| Basil with tomatoes | No more yield in a garden trial. Gardeners' World lists it. | Offered, as tradition |
| Nasturtium with Brussels sprouts or kale | Gardeners' World: covers the ground and draws aphids away, but can swamp low plants, so not before the sprouts are 30 cm high. It feeds cabbage white caterpillars as well, and the 1979 trial speaks against it. | Left out |
| Calendula with courgettes | Gardeners' World says so of squash, beans and tomatoes: it brings in pollinators, and what eats pests. Courgettes, which are squash, are our reading. No trial found. | Offered, as tradition, if it flowers by early August |
| Borage with broad beans | Gardeners' World: hoverflies, whose larvae eat blackfly. No trial found. | Offered, as tradition, if it flowers by early June |
| Leeks beside carrots | Gardeners' World: against carrot fly and leek moth. No trial found. | Settles which of two like beds is better, as tradition. The mesh stays |
| Garlic with strawberries, sage with cabbages, mint with tomatoes | Named in British lists. Garlic goes in half a year before, sage and mint stay for years, and mint spreads. | Left out |
| Clover below cabbages, sweet alyssum with lettuce or cabbages | Clover puts off cabbage root fly but competes. Alyssum brings hoverflies, and flea beetles to cabbages. | Left out for now |

How many flowers go in is our own judgement, on the low side: about one marigold for three tomatoes and one borage for ten strawberries. The greenhouse trial had as many marigolds as tomatoes, and there they may have shaded them.

More sources: https://www.rhs.org.uk/advice/grow-your-own/features/companion-planting · https://doi.org/10.1111/een.12880 · https://www.gardenersworld.com/plants/companion-planting-combinations/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC6396911/ · https://link.springer.com/article/10.1007/s10340-006-0128-7 · https://link.springer.com/article/10.1007/s41348-023-00730-y

Recommendation: no companion matrix. A short table with a source for each (`src/data/tables/sharing.ts`).

Sources: https://www.ncl.ac.uk/press/articles/archive/2019/03/whiteflieslimonene · https://warwick.ac.uk/fac/sci/lifesci/wcc/research/croppests/pests/companionplanting · https://agris.fao.org/search/en/records/65deb2ea0f3e94b9e5d08c14 · https://journal.fi/afs/article/download/72420/34216

---

## 8. Fruit, perennials and trees

**Apple rootstocks (RHS; bush-trained size).**

| Rootstock | Height | Spread | Spacing | Notes |
|---|---|---|---|---|
| M27 extremely dwarfing | 1.2–1.8 m | 1.5 m | 1.2–1.5 m | permanent stake; fertile soil only |
| M9 dwarfing | 1.8–2.4 m | 2.7 m | 2.4–3 m | permanent stake |
| M26 | 2.4–3 m | 3.6 m | 2.4–3.6 m | |
| MM106 semi-dwarfing | 3–4 m | 4 m | 3.6 m | stake 5 years; "unsuitable for small gardens" |
| MM111 vigorous | 4–4.5 m | 4.5 m | 4.5 m | half-standards |
| M25 very vigorous | larger; RHS figure not retrieved | | | ‡ many allotment sites ban vigorous stocks |

‡ Pear: Quince C (dwarfing), Quince A (semi-vigorous). Plum: Pixy (dwarfing), St Julien A (semi-vigorous).

**Effect on neighbouring beds.** University of Florida extension: roots are commonly found out to **2–3× the dripline**, and most feeder roots are in the top ~45 cm. No RHS figure was found, and on dwarfing stocks the multiplier is probably nearer 1–1.5× ‡. Model each tree as (a) a canopy circle that casts seasonal shade (north side in the UK) and intercepts light rain, and (b) a root-competition zone of radius `k × canopy radius` with k defaulting to 1.5 (dwarf) to 2.5 (vigorous), user-adjustable. Beds overlapping the zone get a faster soil-moisture depletion rate and a "dry shade" suitability tag. RHS says established trees in the ground should not need watering — which means they take their water from the surrounding soil.

**Calendar basics (RHS unless ‡).** Apples/pears: winter-prune free-standing trees (‡ Nov–early Mar); summer-prune trained forms in late summer; feed only if cropping is poor (granular, early spring); mulch ≥5 cm; thin after the June drop, early July; remove all fruit in the year after planting. ‡ Plums and cherries: prune only in spring/summer (silver leaf). Strawberries: plant Aug–Sept (or spring), 35–40 cm × 75 cm, replace the bed every 3–4 years on a new site, peg runners in late summer, summer types crop for 2–3 weeks. ‡ Raspberries: cut autumn-fruiting canes to the ground in February; cut fruited summer canes after harvest. ‡ Blackcurrants: remove a third of old wood in winter. ‡ Gooseberries/redcurrants: winter prune plus June spur prune; sawfly from April. ‡ Rhubarb: do not pull in year 1, stop pulling in July, divide every ~5 years, 90 cm apart. ‡ Asparagus: plant crowns Mar–Apr, no cutting for 2 years, cut mid-April to 21 June, 20-year bed.

Sources: https://www.rhs.org.uk/fruit/fruit-trees/rootstocks · https://www.rhs.org.uk/fruit/apples/grow-your-own · https://www.rhs.org.uk/fruit/strawberries/grow-your-own · https://hort.ifas.ufl.edu/woody/root-growth-lateral4.shtml

---

## 9. Open data sources and licences

| Source | Status | Licence | Verdict |
|---|---|---|---|
| OpenFarm | servers shut 21 Apr 2025; GitHub repo archived 22 Apr 2025 | data widely described as CC0 (not restated on FarmBot's sunset page) | dead upstream |
| openfarm-crops-rescue | 340 records recovered from the Wayback Machine; binomial 305, sowing method 282, row spacing 245, spread 222, height 268 | CC0 1.0 | useful for bootstrapping names and rough spacing; no UK timing |
| Growstuff | community site; ~370 crops (2014 figure) | CC-BY-SA (2014 sources; current terms not checked) | crowd-sourced, no curated calendars; share-alike |
| Permapeople | API in beta, on request | "CC-SA", non-commercial, derived from PFAF (Reddit comment by the project; unverified) | skip |
| Trefle | live; free 60 req/min; "beta" | data CC-BY-4.0, code AGPL-3.0 | botanical taxonomy, not cultivation; skip |
| Perenual | not verified this session | ‡ commercial API with a limited free tier | skip |
| USDA PLANTS | ‡ public domain | ‡ | US-centric; no UK calendars |
| Wikidata | ‡ CC0 | ‡ | good for taxon IDs, common names, images via Commons |
| RHS / seed merchants | authoritative | copyright | read and cite; store our own numbers and wording, link out — never copy text or tables |

No open, machine-readable UK sowing calendar was found.

**Recommendation: hand-curate.** About 100 crops × 40 fields is a few days' work and is the core of the product. Facts such as "15 cm apart" are not copyrightable; expression and compiled tables are, so write every record in our own words with a `sources[]` list of URLs. Ship it as versioned JSON/YAML in the repo, schema-validated in CI, with all timing stored as frost-relative offsets. Optionally import OpenFarm-rescue (CC0) for long-tail crops, marked `quality: unreviewed`.

Sources: https://farm.bot/blogs/news/sunsetting-openfarm · https://github.com/openfarmcc/OpenFarm · https://github.com/thefullnacho/openfarm-crops-rescue · https://trefle.io/about · https://www.shareable.net/growstuff-uses-open-data-to-help-local-gardeners/ · https://cs.liberapay.com/permapeople.org

---

## 10. Crop schema, seed list and worked records

### 10.1 Schema

```
Crop
  id, common_name, aliases[], binomial, wikidata_id
  family (botanical), rotation_group (brassica|legume|allium|solanaceae|umbellifer|
          chenopod|cucurbit|flexible|perennial|green_manure)
  lifecycle (annual|biennial|perennial), category (veg|herb|fruit|green_manure|flower)
  hardiness (hardy|half_hardy|tender), frost_tolerance_c, overwinters (bool)
  methods[]                      # one crop, several ways to grow it
    method (indoor_sow|direct_sow|plant_sets|plant_tubers|plant_crowns|bare_root)
    anchor (last_frost|first_frost|fixed_date)
    sow_window_weeks [from, to]  # relative to the anchor; negative = before
    plant_out_weeks [from, to]
    weeks_sow_to_transplant, harden_off_days
    min_soil_temp_c, opt_germ_temp_c [lo, hi], max_germ_temp_c, germ_days [lo, hi]
    last_sow (weeks before first frost, or a fixed date)
  days_to_maturity [lo, hi], maturity_counted_from (sow|transplant)
  harvest_duration_days, harvest_style (once|pick_over|cut_and_come_again|store)
  spacing_cm {in_row, between_row, equidistant, plants_per_station}
  depth_cm, mature_height_cm, mature_spread_cm, needs_support, yield_note
  sun (full|part), water_need (low|med|high), water_critical_stages[], kc (coefficient)
  feed_need (light|moderate|heavy), manure_tolerance (wants|ok|avoid_fresh), ph_range
  succession {interval_days, basis (cut_once|pick_over), max_sowings}
  good_predecessors[], good_successors[], avoid_after[]
  problems[] {problem_id, severity}, protections[] {type, from, to}
  companions_evidence[] {crop, effect, evidence_level, source}
  tasks[] {name, offset, anchor_event}   # earth up, pinch out, stake, thin
  storage, notes, sources[] (URLs), quality (reviewed|unreviewed)
Variety
  crop_id, name, type (e.g. first_early, cordon, softneck), days_to_maturity,
  overrides{...}, resistances[], agm (bool), supplier_notes
Problem
  id, name, kind (pest|disease|disorder), affected_families[], active_months[],
  weather_trigger (rule), prevention[], soil_persistence_years, sources[]
```

### 10.2 Seed list (103 crops)

- **Brassicaceae (16):** white/summer cabbage, savoy, spring cabbage, red cabbage, Brussels sprouts, kale, cavolo nero, calabrese, purple sprouting broccoli, cauliflower, kohlrabi, swede, turnip, radish, rocket, pak choi/mizuna.
- **Fabaceae (6):** broad bean, pea, mangetout/sugar snap, runner bean, climbing French bean, dwarf French bean.
- **Amaryllidaceae (7):** onion (sets), onion (seed), shallot, garlic, leek, spring onion, chives.
- **Solanaceae (8):** potato first early, second early, maincrop; tomato outdoor, tomato greenhouse; chilli, sweet pepper, aubergine.
- **Apiaceae (9):** carrot, parsnip, celeriac, celery, Florence fennel, parsley, coriander, dill, chervil.
- **Amaranthaceae (4):** beetroot, chard, perpetual spinach, true spinach.
- **Cucurbitaceae (6):** courgette, marrow, winter squash, pumpkin, outdoor cucumber, greenhouse cucumber.
- **Asteraceae (6):** lettuce (hearting), lettuce (loose-leaf), endive, chicory/radicchio, Jerusalem artichoke, globe artichoke.
- **Poaceae (1):** sweetcorn. **Others (3):** lamb's lettuce, winter purslane (claytonia), New Zealand spinach.
- **Perennial veg (2):** asparagus, rhubarb.
- **Herbs (6):** basil, mint, thyme, sage, rosemary, oregano.
- **Fruit (12):** apple, pear, plum, cherry, strawberry, summer raspberry, autumn raspberry, blackcurrant, redcurrant, gooseberry, blackberry/hybrid berry, blueberry.
- **Green manures (8):** phacelia, mustard, grazing rye, winter field bean, winter tares, crimson clover, red clover, buckwheat.
- **Cut flowers / beneficials (9):** sweet pea, dahlia, sunflower, cosmos, calendula, French marigold, nasturtium, cornflower, zinnia.

### 10.3 Worked records

Offsets are weeks relative to **safe last frost (LF)** or **first frost (FF)**; negative = before. Month hints assume LF ≈ mid-May and FF ≈ mid-Oct (Dowding's Somerset; shift per site). Spacing is in-row × between-row. Windows, spacing, harvest and problems are from the RHS page cited unless marked ‡; offsets are our conversion of RHS/Dowding month statements.

| | Tomato (outdoor) | Potato (first early) | Broad bean | Garlic | Leek |
|---|---|---|---|---|---|
| Family / rotation | Solanaceae / solanaceae | Solanaceae / solanaceae | Fabaceae / legume | Amaryllidaceae / allium | Amaryllidaceae / allium |
| Hardiness | tender | half-hardy foliage | hardy | hardy; needs 1–2 months at 0–10 °C | hardy |
| Sow indoors | LF −8 to −6 (late Mar–early Apr), 18 °C | chit LF −14 to −8, 4–6 weeks | LF −13 to −9 (from Feb) | — | LF −13 to −5 (Feb–Apr) |
| Direct sow / plant | — | plant tubers LF −7 (late Mar), 15 cm deep | Mar–early May; or Oct–Nov (FF +1 to +5) | cloves mid-autumn–early winter (FF 0 to +8); some Feb–Mar | Mar–Apr seedbed |
| Plant out | LF +1 to +3, once reliably above 16 °C | — | LF −8 to −4 | — | at ~8 weeks, pencil thick; Jun–Jul |
| Harden off | 14–21 d | — | 7 d‡ | — | 7 d‡ |
| Spacing cm | 45–60 × 75‡ | 30 × 60 | 15–23 × 45; double rows 23 apart, 60 between pairs | 15 × 30 | 15–20 × 30; 15 cm deep hole |
| Days to maturity | 60–85 from transplant‡ | 84+ (12 weeks) | 90–110 spring‡; ~28 weeks autumn‡ | ~240‡ | ~180 |
| Harvest | midsummer–Oct | Jun–Jul | late spring–late summer | late spring–early summer (autumn-planted) | late summer–spring |
| Min soil temp | n/a (indoors 18 °C) | ~7 °C‡ | ~5 °C‡ | n/a | 7 °C‡ |
| Water | high; even moisture during fruiting | med; critical at tuber formation, just before flowering | low; soak at flowering and 2 weeks later | low; dry off before harvest‡ | med |
| Feed | heavy; high-potash fortnightly once fruit swells | heavy; likes manure | light; fixes N | light–moderate | moderate–heavy |
| Problems | blight, blossom end rot, splitting | frost on shoots, blight (earlies mostly escape), slugs, scab, PCN | blackfly, chocolate spot, rust, mice, pea & bean weevil | rust, white rot, leaf miner, non-division without cold | leek moth, allium leaf miner, rust, bolting, white rot |
| Succession | none | stagger with second earlies | autumn + Feb + Apr sowings | none | early + late varieties |
| Before / after | after brassicas‡ / follow with garlic or green manure | after brassicas / follow with leeks, kale, PSB, French beans | after squash or potatoes / follow with brassicas | after potatoes, squash / follow with carrots, beetroot, lettuce | after early potatoes, broad beans / follow with legumes |
| Varieties | 'Crimson Crush'‡, 'Mountain Magic'‡ (blight-resistant), 'Gardener's Delight'‡, 'Shirley' | 'Red Duke of York', 'Maris Bard', 'Casablanca', 'Sharpe's Express' | 'Aquadulce Claudia', 'The Sutton', 'Witkiem Manita', 'Dreadnought' | 'Solent Wight', 'Germidour', 'Cristo', 'Arno' | 'Oarsman', 'Porvite', 'Krypton', 'Stamford' |

| | Carrot | Lettuce | Courgette | Runner bean | Purple sprouting broccoli |
|---|---|---|---|---|---|
| Family / rotation | Apiaceae / umbellifer | Asteraceae / flexible | Cucurbitaceae / flexible | Fabaceae / legume | Brassicaceae / brassica |
| Hardiness | hardy | hardy–half-hardy | tender | tender | hardy, overwinters |
| Sow indoors | — (no transplanting) | from early Feb | LF −4 to −2 (mid-Apr–early May), 18–21 °C | LF −4 to −1 (mid-Apr–May), >12 °C | Apr–Jun (Dowding: June), 2 seeds/module |
| Direct sow | Apr–early Jul (Dowding: to mid-July); Feb–Mar under cloches | late Mar–late Jul; early Aug; Sept–Oct winter types | late May–early Jun (LF +1 to +3) | after frost, soil 12 °C: mid-May south, early Jun north | Apr–Jul seedbed |
| Plant out | — | ~4 weeks from sowing | LF +1 to +3 | late May–early Jun | 10–15 cm tall; Jun–Aug |
| Harden off | — | 7 d‡ | 10–14 d | 10–14 d | 7 d‡ |
| Spacing cm | thin to 5–7.5 × 15–30 | 30 hearting / 15 loose-leaf × 30‡ | 90 × 90 | 15–20‡ per cane; double rows 45–60 apart‡; dwarf 30 | 60–80 each way |
| Days to maturity | 84–112 (baby 28–42) | 28–42 loose-leaf; 70–98 hearting | 50–65 from sowing‡ | 80–90 from sowing‡ | 120–300 (4–10 months) |
| Harvest | Jun–winter | May–Nov+ | Jul–first frost; 3–4 fruit/week | midsummer for 8+ weeks; pick every 2–3 days | Jan–Apr‡ (RHS: up to 2 months) |
| Min soil temp | 7 °C | ~5 °C‡; fails in high heat | 12–13 °C‡ outdoors | 12 °C | 7 °C‡ |
| Water | med; water after 14 dry days | high at every stage | high while fruiting; water the base | high; constant moisture from flowering | med; water in well |
| Feed | light; avoid fresh manure | light–moderate | heavy; likes manure | moderate; compost trench‡ | heavy; firm, limed soil, pH 6.5–7.5‡ |
| Problems | carrot fly, forking, slugs on seedlings | slugs, bolting, aphids, downy mildew | slugs, powdery mildew, poor early pollination | slugs, blackfly, poor set in heat/dry, halo blight | pigeons, cabbage whites, clubroot, whitefly‡, wind rock |
| Succession | 21–28 d | 14 d hearting; 4–5 sowings/yr leaf (Dowding) | optional 2nd sowing in June‡ | optional 2nd sowing late June‡ | early + late varieties |
| Before / after | after alliums or potatoes / follow with garlic, broad beans | anywhere; catch crop | after overwintered brassicas / follow with garlic, field beans | after brassicas / follow with brassicas | after early potatoes, broad beans, peas / follow with squash, sweetcorn, potatoes |
| Varieties | 'Flyaway', 'Sweet Candle', 'Adelaide', 'Nantes 2'‡, 'Autumn King 2'‡ | 'Little Gem', 'Lobjoits Green Cos', 'Salad Bowl', 'Winter Density', 'Navara' | 'Defender', 'Parador', 'Tuscany', 'El Greco' | 'White Lady', 'Firelight', 'Moonlight', 'Enorma', 'Scarlet Emperor'‡ | 'Claret', 'Cardinal', 'Red Admiral', 'Mendocino', 'Rudolph'‡ (early) |

| | Onion (sets) | Beetroot | Sweetcorn | Parsnip | Strawberry |
|---|---|---|---|---|---|
| Family / rotation | Amaryllidaceae / allium | Amaranthaceae / chenopod (RHS "roots") | Poaceae / flexible | Apiaceae / umbellifer | Rosaceae / perennial, 3–4 yr bed |
| Hardiness | hardy | fairly hardy; cold spells cause bolting | tender | hardy; frost sweetens | hardy; flowers frost-tender |
| Sow indoors | — | modules from Mar (Dowding), 3–4 seeds | LF −4 to −2 (mid–late spring), 18–21 °C | never (taproot) | — |
| Direct sow / plant | sets early–mid spring (LF −8 to −4); overwintering sets in autumn (FF −3 to +2‡) | late Mar/Apr–Jul, soil ≥7 °C | southern light soils only, soil >10 °C | Mar–early May, best at ~12 °C; germination 14–30 d | plant Aug–Sept, or spring; cold-stored runners spring–early summer |
| Plant out | — | ~4 weeks from sowing | LF +1 to +3, 8–15 cm tall | — | — |
| Harden off | — | 7 d‡ | 10–14 d | — | — |
| Spacing cm | 10–15 × 20–30 | 10 × 30; clumps 15+ | 34–45 each way, **in a block** | 15 × 30 | 35–40 × 75 |
| Days to maturity | 140–170‡ | 50–60 (40 min) | 80–110 from sowing‡ | 150–200‡ | fruit the summer after planting |
| Harvest | Jul–Sept (spring sets); Jun–Jul (autumn sets) | Jun–Oct | Aug–Sept; silks brown, milky kernel | late summer–winter; lift some in Nov | early summer; 2–3 weeks (summer types); perpetuals to early autumn |
| Min soil temp | ~5–7 °C‡ | 7 °C | 10 °C | 7 °C min‡, 12 °C ideal | n/a |
| Water | low–med; stop once bulbs swell‡ | med; uneven watering splits, drought makes woody | high at flowering and cob swell | low–med; even moisture prevents splitting | med–high from flowering to fruit; water in the morning, off the crown |
| Feed | light–moderate | light–moderate | heavy | light; avoid fresh manure | light; high-potash in spring if cropping poorly |
| Problems | bolting, white rot, downy mildew, leaf miner, birds pulling sets, neck rot | bolting, leaf miner, birds on seedlings‡ | poor pollination, badgers/rats/birds, wind rock, late frost | canker, carrot fly, poor germination | grey mould, slugs, birds, frost on flowers, vine weevil, verticillium |
| Succession | spring + autumn sets | 21–28 d to mid-July | 2 sowings 2–3 weeks apart‡ | none | early / mid / late / perpetual varieties |
| Before / after | after potatoes or brassicas / follow with lettuce, carrots, fennel | anywhere; ideal second crop after broad beans, garlic | after overwintered crops / follow with garlic, broad beans | after potatoes or brassicas / follow with legumes | new site each time; avoid after potatoes/tomatoes (verticillium‡) |
| Varieties | 'Sturon', 'Centurion', 'Red Baron', 'Hercules', 'Rumba'; autumn: 'Radar'‡, 'Senshyu'‡ | 'Boltardy', 'Pablo', 'Wodan', 'Chioggia', 'Cheltenham Green Top' | 'Swift'‡, 'Lark'‡, 'Earlibird'‡ | 'Gladiator', 'Albion', 'Picador', 'Tender and True'‡ | 'Honeoye', 'Cambridge Favourite', 'Florence', 'Symphony', 'Finesse' |

RHS crop sources: https://www.rhs.org.uk/vegetables/tomatoes/grow-your-own · https://www.rhs.org.uk/vegetables/potatoes/grow-your-own · https://www.rhs.org.uk/vegetables/broad-beans/grow-your-own · https://www.rhs.org.uk/vegetables/garlic/grow-your-own · https://www.rhs.org.uk/vegetables/leeks/grow-your-own · https://www.rhs.org.uk/vegetables/carrots/grow-your-own · https://www.rhs.org.uk/vegetables/lettuce/grow-your-own · https://www.rhs.org.uk/vegetables/courgettes/grow-your-own · https://www.rhs.org.uk/vegetables/runner-beans/grow-your-own · https://www.rhs.org.uk/vegetables/broccoli/grow-your-own · https://www.rhs.org.uk/vegetables/onions/grow-your-own · https://www.rhs.org.uk/vegetables/beetroot/grow-your-own · https://www.rhs.org.uk/vegetables/sweetcorn/grow-your-own · https://www.rhs.org.uk/vegetables/parsnips/grow-your-own · https://www.rhs.org.uk/fruit/strawberries/grow-your-own · https://www.rhs.org.uk/vegetables/watering

---

## 11. Implications for our design

1. **Relative-time engine.** Store every window as an offset from an anchor (safe last frost, first frost, or a fixed date for day-length-driven crops such as garlic and solstice-sensitive fennel/chicory). Resolve to real dates per site and re-resolve when the frost estimate or forecast changes. Spring windows shift later with a later frost; post-solstice windows shift earlier.
2. **Two frost dates plus live gates.** Keep median and safe last frost, and first frost, derived from local temperature history. Gate individual tasks on forecast and soil temperature: "runner beans: soil 9 °C, wait" and "frost Thursday — fleece the potatoes".
3. **Plantings, not crops, are the unit.** A planting = crop + variety + method + bed area + dates, generating a task chain (sow, prick out, start hardening 14 days before plant-out, plant out, protect, harvest from/until, clear). Every date is user-overridable and actuals replace estimates.
4. **Succession as a first-class feature.** "Repeat every N days" for interval crops with automatic last-sow cut-off; a gap finder per bed that proposes follow-on crops and back-schedules the module sowing 4–6 weeks before the bed clears.
5. **Rotation as history-based warnings.** Years since each family per bed, with per-family and per-disease thresholds. Optional RHS 3/4-year templates. Perennials and flexible crops exempt. Mustard counts as a brassica.
6. **Bed condition log.** Amendments (manure, compost, lime, green manure) as dated events driving rules: no lime within ~3 months of manure, no carrots/parsnips on fresh manure, lime before brassicas, pH test validity.
7. **Weather-driven problem alerts.** Hutton Criteria computed from hourly temperature and humidity forecasts for potato/tomato plantings; calendar windows for carrot fly, allium leaf miner, leek moth and pea moth translated into "cover now / safe to uncover" prompts tied to what is actually planted.
8. **Spacing engine.** Row and block modes, plants-per-bed calculation, multisown stations, mature-spread circles on the map, per-planting override.
9. **Trees as map objects with influence zones.** Canopy shade plus a root-competition radius (default 1.5–2.5× canopy radius, adjustable) feeding the watering model as a higher depletion rate for overlapping beds; rootstock drives default size.
10. **Hand-curated, cited dataset.** Around 100 crops in versioned, schema-validated files with `sources[]` and a `quality` flag; our own wording and numbers; link out to RHS pages rather than copying. Variety records override crop defaults (earliness, resistance, type).
11. **Evidence-rated advice.** Companion tips limited to the supported cases of §7; everything else omitted rather than shown as fact.
12. **Review debt.** Every ‡ value above, the regional frost dates, and Garden Organic / National Allotment Society guidance still need checking by a human or a later research pass before they are presented to the user as authoritative.
