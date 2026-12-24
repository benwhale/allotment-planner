# 06: App review mining (what real users praise, complain about and ask for)

Research date: 23 Dec 2026. This pass follows `01-existing-tools-and-pain-points.md`, which could not reach review text. This time the text was fetched and read: **15,192 unique store reviews across 62 apps**, of which **10,489 are for garden and veg planning, sowing-calendar and garden-journal apps** and 4,703 are for houseplant and watering-reminder apps (used only for the watering and reminder themes).

## 1. Method

### 1.1 Sources that worked

| Source | How | Limits |
|---|---|---|
| Apple App Store | Public RSS JSON (`itunes.apple.com/{cc}/rss/customerreviews/page=N/id=APP/sortby=mostrecent` and `mosthelpful`), pages 1 to 10, for the GB, US, AU, CA, IE and NZ stores. App ids found with the iTunes search API. | Apple serves at most 500 reviews per country per sort order, so big apps are a sample. 6,367 unique reviews. |
| Google Play | The review endpoint the Play web page itself calls (`batchexecute`, `UsvDTd`), English, newest then most relevant, paged until exhausted or about 1,500 per sort. Package ids found by scraping Play search result pages. | Play does not expose the reviewer's country, so these are labelled "Google Play, English". 8,825 unique reviews. |

Reviews were de-duplicated by store review id. Dates run from June 2009 to 20 Dec 2026; 5,858 of the 10,489 garden-app reviews are from 2023 or later. Star spread of the garden-app set: 1 star 1,973; 2 stars 691; 3 stars 929; 4 stars 1,479; 5 stars 5,417. Only 941 reviews come from the GB App Store (609 in the garden-app set), so the evidence is mostly from US gardeners; where a UK reviewer said something specific it is called out.

### 1.2 Analysis

1. A script tagged every review against about 45 keyword themes and flagged sentences containing asking or complaining language ("wish", "would be great", "please add", "missing", "can't", "no way to", "should", and so on).
2. For each theme I read a sample of the flagged sentences (roughly 1,000 extracts in total), then read the full text of about 120 of the richest reviews, plus most reviews of the small UK-oriented planners.
3. Counts below are **keyword counts over the 10,489 garden-app reviews**, given as "mentions / of which the same sentence contains asking or complaining language". They are approximate: a regex both over-counts (for example "tree" in an ornamental-plant review) and under-counts (people phrase things in ways no pattern catches). Treat them as a ranking, not a measurement.
4. Every quotation in this document was checked by script to be an exact substring of a fetched review. Typos are the reviewers' own. No usernames are kept.

### 1.3 What could not be accessed (stated plainly)

- **GrowVeg Garden Planner, the Old Farmer's Almanac planner and Garden Plan Pro**: no store listing was found in the GB or US App Store or on Play (they are web products now; the old iPad app id returned nothing). There is therefore **no first-hand GrowVeg review text** here, only what users of other apps say about it. "Veggie Garden Planner" in the tables below is a different, independent app (Android package from Bento Software), not GrowVeg.
- **Trustpilot** (growveg.com, vegplotter.com, seedtime.us, fryd.app): every request was answered with an AWS WAF "Verifying your connection" challenge (HTTP 403). Not retried with any bypass.
- **Review mirrors** (JustUseApp, AppBrain): HTTP 403. AppFollow and Sensor Tower public pages were not attempted after that.
- **Candide, GardenTags, Vera (Bloomscape), Tend, Waterbug, Moon & Garden, Hortisketch / Garden Manager**: no current store listing found under those names (several are discontinued or web-only). Lunar apps are covered instead by Moon Gardening Deluxe, Biodynamic Gardening Calendar and Gardener's Lunar Calendar; watering reminders by Planta, Gardenia, Plant Daddy and two "Plant Watering Reminder" apps.
- **Seed to Spoon and Burpee Garden Time Planner on Android**: package not found from a UK or US Play search, so both are App Store only here. **Smart Gardener on iOS** has a listing but no review text.
- **Small UK apps have very few reviews**: VegPlotter 26, Vercro 4, VegLog 13, myPatch 0, Fork Handles 0, SeedTin 5, GrowMore CookMore 13. Their evidence is thin by nature.
- Reddit and most of the UK allotment forums remain uncovered (see document 01). Document 07 read one forum.

### 1.4 Reviews fetched per app

| App | App Store GB | App Store US | App Store AU, CA, IE, NZ | Google Play (English) | Total |
|---|---|---|---|---|---|
| Planta (houseplant or watering set) | 308 | 952 | 516 | 2416 | 4192 |
| Planter | 19 | 670 | 115 | 1616 | 2420 |
| RHS Grow | 352 | 0 | 0 | 1102 | 1454 |
| GrowIt | 28 | 444 | 54 | 459 | 985 |
| Seedtime | 0 | 273 | 14 | 512 | 799 |
| Sowing Calendar (GVK) | 0 | 0 | 0 | 799 | 799 |
| Seed to Spoon | 0 | 572 | 37 | 0 | 609 |
| Gardroid | 0 | 0 | 0 | 571 | 571 |
| Veggie Garden Planner | 15 | 309 | 77 | 97 | 498 |
| Gardenate | 7 | 26 | 183 | 212 | 428 |
| Gardenize | 16 | 89 | 31 | 287 | 423 |
| Gardenia (houseplant or watering set) | 16 | 250 | 77 | 0 | 343 |
| Urban Garden MacetoHuerto | 0 | 0 | 0 | 308 | 308 |
| Burpee Garden Time Planner | 0 | 273 | 0 | 0 | 273 |
| Farm Your Yard | 0 | 113 | 0 | 0 | 113 |
| Fryd | 6 | 4 | 4 | 83 | 97 |
| Moon Gardening Deluxe | 7 | 60 | 16 | 0 | 83 |
| IRIS Garden Companion | 79 | 0 | 0 | 0 | 79 |
| Plant Daddy (houseplant or watering set) | 4 | 37 | 22 | 0 | 63 |
| Biodynamic Gardening Calendar | 7 | 5 | 4 | 41 | 57 |
| Plant Diary (houseplant or watering set) | 0 | 0 | 0 | 56 | 56 |
| iGarden USA | 3 | 42 | 2 | 0 | 47 |
| Smart Gardener | 0 | 0 | 0 | 47 | 47 |
| Gardener's Lunar Calendar | 0 | 0 | 0 | 42 | 42 |
| Garden Planner Pro | 0 | 33 | 2 | 0 | 35 |
| Croppa | 0 | 2 | 10 | 14 | 26 |
| VegPlotter | 4 | 3 | 0 | 19 | 26 |
| Plant Watering Reminder (houseplant or watering set) | 4 | 15 | 6 | 0 | 25 |
| Leaftide | 2 | 2 | 2 | 18 | 24 |
| Garden Planner & Calendar (Caynax) | 0 | 0 | 0 | 24 | 24 |
| Plantis (houseplant or watering set) | 0 | 0 | 0 | 24 | 24 |
| Seed and Spade | 2 | 13 | 4 | 0 | 19 |
| PlantPal | 16 | 0 | 0 | 0 | 16 |
| Garden Diary | 0 | 0 | 0 | 16 | 16 |
| Mr Fothergills Planting Guide | 12 | 0 | 3 | 0 | 15 |
| GardenMap | 1 | 0 | 0 | 14 | 15 |
| GrowNotes | 0 | 11 | 3 | 0 | 14 |
| VegLog | 5 | 8 | 0 | 0 | 13 |
| GrowMore CookMore | 4 | 0 | 0 | 9 | 13 |
| Gardenstead | 0 | 0 | 0 | 13 | 13 |
| She Grows Veg | 9 | 0 | 0 | 0 | 9 |
| Percy | 0 | 8 | 0 | 0 | 8 |
| Gaia | 2 | 6 | 0 | 0 | 8 |
| Grow To Eat | 0 | 0 | 0 | 7 | 7 |
| Growstead | 0 | 3 | 0 | 3 | 6 |
| Tinby | 0 | 5 | 1 | 0 | 6 |
| Seed Keep | 0 | 5 | 0 | 0 | 5 |
| Garden Planner+ | 1 | 3 | 1 | 0 | 5 |
| Garden Savvy | 0 | 5 | 0 | 0 | 5 |
| SeedTin | 5 | 0 | 0 | 0 | 5 |
| Vercro | 4 | 0 | 0 | 0 | 4 |
| MyGarden | 0 | 0 | 0 | 3 | 3 |
| Grow and Eat It | 0 | 0 | 0 | 3 | 3 |
| My Garden Planner & Journal | 1 | 0 | 1 | 0 | 2 |
| Grow My Veg | 2 | 0 | 0 | 0 | 2 |
| GardenPlan | 0 | 0 | 0 | 2 | 2 |
| My Allotment | 0 | 0 | 0 | 2 | 2 |
| My Garden Calendar | 0 | 0 | 0 | 2 | 2 |
| BioGarden365 | 0 | 0 | 0 | 1 | 1 |
| GardenMind | 0 | 0 | 0 | 1 | 1 |
| SeedBox | 0 | 0 | 0 | 1 | 1 |
| Permaplans | 0 | 0 | 0 | 1 | 1 |
| **All** | 941 | 4241 | 1185 | 8825 | 15192 |

## 2. Themes, ranked by how often they come up

Counts are "reviews mentioning / with asking or complaining language", garden-app set (n = 10,489). Attribution is: app, store and country, date, stars.

### 2.1 The plant I grow is not there, and I can't record my variety (783 / 548)

The single most common request. People want a bigger list, but more precisely they want to add their own crop and to name the exact variety, and they resent re-typing data from a seed packet.

- “no room to track the variety/cultivar. (I have 10.)” (GrowIt, App Store US, 2025-06-01, 2 stars)
- “I have about 10 tomato varieties, and it's essential that I record the unique history of each variety.” (Gardroid, Google Play English, 2023-03-21, 3 stars)
- “I need a way to distinguish between multiple varieties of the same species in the same bed” (Fryd, Google Play English, 2025-02-26, 2 stars)
- “It would be better if there was a custom option to add your own plant to the list and then can be placed on the plan.” (Seed and Spade, App Store GB, 2023-10-20, 2 stars)
- “It's tedious having to look up the info to add it to the plant list.” (Planter, Google Play English, 2023-04-05, 3 stars)
- Praise when it works: “keep track of which varieties perform best in your garden” (Planter, App Store US, 2021-08-12, 4 stars)

### 2.2 Price, paywalls and subscriptions (1,370 / 504)

The loudest complaint overall and the main driver of 1 star reviews, but not a requirement for a personal tool. Two things are worth keeping: one-off purchase and "no forced sign-up" are praised by name, and losing access to your own records is treated as a betrayal (see 2.9).

- “it is a one time payment of a few dollars and not a pay by month/year subscription” (Gardenate, App Store AU, 2026-02-18, 5 stars)
- “Nice to have an app that I’m not forced to sign up for a free trial.” (Planter, App Store US, 2026-09-20, 5 stars)
- “Big Tech's love of subscriptions is destroying decent offline apps.” (Planter, Google Play English, 2024-05-01, 1 star)

### 2.3 Reminders and tasks: wanted, but only if specific and true (879 / 386)

People love a short list of what to do now. They complain when reminders are generic, cannot be skipped or moved, ignore the weather, or arrive for things that are not relevant.

- “The daily/ weekly task sets are a godsend.” (Leaftide, App Store CA, 2026-10-29, 5 stars)
- “wish notifications were specific to tasks, rather than just a generic daily reminder to check for them” (Seedtime, Google Play English, 2026-01-30, 4 stars)
- “Inability to delete overdue tasks is quite silly.” (Seedtime, App Store US, 2025-03-08, 3 stars)
- “Or at least be able to say to a tip not relevant so doesn’t show again.” (RHS Grow, App Store GB, 2024-04-14, 4 stars)
- “(fertilize the cabbage in December?)” (GrowIt, App Store US, 2025-12-26, 1 star)
- “Can't show what needs to be done next, print, export to a calendar, nor when to harvest” (Planter, Google Play English, 2024-04-04, 3 stars)
- “had to turn notifications off as I’ve had the same ad for feed about 20 times in the last hour!” (She Grows Veg, App Store GB, 2026-06-22, 2 stars)

### 2.4 Bugs, crashes, slowness and login trouble (749 / 358)

Second biggest source of low ratings. The map editor on a phone is the usual culprit.

- “probably one of the best allotment planners I’ve used but unfortunately it crashes all the time” (VegPlotter, App Store GB, 2026-04-12, 2 stars)
- “You will be tapping on spaces in your garden until the end of time” (VegPlotter, App Store US, 2025-06-10, 1 star)
- “I want to resize a shed but it constantly resizes the garden bed” (Fryd, Google Play English, 2026-10-23, 2 stars)
- “when zooming or scrolling through the plot you end up accidentally moving the plants around” (Veggie Garden Planner, App Store US, 2020-05-05, 1 star)

### 2.5 Dates are wrong for where I live (542 / 283; frost dates 100 / 40)

US zones and ZIP codes, wrong hemisphere, no way to correct a frost date, and one calendar for every microclimate. UK reviewers are blunt.

- “the planting times and suggestions for me in a cold damp corner of northern England are ridiculous” (GrowIt, App Store GB, 2024-08-03, 1 star)
- “app is giving me planting-Harvesting dates for Australia, who's seasons are the complete opposite of mine in the UK” (GrowIt, Google Play English, 2025-03-29, 1 star)
- “Also, this app is USA centric.” (Veggie Garden Planner, App Store GB, 2022-01-27, 4 stars)
- “got the frost date wrong for my zip code (3 weeks before farmers almanac date) but there is no way to change it” (Garden Planner Pro, App Store US, 2022-02-23, 3 stars)
- “being able to enter your own known local frost date is excellent” (Gardroid, Google Play English, 2019-05-15, 4 stars)
- “some localisation of the plant names (aubergine instead of eggplant)” (Gardroid, Google Play English, 2016-03-27, 4 stars)

### 2.6 A calendar of my own crops, with every stage on it (658 / 237; harvest dates 156 / 73; germination 104 / 53)

Users want sow indoors, pot on, harden off, plant out, expected germination and expected harvest as separate dated stages, for the crops they actually grow, shown as a calendar or timeline. Then they want to record what really happened and have the rest move.

- “there is no differentiation between sowing and transplanting on the calender for each plant, just a planting date” (Gardenate, Google Play English, 2019-09-05, 3 stars)
- “Needs to differentiate in the list of "my garden" between sow in garden, transplanted and in trays.” (Gardenate, Google Play English, 2024-01-28, 4 stars)
- “does not have a note for when you start hardening off and then full transplant outside” (Seed to Spoon, App Store US, 2021-05-16, 4 stars)
- “when to expect seeds to sprout, expected harvest dates and all the events between” (Seed to Spoon, App Store US, 2021-04-25, 4 stars)
- “I wanted the calendar to show me what was available in my seeds/plant list.” (Gardenate, Google Play English, 2022-10-20, 4 stars)
- “Wish it was a little more visual with planning timelines like a Gantt chart.” (Seed to Spoon, App Store US, 2019-04-08, 5 stars)
- Praise: “I love being able to see the harvest times ahead on my calendar” (Seedtime, Google Play English, 2025-07-12, 5 stars)

### 2.7 The plan should follow reality: observations, late crops, adjusted harvest

Fewer reviews, but the most specific and the closest to our R25 to R27. People ask to mark germination, to be warned when something is overdue, to say "not ready yet", and for forecasts to learn from what actually happened.

- “a warning if things haven’t been marked sprouted in the expected time frame” (Seed to Spoon, App Store US, 2021-02-06, 4 stars)
- “easier to see which is overdue to sprout, and when I need to keep a closer eye on the plants to harvest” (Seed to Spoon, App Store US, 2020-06-06, 3 stars)
- “days since planted would be really handy so i can see if my seeds should he germinating now without having to work it out” (Gardroid, Google Play English, 2017-03-21, 5 stars)
- “It’s frustrating that I’m being told to harvest things now” and “it would be nice if I could input stuff like when we actually harvest so the algorithm can adjust” (Farm Your Yard, App Store US, 2023-05-29, 4 stars)
- “let me press a button that says it is not ready to harvest. A snooze button would be great.” (Gardroid, Google Play English, 2019-10-30, 3 stars)
- “is it possible to have a harvest been date and a harvest end date” (Gardenate, Google Play English, 2014-04-02, 4 stars)
- “adjust the estimated sprout date and harvest date based on my exact variation of seed” (Seed to Spoon, App Store US, 2022-02-09, 5 stars)
- “I should be able to change the date to the actual day I planted it” (Farm Your Yard, App Store US, 2023-07-21, 2 stars)
- Praise for the one app that does it: “when I finally mark the tasks complete, the related tasks shift automatically to accommodate my needed changes!” (Seedtime, App Store US, 2025-02-28, 5 stars)

### 2.8 Perennials, fruit, herbs and flowers are missing (392 / 237)

Veg-only catalogues frustrate people whose plots have rhubarb, strawberries, fruit bushes, trees and companion flowers.

- “How many people grow berries and asparagus and rhubarb from year to year?” (Leaftide, App Store CA, 2026-10-29, 5 stars)
- “The only things missing are perennial veggies and fruit.” (Seedtime, Google Play English, 2025-05-01, 5 stars)
- “I have several blackberry trellises, trees (both fruiting and ornamental)” (Planter, Google Play English, 2021-01-05, 4 stars)

### 2.9 Photos, notes and a journal I can look back on (photos 403 / 219; notes and journal 344 / 166; history 131 / 39)

Notes per plant, per bed and per garden; several photos over a season; back-dated entries; and above all last year's record still being there next year.

- “Would like to be able to update pics all through the growing season” (Gardenate, Google Play English, 2020-10-24, 5 stars)
- “a diary option for each plant and/or area to keep notes in” (Gardenize, Google Play English, 2020-01-10, 3 stars)
- “It would be very helpful if you could alter the date of a note.” (RHS Grow, App Store GB, 2026-08-15, 4 stars)
- “I cannot look back at the dates and photos for equivalent jobs a year ago” (RHS Grow, App Store GB, 2026-01-24, 4 stars)
- “I wish I could save each year, so I can look back to see what I’ve done in the past” (Gardenize, App Store US, 2020-05-10, 4 stars)
- “last year's notes and seed box data cant be stored” (Planter, Google Play English, 2025-05-24, 4 stars)
- Praise: “the ability to see what my garden looked like at any point in time” (Croppa, App Store AU, 2026-04-07, 5 stars)

### 2.10 Finding things: search, sort, filter (353 / 186)

Mostly basic: a search box in the plant picker, and sorting "my plants" by bed or by what needs doing next.

- “REALLY REALLY need a search bar in the planning mode” (GrowIt, App Store US, 2026-03-04, 4 stars)
- “keep track of whats ready to harvest from which bed” (Gardroid, Google Play English, 2019-10-18, 4 stars)
- “I would love to be able to hide the already harvested crops from the list.” (Sowing Calendar, Google Play English, 2023-07-16, 4 stars)

### 2.11 Watering that knows about rain (watering 265 / 148; weather 138 / 61; plus 272 rain or weather reviews in the houseplant set)

The clearest validation of our water model. Apps that remind on a fixed schedule are mocked; the one veg app that claims rain awareness (GrowIt) is criticised because it gets the amount wrong and gives no way to correct it. Bulk "watered" is asked for again and again.

- “We’ve had the wettest Spring on record, EVER, but the app still tells me rain was light and I need to water every day.” (GrowIt, App Store US, 2025-06-01, 2 stars)
- “it always notify to water your plant irrespective of the weather condition in you area” (Gardroid, Google Play English, 2020-05-13, 2 stars)
- “where there is a reminder to water, you can’t manually add rainfall” (GrowIt, App Store US, 2024-10-07, 4 stars)
- “we often get rain that is not noticed by the app so if I could mark we got enough rain and not have to individually say I watered them” (GrowIt, App Store US, 2025-05-07, 5 stars)
- “I don't want it to remind me to water when i am expecting rain.” (GrowIt, App Store US, 2025-05-08, 4 stars)
- “If I water all my patio plants with the hose, I still have to click each one individually!” (Planta, Google Play English, 2023-07-20, 3 stars)
- “keeping track of when the plants were last watered in addition to when to water next” (Gardroid, Google Play English, 2019-11-21, 3 stars)
- “why does the app remind and tell me to water it daily?” (GrowIt, App Store US, 2025-04-12, 3 stars)

### 2.12 Companion planting (485 / 137)

Overwhelmingly praise, and the most-liked feature of Planter. The asks are for reasons and for accuracy.

- “it tells you WHY specific plants make good companions or are combative” (Planter, Google Play English, 2023-05-06, 5 stars)
- “Would be great if the app gives information why some fruit, herbs and vegetables can’t be and can be planted near each other.” (Veggie Garden Planner, App Store AU, 2020-03-29, 2 stars)
- “some of the "companion and combative" plants are wrong” (Planter, Google Play English, 2022-02-28, 5 stars)

### 2.13 The map: real size, real shapes, the whole plot at once (shapes and size 287 / 110; overview 119 / 61; spacing 225 / 83)

Square-foot grids with a size cap do not fit an allotment. People want the whole plot on one screen, odd shapes, metric sizes below a metre, their own spacing, and more than one crop sharing a space.

- “A standard allotment is generally something around 30m by 7 or 8 m.” (Gaia, App Store GB, 2022-09-11, 2 stars)
- “I have a small allotment 12m by 6m and already the says it can't deal with this size” (Planter, Google Play English, 2021-04-08, 1 star)
- “you can't look at your whole garden layout” and “I still have to use paper for that.” (Planter, Google Play English, 2021-03-26, 2 stars)
- “weird shaped beds like an H shape bed or U shaped bed” (Planter, Google Play English, 2019-02-22, 5 stars)
- “Any bed under 1 meter is not allowed” (Gaia, App Store US, 2023-02-15, 1 star)
- “Would be really great if i could edit the spacing as some of the spacing given us not what i use.” (Planter, Google Play English, 2019-04-15, 4 stars)
- “the app should allow overlapping or multiple plants in the same grid” (Planter, App Store US, 2022-05-16, 3 stars)

### 2.14 Soil, feeding and bed care records (198 / 109)

- “a way to track plant maintenance like fertilizer or even pesticides used and for what” (GrowIt, App Store US, 2024-10-07, 4 stars)
- “a place to store different soil measurements on the plot map. PH/Nitrogen levels.” (Veggie Garden Planner, Google Play English, 2025-01-15, 2 stars)
- “adding fertilizer times would be nice also” (Planter, Google Play English, 2023-10-07, 3 stars)

### 2.15 Two devices, backup, export and never losing my records (sync 200 / 97; export and data loss 427 / 84)

- “Lost 2 years worth of gardening records because the backup could not be located.” (Gardroid, Google Play English, 2019-11-21, 3 stars)
- “Your information is not backed up to the cloud and must be manually exported before your phone dies.” (Gardroid, Google Play English, 2018-11-06, 2 stars)
- “there was no indication that a simple update would wipe all of the data on my install” (Planter, App Store US, 2026-02-18, 3 stars)
- “I can't even export my data I have entered in the app. For that I first need to buy a premium subscription. All my data is now held hostage.” (Gardenize, Google Play English, 2020-10-18, 1 star)
- “ability to sync between 2 (or more) devices; ability to export full details to a desktop app or spreadsheet” (Gardroid, Google Play English, 2020-06-23, 5 stars)

### 2.16 Succession, follow-on crops and seeing the bed through the year (107 / 46)

- “it does not have tracking of harvest period so it doesn't help you to plan later seeding and planting” (Planter, Google Play English, 2021-04-03, 4 stars)
- “I'd love to know what to plant once, for example, my tomatoes are done for the season.” (Planter, Google Play English, 2020-01-30, 3 stars)
- “If you add things to sow now , it doesn't like it and says its the wrong time, so successional sowing doesnt work” (Sowing Calendar, Google Play English, 2022-03-31, 2 stars)
- “To deal with successional sowing I just create another plant (I am showing 3 lots of corn)” (Gardroid, Google Play English, 2016-05-31, 5 stars)
- “Sun orientation/shading of plants would be nice, as would a month by month look at what’s grown and what replaces spots, as the year progresses.” (Veggie Garden Planner, App Store US, 2021-02-05, 2 stars)
- The only first-hand GrowVeg comparison found: “I currently pay $29/year to use Growveg and would gladly switch to this app when it’s able to plan month by month and keep track of previous years for crop rotation. Mainly because Growveg is a desktop application and I want something more mobile.” (Planter, App Store US, 2022-05-16, 3 stars)

### 2.17 Smaller themes

| Theme | Count | Typical words |
|---|---|---|
| Pests and disease help | 167 / 60 | “identification of common pests and how to get rid of them” (Planter, App Store AU, 2023-01-15, 2 stars) |
| Small text, zoom, sunlight, landscape | 68 / 44 | “phone screens are hard to see in the sunshine” (Planter, Google Play English, 2020-06-03, 5 stars) |
| Bulk actions, tedium | 59 / 40 | “begging for bulk copy, paste, move, and rotate” (Planter, Google Play English, 2024-01-19, 5 stars) |
| Greenhouse, indoor sowing, trays, hardening off | 92 / 39 | “I wish it had a tracker for seed starter trays, and the ability to 'transplant' seedlings in the app into a garden bed, or move from bed to bed.” (Planter, Google Play English, 2022-03-09, 5 stars) |
| Containers and pots | 92 / 37 | “I use containers and I move them around to catch the sun.” (Gardroid, Google Play English, 2019-07-05, 4 stars) |
| Printing and PDF | 45 / 30 | “a printer friendly version for the garden plan so I can print it and take it to garden” (Planter, App Store US, 2021-08-12, 4 stars) |
| Sun, shade and plant height | 48 / 29 | “a solar map to help plan so the taller plants are further north and the shorter plants further south” (Planter, App Store US, 2022-04-03, 5 stars) |
| Seed inventory | 78 / 27 | “sort by viability dates so I can see what is getting ready to expire” (Seed Keep, App Store US, 2026-05-19, 4 stars) |
| Crop rotation | 52 / 25 | “an ongoing memory that may help with proper crop rotation over a period of 4-5 years” (Planter, Google Play English, 2019-03-03, 4 stars) |
| Metric units | 35 / 25 | “Down voted for lack of metric options.” (Seedtime, Google Play English, 2025-03-14, 4 stars) |
| Sharing with a partner | 48 / 21 | “sync the plants between two devices ( my phone and my wife's phone)” (Gardenize, Google Play English, 2020-06-09, 4 stars) |
| Moon and biodynamic | 62 / 21 | Almost all inside dedicated lunar apps; one ask elsewhere: “it would be perfect if it included a moon/ astrology planting feature as well” (Gardenate, App Store AU, 2010-10-13, 3 stars) |
| Structures and paths | 34 / 20 | “Would like to be able to add more items such as chicken coop, water butt, compost, shed etc.” (Planter, Google Play English, 2022-04-06, 4 stars) |
| Harvest log and yields | 63 / 18 | “I would also like to be able to enter the harvest amount when entering the harvest date. A harvest totals page linked to those harvest totals would be even better.” (Sowing Calendar, Google Play English, 2023-07-16, 4 stars) |
| How many plants or seeds do I need | 31 / 13 | “I have to look at my plan and write down how many of each plant to germinate, which negates the whole point of using an app.” (Smart Gardener, Google Play English, 2022-03-13, 3 stars) |
| AI and chatbots | 56 / 12 | Mostly hostile: “All paragraphs in the app are AI written and so generalized that it doesn't tell you anything.” (GrowIt, Google Play English, 2025-04-01, 1 star) |
| Offline | 26 / 11 | “just don't expect it to work when you're actually in your garden” (Planter, Google Play English, 2021-07-17, 4 stars) |
| Phone calendar export, widgets | 18 / 11 | “Is there a way you could have an option to export gardening dates to a calendar?” (Seed to Spoon, App Store US, 2020-06-06, 5 stars) |
| Undo and accidental edits | 20 / 7 | “Just needs an "undo".” (Planter, Google Play English, 2021-06-02, 4 stars) |
| Cost and money tracking | 13 / 8 by a looser pattern | No clear, repeated ask found. |

### 2.18 What people praise most (features to match)

- **Ease of use** is the top compliment (823 reviews say "easy to use", "intuitive" or "user friendly").
- **Companion flags on the map** with reasons (Planter): “companion planting traffic lights” (Planter, App Store AU, 2021-02-24, 5 stars).
- **A date-driven task list that re-plans itself** (Seedtime): “adjusts itself when I am late with a task” (Seedtime, App Store US, 2025-02-28, 5 stars).
- **Dates from my own frost dates**, editable (Gardroid, Planter, Seedtime).
- **"Only my plants" filters** on the calendar: “Filtering the calendar by only plants 'in my garden' is very useful” (Planter, App Store US, 2025-01-02, 5 stars).
- **A plan summary that says how much to sow**: “it gives me a summary of all my beds so that I know how many seeds/seedlings I need to plan for the season” (Planter, App Store US, 2026-11-09, 5 stars).
- **Works at the plot without a laptop or signal**: “it is offline wherever you go” (Gardroid, Google Play English, 2020-08-02, 5 stars); “I didn't pay $30 to sit at my laptop, nor have to take it with me to my garden!!” (Smart Gardener, Google Play English, 2020-08-20, 2 stars).
- **Replacing the spreadsheet**: “record my plantings and harvests for the year to replace my old spreadsheet” (Croppa, App Store US, 2025-06-06, 5 stars).
- **Being able to correct the app's defaults** (spacing, days to harvest, dates) rather than being told.

## 3. Candidate requirements

"Evidence" counts are from section 2 or from a narrower read of the theme; "many" means well over 100 asking reviews, "some" 20 to 100, "few" under 20. "Value" is my view for one experienced-enough grower on one UK allotment, with a note where the existing scope (R1 to R27 in `01-product-scope.md`) already covers it.

| id | Requirement, as a user need | Evidence (count, quotes) | How common | Value for this tool |
|---|---|---|---|---|
| A1 | I can add any crop of my own, with my own spacing and timings, and it behaves like a built-in one on the map and calendar. | Part of 548 asking reviews. “It would be better if there was a custom option to add your own plant to the list and then can be placed on the plan.” (Seed and Spade) | many | high |
| A2 | Every planting carries a named variety, and two varieties of one crop in the same bed stay distinct on the map, in lists and in history. | “I need a way to distinguish between multiple varieties of the same species in the same bed” (Fryd); “no room to track the variety/cultivar. (I have 10.)” (GrowIt) | many | high (R11) |
| A3 | A variety can override days to harvest, germination time and spacing, and the forecast uses the override. | “adjust the estimated sprout date and harvest date based on my exact variation of seed” (Seed to Spoon); “is there a way to adjust harvest date by # of days instead of calendar day?” (Gardroid) | some | high (R11) |
| A4 | Adding a variety is fast: start from the crop defaults and change only what differs, never a blank form. | “It's tedious having to look up the info to add it to the plant list.” (Planter); 15 or so similar | some | high |
| A5 | I can see how each variety did across years (sown, harvested, notes, failures) to decide what to grow again. | “it's essential that I record the unique history of each variety” (Gardroid); “keep track of which varieties perform best in your garden” (Planter) | some | high |
| A6 | Crop names and terms are UK ones (aubergine, courgette, swede, coriander), with US names found by search. | “some localisation of the plant names (aubergine instead of eggplant)” (Gardroid); several "American" complaints | few | high |
| A7 | Sowing and harvest dates come from my location's climate, never a US zone, and I can see where they came from. | 283 asking reviews on location. “the planting times and suggestions for me in a cold damp corner of northern England are ridiculous” (GrowIt, GB) | many | high (R10, R18) |
| A8 | I can override the last and first frost dates myself and everything recalculates. | “there is no way to change it” (Garden Planner Pro); “being able to enter your own known local frost date is excellent” (Gardroid) | some | high (R18) |
| A9 | Growing under cover (greenhouse, polytunnel, cold frame, cloche, fleece) shifts the sowing and planting windows for what is under it. | “there is no ability to add row covers or cold frames to change planting times” (Burpee Garden Time Planner); “add a greenhouse/conservatory location to the app, because I figure the 'climate' of that would be different to outside, or frost sheltered areas” (Gardenate) | few | high |
| A10 | Each planting shows separate dated stages: sow indoors, germinated, potted on, hardening off, planted out, first harvest, last harvest. | “there is no differentiation between sowing and transplanting on the calender for each plant, just a planting date” (Gardenate); “does not have a note for when you start hardening off and then full transplant outside” (Seed to Spoon) | some | high (R16) |
| A11 | Seedlings in trays and pots are tracked before they have a bed, and "planting out" moves the same record to a bed without re-entry. | “I wish it had a tracker for seed starter trays, and the ability to 'transplant' seedlings in the app into a garden bed, or move from bed to bed.” (Planter); “when it comes to sowing them I can’t move them into planted, which means I need to create a brand new plant” (VegLog, GB) | some | high |
| A12 | I can record the actual date for any stage, including back-dating and correcting later, and it replaces the planned date. | “I should be able to change the date to the actual day I planted it” (Farm Your Yard); “It would be very helpful if you could alter the date of a note.” (RHS Grow, GB) | some | high |
| A13 | When I complete a stage late or early, every later stage and task for that planting moves with it. | “when I finally mark the tasks complete, the related tasks shift automatically to accommodate my needed changes!” (Seedtime, praise) | few, strongly praised | high (R27) |
| A14 | I am told when something is overdue to germinate, with days since sowing shown, and offered "re-sow" or "wait". | “a warning if things haven’t been marked sprouted in the expected time frame” (Seed to Spoon); “days since planted would be really handy so i can see if my seeds should he germinating now without having to work it out” (Gardroid) | some (53 on germination) | high (R25) |
| A15 | When the app says "harvest" and the crop is not ready, one tap says "not yet" and the forecast moves on rather than nagging. | “let me press a button that says it is not ready to harvest. A snooze button would be great.” (Gardroid) | few | high (R26) |
| A16 | Harvest forecasts learn from what I record (actual first pick, slow season) rather than repeating the packet number. | “it would be nice if I could input stuff like when we actually harvest so the algorithm can adjust” (Farm Your Yard); many "harvest dates are not accurate" | some (73 on harvest dates) | high (R26) |
| A17 | A harvest has a start and an end, and the bed is shown as free only after the end. | “is it possible to have a harvest been date and a harvest end date” (Gardenate); “it does not have tracking of harvest period so it doesn't help you to plan later seeding and planting” (Planter) | few | high (R26) |
| A18 | A calendar or timeline shows only my plantings, with all stages, filterable by bed and by month. | “I wanted the calendar to show me what was available in my seeds/plant list.” (Gardenate); “Wish it was a little more visual with planning timelines like a Gantt chart.” (Seed to Spoon) | many (237 on calendar) | high (R21) |
| A19 | One screen answers "what needs doing now", sorted by urgency, across all beds. | “Can't show what needs to be done next, print, export to a calendar, nor when to harvest” (Planter); “The daily/ weekly task sets are a godsend.” (Leaftide, praise) | many | high (R21) |
| A20 | A job can be skipped, deferred or deleted without pretending it was done. | “Inability to delete overdue tasks is quite silly.” (Seedtime); “maybe with a postpone button” in a longer ask (Gardenize) | few | high |
| A21 | I can dismiss a kind of advice as "not relevant to me" and it stays gone. | “Or at least be able to say to a tip not relevant so doesn’t show again.” (RHS Grow, GB) | few | medium |
| A22 | Notifications name the crop and the job; no daily "check the app" ping, no promotions, nothing out of season. | “wish notifications were specific to tasks, rather than just a generic daily reminder to check for them” (Seedtime); “(fertilize the cabbage in December?)” (GrowIt) | some | high |
| A23 | One action marks a job done for many plantings or beds at once (watered, fed, harvested). | 40 asking reviews on bulk actions. “instead of going through 50 items to log an action” (GrowIt); “If I water all my patio plants with the hose, I still have to click each one individually!” (Planta) | some | high (R5) |
| A24 | Watering advice accounts for rain that has fallen and rain that is forecast, and says how much it thinks fell. | “it always notify to water your plant irrespective of the weather condition in you area” (Gardroid); “I don't want it to remind me to water when i am expecting rain.” (GrowIt) | some (148 on watering, 61 on weather) | high (R3, R4) |
| A25 | I can correct the rain record ("it poured here", or a gauge reading) and the water state updates for every bed. | “where there is a reminder to water, you can’t manually add rainfall” (GrowIt); “if I could mark we got enough rain and not have to individually say I watered them” (GrowIt) | some | high (R4 rain-gauge override) |
| A26 | Each bed shows when it was last watered and by what (rain or me), not only when it is next due. | “keeping track of when the plants were last watered in addition to when to water next” (Gardroid); “I'd love to see the ability to log the amount of rain when you log watered.” (Gardroid) | few | high |
| A27 | If the app keeps asking for water too often or too rarely for a bed, I can nudge that bed's thirst up or down. | “Ability to adjust algorithm (up or down) for watering by X days for all plants in a space” (Planta); “why does the app remind and tell me to water it daily?” (GrowIt) | few | medium |
| A28 | Beds on drip, soaker hose or a timer can be marked as irrigated so they do not generate watering jobs. | “I have an automatic watering system” in an ask to mark all as watered (GrowIt); “wish I could add irrigation with specific heads to show coverage” (Planter) | few | low to medium |
| A29 | The whole plot is drawn to scale on one screen, at allotment size, with every bed visible together. | 61 asking reviews. “you can't look at your whole garden layout” (Planter); “A standard allotment is generally something around 30m by 7 or 8 m.” (Gaia, GB) | some | high (R1) |
| A30 | Beds can be any shape (L, U, circle, angled) and any metric size down to a few centimetres. | Part of 110. “weird shaped beds like an H shape bed or U shaped bed” (Planter); “Any bed under 1 meter is not allowed” (Gaia) | some | high (R1) |
| A31 | Metric throughout: metres and centimetres, Celsius, millimetres of rain. | 25 asking reviews. “Down voted for lack of metric options.” (Seedtime) | some | high (already a rule) |
| A32 | I can resize or reshape a bed later without losing or redoing what is planted in it. | “one thing I’d like to see is being able to expand my plot size without having to start over” (Veggie Garden Planner) | few | high |
| A33 | Spacing can be changed per planting, and rows or blocks chosen freely; square-foot grids are not forced. | 83 asking reviews on spacing. “Would be really great if i could edit the spacing as some of the spacing given us not what i use.” (Planter); “App says tomatoes are 2’ apart and you cant change that with rows.” (Veggie Garden Planner) | some | high (R9) |
| A34 | Two crops can share the same ground (intercropping, marigolds among tomatoes, catch crops under tall crops). | “the app should allow overlapping or multiple plants in the same grid” (Planter) | few | medium |
| A35 | Paths, shed, compost bays, water butts, fences, ponds, trellis and trees can be placed on the map. | 20 asking reviews. “Would like to be able to add more items such as chicken coop, water butt, compost, shed etc.” (Planter); “There’s no way to include pathways trellises or any other type of garden formation.” (Planter) | some | high (R14) |
| A36 | The map knows north and plant heights, and warns when a tall crop will shade a shorter one. | 29 asking reviews. “a solar map to help plan so the taller plants are further north and the shorter plants further south” (Planter) | some | medium to high (R6 covers trees) |
| A37 | Map edits are safe on a phone: panning never moves things, the tapped object is the one edited, and any change can be undone. | “when zooming or scrolling through the plot you end up accidentally moving the plants around” (Veggie Garden Planner); “Just needs an "undo".” (Planter); “I want to resize a shed but it constantly resizes the garden bed” (Fryd) | some | high (R20) |
| A38 | I can select several plantings and move, copy or delete them together, and fill a row or bed in one gesture. | “begging for bulk copy, paste, move, and rotate” (Planter); “move whole sections of plants around” (Planter) | some | medium |
| A39 | Labels stay readable when zoomed out and in bright sun; crops are distinguishable without reading small text. | 44 asking reviews. “able to tell what is planted there when names are too small” (Veggie Garden Planner); “phone screens are hard to see in the sunshine” (Planter) | some | high (R20 outdoor mode) |
| A40 | Pots, grow bags and troughs are first-class growing spaces with their own size, and can be moved. | 37 asking reviews. “It would also be cool to be able to size containers, instead of just one size.” (Planter); “I use containers and I move them around to catch the sun.” (Gardroid) | some | medium |
| A41 | The same bed can hold a sequence of crops through the year, and I can scrub by month to see what occupies it when. | 46 asking reviews. “a month by month look at what’s grown and what replaces spots, as the year progresses” (Veggie Garden Planner); “please add a succession and catch crop function on each plot” (Veggie Garden Planner) | some | high (R8) |
| A42 | Repeat sowings of one crop are separate, dated batches that are easy to create and tell apart. | “it doesn't give me the option to replant the same seed on a different day” (Smart Gardener); “To deal with successional sowing I just create another plant (I am showing 3 lots of corn)” (Gardroid) | some | high (R8) |
| A43 | When a crop finishes, the app suggests what could follow in that space, given the date. | “I'd love to know what to plant once, for example, my tomatoes are done for the season.” (Planter); “Can i put other plants where a previous planet was growing or is that a problem?” (Fryd) | few | high (R13) |
| A44 | Late-season and overwintering sowings are handled, not flagged as "wrong time". | “If you add things to sow now , it doesn't like it and says its the wrong time, so successional sowing doesnt work” (Sowing Calendar); “this app only calculates by frost dates, eliminating the seasons where you can grow again (fall, winter)” (Planter) | some | high |
| A45 | Rotation is shown on the map by crop family across past years, and I can enter earlier years' crops when I start. | 25 asking reviews. “you cannot add past planting categories to the plot manager when you first start using it. Crop rotation is important.” (Veggie Garden Planner, GB); “a yearly crop rotation edit button where it would show your whole garden and color code it” (Planter) | some | high (R15; back-filling history is the new part) |
| A46 | Rotation advice moves whole family groups between beds rather than scattering individual crops. | “I'd rather have my plants change beds together” (Fryd) | few | medium |
| A47 | Past seasons stay viewable for good; I can open the plot as it was on any date. | 39 asking reviews. “I wish I could save each year, so I can look back to see what I’ve done in the past” (Gardenize); “the ability to see what my garden looked like at any point in time” (Croppa, praise) | some | high |
| A48 | Notes attach to a planting, a bed, or the plot as a whole, and show up wherever that thing is summarised. | 166 asking reviews on notes. “a diary option for each plant and/or area to keep notes in” (Gardenize); “Plant specific notes doesn't show up in garden summary.” (Planter) | many | high |
| A49 | Several dated photos per planting or bed, added in one go, shown as a season timeline. | 219 asking reviews on photos. “Would like to be able to update pics all through the growing season” (Gardenate); “I also wish I could add more than one photo at a time and I wish that it would note the week number” (GrowNotes) | many | medium to high |
| A50 | I can compare this year with last year for the same job or crop (dates, notes, photos). | “I cannot look back at the dates and photos for equivalent jobs a year ago” (RHS Grow, GB); “so next year when I wonder when my hellebores are going to bloom I can look back to this year” (GrowNotes) | some | high |
| A51 | Recurring yearly jobs (prune, feed, mulch, wash the greenhouse) are entered once and return each year. | “need to be able to make an event recurring, don't want to have to type in the same annual jobs each year” (Gardenize); “I really wish I could set recurring events so that it reminds me every year for tasks like feeding and pruning.” (Gardenize) | few | high |
| A52 | Completing a job can write a journal entry for me, so the diary builds itself. | “When I complete a task, there should either be an automatic journal entry or choice to log the completion as a journal entry” (Seedtime) | few | high |
| A53 | Failures are recorded too (did not germinate, eaten, bolted), so I avoid repeating them. | “one Dead for those that didn't make it so as to avoid them again” (Gardenize); “There are seeds which maybe don’t germinate” (Seedtime) | few | high (R12) |
| A54 | I can log feeding, manure, lime, spraying and soil tests per bed with dates, and see when each was last done. | 109 asking reviews on soil and feeding. “a way to track plant maintenance like fertilizer or even pesticides used and for what” (GrowIt); “a place to store different soil measurements on the plot map” (Veggie Garden Planner) | some | high (R2) |
| A55 | Harvests are logged with an amount, and totals are shown by crop, variety, bed and year. | 18 asking reviews. “I would also like to be able to enter the harvest amount when entering the harvest date.” (Sowing Calendar); “a record of actual yield and in which spot certain things did better or worse” (Farm Your Yard) | few | medium to high |
| A56 | Finished plantings drop out of active lists but stay in the record. | “I would love to be able to hide the already harvested crops from the list.” (Sowing Calendar); “Add ability to archive a harvested item so you can keep notes about success or otherwise” (Gardenate) | few | high |
| A57 | A seed box lists what I own with quantity, supplier and packet year, and warns what is getting old. | 27 asking reviews. “sort by viability dates so I can see what is getting ready to expire” (Seed Keep); “I wish there was a place for the quantity.” (Seed Keep) | some | medium to high (R11) |
| A58 | Planning draws on the seed box, and the plan produces a "seeds to buy" list and a count of how many to sow of each. | “print out my seed box and with a cross reference to my gardens for a shopping list of what seeds I need to get” (Planter); “I have to look at my plan and write down how many of each plant to germinate, which negates the whole point of using an app.” (Smart Gardener) | few | high |
| A59 | Entering a seed once is enough; the planner reuses it rather than asking again. | “it feels really redundant after I took the time to enter my seeds, now im repeating that w/ planting planning” (Planter) | few | medium |
| A60 | Perennials, fruit bushes, trees and long-lived crops (rhubarb, asparagus, strawberries) are permanent residents with yearly jobs such as pruning. | 237 asking reviews. “How many people grow berries and asparagus and rhubarb from year to year?” (Leaftide); “i would also like to be able to record my perennials like my lemon tree etc” (Gardenate) | many | high |
| A61 | Companion and conflict flags on the map always give the reason, and I can switch off ones I do not believe. | 137 asking reviews, mostly praise. “Would be great if the app gives information why some fruit, herbs and vegetables can’t be and can be planted near each other.” (Veggie Garden Planner); “some of the "companion and combative" plants are wrong” (Planter) | many (praise) | medium (evidence for companions is weak; reasons matter more than the flags) |
| A62 | Pest and disease help is specific to what I grow and when, with pictures of the problem. | 60 asking reviews. “Pictures and diagrams in the guides, especially examples of plant diseases.” (Urban Garden); “identification of common pests and how to get rid of them” (Planter) | some | medium to high (R12) |
| A63 | The plan and the job list can be printed or saved as a PDF to pin up in the shed. | 30 asking reviews. “a printer friendly version for the garden plan so I can print it and take it to garden” (Planter); “a print function so I can put the task list up in the shed so others can see what tasks remain” (Seedtime) | some | medium |
| A64 | Everything works at the plot with no signal. | 11 asking reviews. “just don't expect it to work when you're actually in your garden” (Planter); “it is offline wherever you go” (Gardroid, praise) | few in reviews, decisive in use | high (already a rule) |
| A65 | My records cannot be lost: automatic backup, a full export I can open in a spreadsheet, and a restore that is tested. | 84 asking or complaining reviews. “Lost 2 years worth of gardening records because the backup could not be located.” (Gardroid); “All my data is now held hostage.” (Gardenize) | some | high |
| A66 | App updates never wipe data, and schema changes migrate old records. | “there was no indication that a simple update would wipe all of the data on my install” (Planter); several "updated and lost all my plants" | some | high (already a rule) |
| A67 | The same plot is usable on my phone and on a bigger screen, and can be shared with a partner. | 97 asking reviews on sync, 21 on sharing. “sync the plants between two devices ( my phone and my wife's phone)” (Gardenize); “add family members to your account so you can share access” (RHS Grow, GB) | some | medium (later release; single user first) |
| A68 | Key dates can be pushed to my phone calendar. | 11 asking reviews. “Is there a way you could have an option to export gardening dates to a calendar?” (Seed to Spoon) | few | low to medium (an .ics export is cheap) |
| A69 | Plant pickers have search, and lists can be sorted by bed, by next action or by harvest date. | 186 asking reviews. “REALLY REALLY need a search bar in the planning mode” (GrowIt); “keep track of whats ready to harvest from which bed” (Gardroid) | many | high |
| A70 | No account, no sign-up wall, no marketing; the app opens straight into my plot. | Many 1 star reviews about sign-up and data requests. “Nice to have an app that I’m not forced to sign up for a free trial.” (Planter) | many | high (free by design here) |
| A71 | Advice is written by people who grow, specific to the crop; no generic generated filler and no chatbot in the way. | 12 asking reviews, mostly hostile to AI. “All paragraphs in the app are AI written and so generalized that it doesn't tell you anything.” (GrowIt); “I just want a place to keep track of my own plants, with my own brain & hands.” (GrowNotes) | few | high (matches the "our own wording, sourced" rule) |
| A72 | Dark mode and landscape layout are available. | “Dark mode option please” (Gardenate); several landscape requests for tablets | few | medium (dark theme already a rule) |
| A73 | A moon-phase overlay on the calendar for those who sow by it. | 21 asking reviews, nearly all in lunar apps. “it would be perfect if it included a moon/ astrology planting feature as well” (Gardenate) | few | low |
| A74 | Seed, compost and equipment costs can be logged against the season. | No clear repeated ask found in 10,489 reviews | very few | low |

## 4. What this adds to document 01

1. **The plan-follows-reality loop is confirmed by users, in their own words** (A12 to A17). People ask for exactly the observation, "not yet", overdue-germination and self-adjusting forecast behaviour in R25 to R27, and the only app praised for re-planning (Seedtime) is praised strongly.
2. **Rain-aware watering is wanted and currently done badly** (A24 to A27). The lesson from GrowIt's reviews is that an automatic rain model must show its working and accept a one-tap correction, or it loses trust quickly.
3. **Seedlings before they have a bed** (A11) is a gap in most tools and a specific, repeated ask.
4. **Back-filling earlier years for rotation** (A45) and **permanent history** (A47, A50) are asked for by exactly the users who would otherwise stay on paper.
5. **Variety as a first-class record with its own history** (A2 to A5) is the most frequent ask of all once "more plants" is read closely.
6. **Low-value items confirmed as low**: moon planting, cost tracking, calendar widgets, AI chat.

## 5. Caveats

- Store reviews over-represent beginners, US gardeners, raised beds and square-foot methods, and people angry about billing. Allotment-specific needs (plot scale, rotation, water butts, site rules) are under-represented; only 40 reviews in the whole set use the word "allotment".
- Keyword counts are approximate, as explained in 1.2.
- GrowVeg, the most direct competitor, has no store reviews to mine; its users' views are still a gap, as are Trustpilot and the forums.
