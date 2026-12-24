# 16 Tools and platform facts recovered

Status: complete as far as it goes (24 December 2026). What was not done is listed in section 6. Research date: 23 December 2026; sections 1, 5 and 6 were written on 24 December 2026 from the sections between them, the research log and the repository, with no new reading.

This file recovers facts about competitor tools and about the web platform that research 01, 04, 05, 06 and 08 left unverified. The log of every failure, with what each host answers today, is in [00-research-log.md](00-research-log.md).

Evidence marks: **[V]** read in the source during this session (23 December 2026); **[U]** from a search snippet, a secondary summary or memory. Quotes are verbatim and under 30 words. Nothing here is hands-on: no account was created in any product.

## 1. Summary table

One row per gap this file took on. "Earlier state" is how research 01, 04, 05, 06 or 08 left it; log ids are from `00-research-log.md` sections 4.5 and 4.6. Status words: *recovered* (read at source), *partly* (something named is still missing), *still unknown* (tried, not settled), *not done* (not researched here; listed in section 6).

| Gap | Earlier state | What this file found | Status | Section |
|---|---|---|---|---|
| GrowVeg on a phone | Only the Flash-era guide had been read (L-059) | A separate, documented phone layout (68 phone articles). It is a website: every session needs a signal and a login | Recovered | 2.1 |
| GrowVeg irrigation | Not found (L-060) | Drawing objects and a parts list. No schedule, rainfall or soil-moisture state | Recovered | 2.1 |
| GrowVeg frost dates | Vendor marketing only (L-062) | Averages from the nearest weather station over 20 to 30 years, with a manual override; the live forecast is not used | Recovered. The number of stations is still marketing | 2.1 |
| GrowVeg succession and rotation | Old guide only (L-063) | Succession by hand, by month. Rotation warnings by family, spatial, from up to five linked yearly plans, fading with age, advisory | Recovered | 2.1 |
| GrowVeg journal and reports | Units and details unverified (L-061) | Four activity types tagged to plants, not places; one per-plant report; one units setting | Recovered | 2.1 |
| GrowVeg seed inventory | "Coming soon" in research 08 | Shipped in 2026, with CSV import from the grower's own spreadsheet | Recovered | 2.1 |
| GrowVeg price and lapse | From a competitor's article (L-064) | Prices and the seven-day trial confirmed. Whether a lapsed subscriber can open old plans is not stated anywhere read | Partly | 2.1 |
| RHS and Suttons white-labels | Unverified (L-058) | Suttons yes, with two US brands; no RHS-branded GrowVeg planner found | Recovered | 2.2 |
| Fryd mechanics | Article titles only (L-066) | Tasks from stored life cycles plus site and weather; watering amounts declined outright; rotation still "coming soon" | Recovered | 2.3 |
| Feature-request boards | One suspended board, no others (L-067, L-068) | Thirteen products or groups of products checked. No planner named in the brief has a board readable on the open web; four boards or lists have closed. Counts survive only in a search extract of Seedtime's old roadmap [U], vendors' own "most requested" statements, and one irrigation community | Partly: the counts are [U] and rough | 3.1 to 3.4 |
| Storage: tab against Home Screen app | Two files disagreed on how sure we were (L-092) | Fully separate on iOS; shared with the tab on Android Chrome (that half is [U]) | Recovered | 4.1 |
| Eviction and `persist()` | "Reports conflict" (L-093, L-094) | A Home Screen app is exempt from the seven-day rule and is not cleared for inactivity; disk-pressure eviction remains unless storage is persistent. Five recent Safari storage fixes matter to the schema and the error handling | Recovered; corrects research 05 | 4.2 |
| Install prompts | Verified earlier, needed bringing up to date (L-095, L-100) | No prompt on iOS; from iOS 26 every Home Screen site opens as a web app; Android criteria listed | Recovered | 4.3 |
| Notifications and badges | Secondary source (L-096) | Nothing can alert the owner while the app is closed without a push server, on either platform. Badge on iOS only, after notification permission | Recovered | 4.4 |
| Wake lock and haptics | Secondary source; one tool site (L-098, L-099) | Wake lock on both platforms. Vibration on Android only. Whether a scripted tick works on current iOS is not settled | Partly | 4.5 |
| Background work | Secondary source (L-097) | None on iOS; periodic sync on installed Android Chrome only | Recovered | 4.6 |
| View transitions | Never researched (L-101) | Same-document transitions work in every current engine | Recovered | 4.7 |
| Gestures on the map | A 2020 bug report; no device (L-102, L-103, L-104) | Three Pointer Events fixes in Safari 26.5 and 27 change what the map code should rely on. Pull-to-refresh, double-tap zoom and windowed-mode insets need a device | Partly; three items still unknown | 4.8 |
| SQLite on a static host | From general knowledge (L-107) | Possible through the `opfs-sahpool` storage layer, which needs no special headers; one connection per origin | Recovered; corrects research 05 | 4.9 |
| Dexie Cloud self-hosting | Unverified (L-108) | Paid on-premises software needing Node and PostgreSQL | Recovered. The lower tier's price was not captured | 4.10 |
| GitHub Actions tags and options | Unverified (L-109) | Every tag and option named in research 05 is confirmed | Recovered | 4.11 |
| Accessibility wording and licences | From memory (L-105, L-106) | WCAG 2.5.7 and 2.5.1, Apple's 44 pt target and four font licences confirmed; the icon set is ISC | Recovered | 4.12 |
| Other competitor rows in the log (L-065, L-069 to L-086, L-088) | Various | Not researched here, except what sections 2.2, 3.2 and 3.3 touch in passing | Not done | 6 |

## 2. Competitor facts by tool

### 2.1 GrowVeg Garden Planner (Growing Interactive, UK)

Source: GrowVeg's public help centre, linked as "FAQ" from growveg.com. It is an Intercom help centre at https://intercom-help.eu/garden-planner/en/ with twelve collections, read as raw HTML on 23 December 2026. This is the "current help since Flash" that research 08 §7 could not find. All [V].

**Shape of the help centre (which is itself evidence of where the effort goes)**

| Collection | Articles |
|---|---|
| Garden Planner [Desktop and tablet] | 87 |
| Garden Planner [Phones] | 68 |
| Garden Journal [Desktop and tablet] | 12 |
| Garden Journal [Phones] | 11 |
| Seed Inventory | 10 |
| Printing, Sharing & Exporting | 16 |
| Your Account | 19 |
| Location & Weather | 9 |
| Troubleshooting | 11 |
| Gardening Advice, Garden Guru, How to Contact Us | 18, 3, 2 |

**On a phone**

| Fact | Evidence |
|---|---|
| There is a separate phone layout of the planner, documented article by article (68 phone articles mirror the desktop ones) | https://intercom-help.eu/garden-planner/en/collections/148302-garden-planner-phones |
| It is a website, not an app. On a phone you log in through the browser menu; "home screen" means a browser shortcut | https://intercom-help.eu/garden-planner/en/articles/78327-start-using-the-garden-planner-on-your-smartphone ; https://intercom-help.eu/garden-planner/en/articles/352374-how-to-add-the-garden-planner-to-your-phone-s-home-screen-iphone-and-android |
| Stated requirements: Windows 10, macOS 11, "iPad running iOS 15+", "Most other reasonably fast tablets and smartphones", and "at least 4GB of RAM (more will be required for larger plans)" | https://intercom-help.eu/garden-planner/en/articles/12918-minimum-system-requirements (dated 19 April 2025) |
| Online only: "The Garden Journal works on any Internet-connection computer, tablet or smartphone." A help-centre search for "offline" returns no offline article | Same article; https://intercom-help.eu/garden-planner/en/?q=offline+internet+connection |
| Phone editing: tools sit in a toolbar below the plan; an item is placed by selecting it, then tapping the plan; resize by dragging corner handles; zoom by pinch or by magnifier buttons | https://intercom-help.eu/garden-planner/en/articles/81855-how-to-add-garden-beds-to-your-plan-phone ; https://intercom-help.eu/garden-planner/en/articles/87174-zooming-in-or-out-of-your-plan-phone (27 January 2026) |
| "Touch Mode" enlarges the blue handles for fingers and can be switched off; exact position and size can be typed as coordinates; there is snap to grid, grouping, layer locking and send-to-back, all with phone articles | https://intercom-help.eu/garden-planner/en/articles/12960-how-to-make-blue-handles-on-items-smaller ; collection list above |
| Performance is a known issue on big plans: the advice is to draw fewer plant icons ("set to 100 by default" per area) | https://intercom-help.eu/garden-planner/en/articles/13581-speed-up-scrolling |
| Small screens: the advice is to shrink the whole interface with the browser's zoom | https://intercom-help.eu/garden-planner/en/articles/12948-using-the-garden-planner-on-a-smaller-screen |

Reading: research 01's "phone use criticised" stands, but "web (says it works on phones)" undersells it. GrowVeg has built and documented a phone layout. What it has not built is an installed, offline app: every phone session needs a signal and a login.

**Irrigation**

Irrigation is a set of drawing objects, not a model. "The Garden Planner includes a range of irrigation components that can be used to build up your irrigation system on your plan"; drip lines drag to length and can be curved; the Parts List totals what to buy, with the advice to add "approximately 10%". There is no watering schedule, no rainfall and no soil-moisture state anywhere in the help centre. https://intercom-help.eu/garden-planner/en/articles/11165-how-to-add-irrigation-to-your-plan (7 May 2025). Watering appears only as a Journal activity the user records (below).

**Where frost dates come from**

| Fact | Evidence |
|---|---|
| Source: "average frost dates* from your nearest weather station, taken from weather data covering the last 20-30 years" | https://intercom-help.eu/garden-planner/en/articles/13019-how-to-edit-your-frost-dates |
| Stated limit: "if you live very far from or at considerably different altitude to your nearest weather station, you may find you need to customize" | Same article |
| Override: a "Manual Frost Dates" tab; "we wouldn't recommend doing this by more than 2 weeks at either end"; tick boxes for "no frost" and for a split growing season | Same article |
| Location is set by address, postcode or a map marker | https://intercom-help.eu/garden-planner/en/articles/85059-setting-your-location-for-the-first-time (16 June 2024) |
| Twenty countries have data, the UK among them; Australia and South Africa use postcode regions instead of frost dates | https://intercom-help.eu/garden-planner/en/articles/13023-supported-locations (24 April 2025) |
| The live forecast is not used: "Don't forget to keep an eye on your local weather forecast too" | Setting-your-location article above |
| Covers shift dates: put a cold frame, tunnel or row cover over plants and "Your growing season will then be automatically extended for these plants"; the number of weeks is a plan setting | https://intercom-help.eu/garden-planner/en/articles/12942-using-season-extenders-on-your-plan |

**Succession and rotation**

| Fact | Evidence |
|---|---|
| Succession is manual and by month: tick "Specify in-ground dates" on a plant and choose the months; a "Months" drop-down then shows only what is in the ground that month | https://intercom-help.eu/garden-planner/en/articles/12952-planning-your-succession-planting |
| The plant picker can be filtered to what can be sown or planted in a chosen month | Same article; https://intercom-help.eu/garden-planner/en/articles/12965-when-to-plant |
| Rotation depends on yearly "follow-on plans": the planner "automatically links up to five plans" | https://intercom-help.eu/garden-planner/en/articles/3979-setting-up-crop-rotation-in-the-garden-planner (26 April 2025) |
| The warning is spatial and by family: when a plant is picked up, "areas of your plan will display in red" where that family grew | Same article |
| The warning fades with age: "Warnings become dimmer with every new plan" | Same article |
| It is advisory: "You can choose to ignore the warnings"; it vanishes once the plant is placed | Same article |
| History can be edited: plans can be removed from or added to a plan's rotation history, up to "five years' worth" | https://intercom-help.eu/garden-planner/en/articles/13028-how-to-turn-crop-rotation-warnings-on-or-off (29 April 2025) |
| A follow-on plan copies chosen parts: layout, irrigation, text, structures, notes, background image, and all plants or only perennials | https://intercom-help.eu/garden-planner/en/articles/13025-creating-a-follow-on-plan (24 June 2025) |

Not there: any gap that differs by disease (clubroot, white rot), any link from a recorded problem to rotation, and any re-flow of dates from what actually happened. The plan is a yearly drawing with month filters.

**Journal and reports**

| Fact | Evidence |
|---|---|
| Four activity types: Planting, Watering, Tending ("Weeding, Fertilizing, Pest Control, Transplanting, Mulching and Pruning") and Harvesting | https://intercom-help.eu/garden-planner/en/articles/13012-recording-journal-tasks-planting-watering-tending-or-harvesting (26 April 2025) |
| Entries are tagged to plants and varieties, not to beds or places. Planting can record "the number planted and whether they were seeds or plants" | Same article |
| The only report is per plant: a Journal History tab with timeline bars, activity filters and "Your harvest total for that plant" | https://intercom-help.eu/garden-planner/en/articles/12990-how-to-view-harvest-totals (26 April 2025) |
| Units are a single account setting, metric or imperial, covering "weight, length, temperature" | https://intercom-help.eu/garden-planner/en/articles/10996-how-to-change-units-of-measurement-weight-length-temperature |
| Reminders are free text. In the Journal "you can only set reminders for a specific week"; day-level ones are made in the planner overview, which shows the next 14 days | https://intercom-help.eu/garden-planner/en/articles/13013-setting-reminders (16 June 2024) |
| Previous years can be browsed; notes and photos can be added; the Journal can be searched by plant or task | Collection list: https://intercom-help.eu/garden-planner/en/collections/1212-garden-journal-desktop-and-tablet |
| Export: the Plant List as CSV; the plan as PDF, print or image. No export of Journal entries is documented | https://intercom-help.eu/garden-planner/en/articles/29476-how-to-export-your-plant-list ; https://intercom-help.eu/garden-planner/en/collections/2904-printing-sharing-exporting |

**Seed Inventory (new since research 08)**

Research 08 §1.5 recorded GrowVeg's seed inventory as "N 'coming soon'". It has shipped: a ten-article collection dated February to June 2026.

| Fact | Evidence |
|---|---|
| Packet fields: plant, variety, supplier, type (seed, plants, transplants), quantity per packet, remaining quantity, purchase date, expiry date, notes, own packet photo | https://intercom-help.eu/garden-planner/en/articles/517550-adding-seeds-and-plants-to-your-seed-inventory (15 June 2026) |
| Four views: Home, List, Packets, Schedule; the list sorts by expiry date | https://intercom-help.eu/garden-planner/en/articles/517811-viewing-your-seed-inventory (15 June 2026) |
| CSV import from the grower's own spreadsheet, with a template of seven fields and a preview that marks bad rows in red; export back to a spreadsheet | https://intercom-help.eu/garden-planner/en/articles/571185-import-your-spreadsheet-data-into-the-seed-inventory (15 June 2026) |
| The plant picker has an "Available in Seed Inventory" filter | https://intercom-help.eu/garden-planner/en/articles/532882-adding-plants-from-your-seed-inventory-to-your-plan (4 February 2026) |
| A shopping list and a link to one US seed shop | Collection: https://intercom-help.eu/garden-planner/en/collections/1263029-seed-inventory |

**Price and access**

| Fact | Evidence |
|---|---|
| "7 day free trial (for which no payment details are required)"; it "does not automatically convert into a subscription" | https://intercom-help.eu/garden-planner/en/articles/13038-subscription-prices |
| £24.97 a year recurring; £35 for one year; £60 for two years | Same article; https://www.growveg.co.uk/subscribeinfo.aspx shows £25, £35, £60 |
| Two reminder emails before a renewal, "one 30 days before and another 7 days before" | Same article |
| After the trial "you must subscribe in order to continue to have access to the Garden Planner" | https://www.growveg.co.uk/terms.aspx, clause 2.2 |
| Whether a lapsed subscriber can still view old plans is not stated in the help centre or the terms. Research 01 §P2 took it from a competitor's article | **Still unknown** |

### 2.2 Are the RHS and Suttons planners GrowVeg white-labels?

| Brand | Verdict | Evidence |
|---|---|---|
| Suttons | **Yes.** `gardenplanner.suttons.co.uk` serves the GrowVeg site template with the footer "© Growing Interactive Ltd 2007-2026" | https://gardenplanner.suttons.co.uk/ [V] |
| The Old Farmer's Almanac | Yes, same footer | https://gardenplanner.almanac.com/ [V] |
| Mother Earth News | Yes, same footer | https://gardenplanner.motherearthnews.com/ [V] |
| RHS | **No evidence of one.** `gardenplanner.rhs.org.uk` does not resolve; neither GrowVeg's about page nor the company site names the RHS; the RHS's own product is the separate RHS Grow app | https://www.growveg.co.uk/about.aspx [V]; https://www.growinginteractive.com/ [V] ("Working with leading gardening brands", no names in the page text) |
| Charles Dowding's garden planner | Reported as built on GrowVeg | Search listing of https://charlesdowding.co.uk/products/charles-dowdings-garden-planner-app [U]; the site answered 429 to a direct request |

So research 01's "RHS/Suttons white-labels unverified" resolves to: Suttons confirmed, RHS not found. None of the white-labels needs its own teardown: they are the same product.

### 2.3 Fryd (Germany)

Source: Fryd's own support pages at https://fryd.app/en/support (the old support.fryd.app address now redirects there). Research 08 §7 had the titles only; the answers were read this time. All [V].

| Topic | What Fryd says | Evidence |
|---|---|---|
| Where tasks come from | "we've stored tasks for the life cycle of every plant, and we also take your site factors (such as your soil conditions) and the current weather into account"; tips can differ by variety | https://fryd.app/en/support/how-does-fryd-know-what-to-do-in-my-garden-beds |
| Cadence | "weekly reminders and instructions right up to harvest" | https://fryd.app/en/support/what-features-does-fryd-include |
| Grouping | Tasks can be sorted "by activity or by plant" | https://fryd.app/en/support/how-are-tasks-grouped |
| Snooze | "you can push a task back by one week ... You can move it more than once" | https://fryd.app/en/support/can-i-move-tasks |
| Re-timing a crop | Edit the sowing or planting-out date in the season overview, paid tier only | Same article |
| Muting | Whole categories can be turned off: weeding, mulching, "watering reminders or fertilizing tips" | https://fryd.app/en/support/can-i-thin-out-the-task-list |
| Own tasks | Title, notes, optional link to an own variety; timing is "a fixed calendar date or a certain number of days after the sowing date" | https://fryd.app/en/support/can-i-create-my-own-tasks |
| Watering amounts | Declined outright: "Unfortunately no, we can only give you rough guidance. We don't know your microclimate"; the user is told to do a finger test | https://fryd.app/en/support/can-fryd-tell-me-exactly-how-much-to-water |
| Weather | A location is stored per planting plan "To automatically receive weather information for your garden" | https://fryd.app/en/support/how-do-i-store-my-bed-location-in-the-app |
| Rotation | Not shipped. Paid features list "Multi-year crop rotation planning (coming soon)"; the planting score lists "Crop rotation (coming soon)" | https://fryd.app/en/support/what-features-does-super-fryd-offer ; https://fryd.app/en/support/how-do-we-work-out-the-companion-planting-score |
| Planting score | A 0 to 100% score from neighbours, soil, light, space and season | Score article above |
| Follow-on crops | "Preceding and follow-on crop planning" is paid | Super Fryd article above |
| Devices and sync | iOS and Android apps plus a browser version; sync needs an account | https://fryd.app/en/support/which-devices-can-i-use-fryd-on |

Reading: research 01 said Fryd had "rotation suggestions ... paywalled". In fact rotation is still marked "coming soon" on both pages that mention it. Fryd's one clear lesson for us is its honest refusal on watering: the best-looking planner tells users it cannot know how much to water. That is the gap the per-bed water balance fills.

## 3. Feature-request boards

Research 08 found one public board (Seedtime's, already suspended) and no others. This pass looked again for every planner named in research 01 and 08: the vendor's own site and help pages were read for a link to a board or roadmap, and the web was searched for each product name with "feature requests", "roadmap" and the names of the hosted board services.

**Headline.** A public, votable request board is rare among garden planners, and the ones that existed are closing. Of the six products named in the brief, none has a board that can be read on the open web today. Four boards or request lists found for other products have been suspended, deleted or taken down. What can still be read is (a) a search engine's extract of Seedtime's old roadmap, with request counts, (b) vendors' own statements of what was "most requested", (c) one irrigation community with public like counts, and (d) release notes and roadmaps, which show what the requests turned into.

### 3.1 Where each product collects requests

| Product | Where requests go | Readable today? | Evidence |
|---|---|---|---|
| Seedtime | Was a public roadmap and request board on a hosted service. It now answers 503: "This service has been suspended by its owner." Requests now go through the in-app chat, which is private | **Suspended.** A search listing still shows part of the old page (section 3.2) | https://seedtime.nextplease.io/ [V]; https://help.seedtime.us/en/articles/5436492-feedback-bug-reports-and-feature-requests (29 May 2025) [V] |
| Planter | A "feature requests tool" inside the app, with voting: "Upvote existing requests to have them prioritized sooner" | **Exists but not readable as a page.** The list is drawn by the app at `planter.garden/app/requests`; the address returns only the app's loading shell. It can be read by anyone who opens the web app (see file 00 section 5) | https://planter.garden/docs/connect/requests [V]; https://planter.garden/app/requests [V, shell only] |
| Fryd | Email to support; the "Community" page is a gardening question board, not a request board | No board | https://fryd.app/en/community [V]; the email route is from the App Store listing https://apps.apple.com/app/id1492138640 [U] |
| VegPlotter | A private "feature request list" that the vendor mentions in replies to reviews. The site's "Community" link redirects to the product's subreddit, which is closed to this environment | No board | Replies seen in a search listing of https://www.trustpilot.com/review/vegplotter.com [U]; https://vegplotter.com/community [V, redirect only] |
| GrowVeg | Support messages; no public list. A help-centre search for "feature request" returns no such article | No board. Users' requests are in their Feefo reviews: see file 14 section 3.1 | https://intercom-help.eu/garden-planner/en/?q=feature+request+suggestion [V] |
| From Seed to Spoon | Email to a support address given on the home page | No board. The site reset the connection on two later requests today | https://www.seedtospoon.net/ [V, read at 14:07 UTC] |
| Permapeople | Email, a Discord server, and (in 2021) a one-off vote linked from its newsletter | No board; the newsletters say what was most requested (section 3.2) | https://buttondown.com/permapeople/archive/what-should-we-build-next/ (10 March 2021) [V] |
| Garden Sketchbook (ornamental design, one developer) | A public roadmap page with target quarters and a contact link. No voting | **Readable** (section 3.3) | https://gardensketchbook-www.pages.dev/roadmap [V] (the page names https://gardensketchbook.com/roadmap as its home) |
| Seedleaf | A help-desk article, "User Requests and Future Features" (2022) | **Gone**: the help desk answers 404 | https://seedleaf.freshdesk.com/support/solutions/articles/72000566266-user-requests-and-future-features [V for the 404; the title is from a search listing, U] |
| GardenPuzzle | A UserVoice forum | **Deleted**: "This UserVoice Feedback Portal is no longer active." | https://gardenpuzzle.uservoice.com/forums/28141-general-forum (HTTP 410) [V] |
| Hedira (houseplant care) | A Canny board | **Gone**: "There's no Canny workspace at this address." A search listing still shows its top request | https://hedira.canny.io/ (HTTP 404) [V] |
| Rachio (irrigation controllers) | A "Product Suggestions" category on its community forum: 964 topics, 5,203 posts. Likes and views are public; there is no vote count and no status field | **Readable** as JSON (section 3.2) | https://community.rachio.com/categories.json [V] |
| Jninty, Growstuff, OpenFarm (open source) | Issue trackers on github.com | **Closed to this session** (repository access is limited to this project). See file 00 section 5 | https://github.com/HapiCreative/jninty (403 from the session's own policy) [V] |

### 3.2 Requests with counts

**Seedtime's old roadmap, as a search engine extracted it [U].** The board itself cannot be read. Three search listings of `https://seedtime.nextplease.io/` were compared; the counts below are the ones on which two of the three agree, or which only one gives (marked †). The page had "Next up" and "Later" columns; which column each item sat in is uncertain. Treat the numbers as rough.

| Request, as titled on the board | Customer requests | What Seedtime's site shows now [V] |
|---|---|---|
| Crop data tracking | 86 † | "Records & Analytics NEW: Harvest logs and numbers" |
| Create the ability to add custom tasks | 85 | "Task list: Your week, compiled" |
| Create a way to organize seeds | 71 | "Inventory: Seeds and supplies on hand" |
| Add perennials, fruit trees, and edible plants | 67 | Not stated on the pages read |
| Differentiate planned crops from actually planted crops | 66 † | Not stated on the pages read |
| Add ability to enter real world frost data | 28 | "Weather NEW: Forecast and historical data" |
| Crop settings and info (germination temperature, sowing depth, spacing) | 21 † | Spacing and days to maturity "come pre-filled from 9,705+ built-in varieties" |
| Freeze and weather warnings by location | 20 † | "Weather NEW" (as above) |
| Info tooltips on task-list items | 13 † | Not stated |
| Zones for cold frames and row-cover areas | not shown | Not stated |

The right-hand column is from the feature menu on https://seedtime.us/ and from https://seedtime.us/pages/features-layout [V].

**What vendors themselves say was most requested [V]**

| Product | Their words | Date | Evidence |
|---|---|---|---|
| Permapeople planner | "Undo/redo was the most requested one and it is finally there." | 19 January 2025 | https://buttondown.com/permapeople/archive/permapeople-newsletter-26/ |
| Permapeople planner | "The most requested feature has been built: you can now draw additional structures in your plans!" (polygons for houses and beds) | 10 November 2023 | https://buttondown.com/permapeople/archive/new-functions-and-design/ |
| Permapeople data | "We got so many requests for API access and we couldn’t keep up with them." Keys are now self-service | 19 January 2025 | Newsletter 26, above |
| Hedira [U] | "Calendar view with reminders" was the top request with 178 votes; "recommend plants for my room" had 43 | Before the board closed | Search listing of https://hedira.canny.io/ |

**Watering requests on Rachio's community [V].** This is not a planner, but it is the one place where users of a weather-driven water balance say in public what they want changed. Ranked by likes; no vendor status is shown on any of them.

| Request | Likes | Views | First posted | Evidence |
|---|---|---|---|---|
| "Don't Kill the Rachio Web App" (keep a full web interface beside the phone app) | 113 | 4,612 | May 2022 | https://community.rachio.com/c/product-suggestions/5/l/top.json?period=all |
| "History of Water Usage by Zone" | 39 | 4,863 | July 2016 | Same list |
| "Manually Enter/Override Rain Amounts" | 12 | 2,668 | July 2016 | https://community.rachio.com/t/manually-enter-override-rain-amounts/5552 |
| "Keep history in calendar view?" | 12 | 909 | August 2019 | Top list above |
| "Adding notes to Zones" | 11 | 951 | August 2018 | Top list above |
| "Why Is the Watering History Still So Useless After All These Years?!" | 7 | 349 | August 2025 | https://community.rachio.com/c/product-suggestions/5/l/votes.json |
| "Flex Daily: Don’t credit soil moisture from predicted rain, only from actual recorded rainfall" | 7 | 177 | June 2026 | https://community.rachio.com/t/flex-daily-don-t-credit-soil-moisture-from-predicted-rain-only-from-actual-recorded-rainfall/42530 |

Two of these speak directly to the per-bed water balance. The 2016 request: "Can the app be updated to allow manually entry rain amount?", because the nearest station and the garden disagree; a reply adds "a single button in the app to “fill all zones”" for after a soaking. The 2026 request asks the product to keep skipping a watering when rain is forecast, but "don’t credit the soil moisture balance until rainfall is actually recorded".

### 3.3 What the requests turned into: roadmaps and release notes read this session

| Product | Item | Date | Status | Evidence |
|---|---|---|---|---|
| Planter | "Tap mode for placing plants"; "Keyboard, screen reader, and high-contrast support" | 21 October 2026 | Shipped | https://planter.garden/release-notes [V] |
| Planter | "Tasks setup wizard and schedules that adjust as you go"; then "Tasks follow updates to their plant's dates, keeping this season's dates" | 21 October and 13 November 2026 | Shipped | Same page [V] |
| Planter | "Smoother zooming in large gardens"; "Dragged plants stay under your finger in large gardens"; "Zoom in further on large gardens" | August to October 2026 | Shipped (as fixes) | Same page [V] |
| Planter | Gardens 2.0: round, oval and tower shapes, intercropping, several beds in one layout, row planting, a garden compass | 22 July 2026 (out of beta 13 November 2026) | Shipped | Same page [V] |
| Planter | "Tasks is now a primary tab, with new week and month views" | 22 December 2026 | Shipped | Same page [V] |
| Planter | Seed Box: sort by plant and category; "Germination temperatures"; a map, then a place search, to pick the frost-date location; "Ability to remove frost dates" | August 2025 to August 2026 | Shipped | Same page [V] |
| Planter | The request tool itself: "Upvotes were landing on the wrong feature request" (fixed); "Report requests and comments" | 8 August and 28 October 2026 | Shipped | Same page [V] |
| GrowVeg | Seed Inventory with CSV import (research 08 had it as "coming soon") | February to June 2026 | Shipped | Section 2.1 [V] |
| Seedtime | Garden Blocks ("Done-for-you crop plans"), Weather, Records & Analytics, all flagged "NEW" in the site menu | 2026 | Shipped | https://seedtime.us/ [V] |
| VegPlotter | "Timeline" is now a top-level menu item (a yearly view of the jobs schedule) | By December 2026 | Shipped | https://vegplotter.com/ [V] |
| Fryd | "Multi-year crop rotation planning (coming soon)" | Read 23 December 2026 | Promised | Section 2.3 [V] |
| Garden Sketchbook | Photo backdrop for the 3D scene (target Q2 2026); expanded plant library (target Q3 2026) | Read 23 December 2026 | "In Progress" | https://gardensketchbook-www.pages.dev/roadmap [V] |
| Garden Sketchbook | Garden templates; plant suggestions by AI | Same | "Planned" | Same page [V] |

### 3.4 What the most-requested items show

1. **The biggest counts are for recording what really happened.** On the one planner board with numbers, "crop data tracking" (86), custom tasks (85) and telling planned crops from actually planted ones (66) outrank everything about drawing. That matches research 06 and 07, and it is what this product's observations, journal and "actual versus planned" dates are for.
2. **A seed box is now expected.** "Organize seeds" had 71 requests at Seedtime; Seedtime, GrowVeg (2026) and Planter (2025 to 2026) have all since shipped or reworked a seed inventory, and GrowVeg added import from the grower's own spreadsheet. A seed box with stock is the going rate in 2026, and import from a spreadsheet is the detail that the benchmark thought worth building.
3. **Perennials and fruit trees are asked for by planner users** (67 at Seedtime), and Fryd lists perennial rotation as coming. Most planners are still built round annual vegetables. An allotment with fruit needs both from the start.
4. **Frost dates must be correctable by the grower.** "Enter real world frost data" (28) and "freeze and weather warnings by location" (20) were on Seedtime's list; Planter has since added a map, a place search and a way to remove frost dates altogether.
5. **A water balance loses trust when it believes the forecast.** Rachio's users ask for rain to be credited only once it has fallen, for a manual rain entry when the station is wrong, and for one button to say "everything is full". Fryd avoids the problem by declining to give amounts at all (section 2.3). For this product: forecast rain may postpone a prompt, but only recorded rain should fill a bed's balance, and the owner needs a one-tap correction after real rain or a real soaking.
6. **Undo, and drawing arbitrary shapes, were a visual planner's most requested features** (Permapeople, twice). Both are basic to a map editor and easy to leave late.
7. **Planter's 2026 notes read like a list of what a phone map editor gets wrong first:** dragging under the finger on large plans, zoom range, a tap alternative to dragging, tasks that go stale when dates move, and unit conversions. Each is already a house rule or a named risk here; the notes are evidence that they are real.
8. **Public boards do not last.** Four of the boards or request lists found have closed, and Seedtime moved to private chat. Nothing here suggests a single-user tool needs a board. It does mean competitor requests will get harder, not easier, to read in future passes.

## 4. Platform facts

All [V] on 23 December 2026 unless marked. The newest Safari is 27.3, released 14 December 2026 (https://webkit.org/blog/18661/webkit-features-for-safari-27-3/); caniuse lists iOS Safari up to 27.3 and Chrome up to 162. caniuse and MDN figures below were read from the projects' own data files (`Fyrd/caniuse` and `mdn/browser-compat-data` on raw.githubusercontent.com), which are what the public pages render.

### 4.1 Is storage separate between the browser tab and the Home Screen app?

| Platform | Answer | Evidence |
|---|---|---|
| iOS and iPadOS | **Yes, fully separate.** Data typed into a Safari tab is not in the Home Screen app, and the reverse | WebKit's tracking-prevention policy: "the website data of home screen web applications is kept isolated from Safari" https://webkit.org/tracking-prevention/ [V]. web.dev (updated 23 Sep 2024): "it creates a new storage container, and nothing is shared between the PWA and mobile Safari" https://web.dev/articles/storage-for-the-web [V] |
| iOS, more than one Home Screen copy | Each copy is its own empty database | "Each installation has its own isolated storage and is treated as a different application." https://web.dev/learn/pwa/installation [V] |
| macOS Dock app | Separate; only cookies are copied once, at the moment of adding | "Safari does not copy over any other kind of local storage." (18 Sep 2023) https://webkit.org/blog/14445/webkit-features-in-safari-17-0/ [V] |
| Android, Chrome | Shared with the Chrome tab. A WebAPK "can't be installed twice"; home-screen shortcuts "use the same storage" | https://web.dev/learn/pwa/installation [V] for the quoted words; that a WebAPK reads the same origin storage as the tab is [U] (general knowledge, no sentence found that says it outright) |

Nothing in the Safari 26.x or 27.x release notes changes this (Apple's release-notes JSON for 26.4, 26.5, 27 and 27.3 was searched for "Home Screen", "web app" and "storage") [V].

**For the product.** The first-run flow on iOS must get the owner into the Home Screen app *before* any real data is entered, and the app should tell a tab session apart from an installed session (`display-mode: standalone`) and say so. Moving data from tab to app is export then import, exactly as research 05 §9 guessed.

### 4.2 Eviction and persistent storage

| Question | Answer | Evidence |
|---|---|---|
| Safari tab, not installed | All script-writable storage is deleted "after seven days of Safari use without user interaction on the site": IndexedDB, LocalStorage, service worker registrations and cache | (24 Mar 2020) https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ [V]. MDN (modified 5 Jan 2026) says proactive eviction "happens only in Safari" https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria [V] |
| Home Screen app on iOS | Exempt from the seven-day rule | "The first-party domain of home screen web applications is exempt from ITP's 7-day cap on all script-writeable storage" https://webkit.org/tracking-prevention/ [V] |
| Is installed-app data ever cleared after inactivity? | Not by design. The one cap that remains is on cookies written by JavaScript | WebKit engineer, 2 Mar 2022: "Non CNAME-cloaked server-set cookies and HTML storage should not be deleted for the main domain of Home Screen web apps." https://bugs.webkit.org/show_bug.cgi?id=237350 [V] |
| Can data still be lost when installed? | Yes, under disk pressure: eviction is by whole origin, least recently used first, unless the origin "has active page at the time of eviction, or its storage is in persistent mode" | (10 Aug 2023) https://webkit.org/blog/14403/updates-to-storage-policy/ [V] |
| Quota | Up to 60% of disk per origin in a browser app; a Home Screen app "has the same origin quota and overall quota" | Same post [V] |
| `persist()` in WebKit | No prompt; "WebKit currently grants a request based on heuristics like whether the website is opened as a Home Screen Web App." Supported from Safari 15.2 | Same post [V]; MDN data [V] |
| `persist()` in Chrome | No prompt; granted or silently denied on engagement, "Has the site been installed or bookmarked?" and notification permission. A denied request can be repeated later | https://web.dev/articles/persistent-storage [V] |
| When to call it | "when you save critical user data", ideally inside a user gesture, not on page load | Same page [V] |
| Deleting the icon | "Deleting the icon may not clear the storage that a PWA is using." On iOS, removing the Home Screen app removes its data ([U], general knowledge) | https://web.dev/learn/pwa/installation [V] |

Safari storage bugs fixed recently, which matter to a Dexie app that keeps the only copy of the data:

| Fixed in | Bug, in Apple's words | Why it matters here |
|---|---|---|
| Safari 26.5 | "IndexedDB connections could become permanently broken until the page was reloaded" | Catch a failed open or transaction and offer a reload instead of a blank screen. https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes [V] |
| Safari 27 | "IndexedDB could incorrectly return a version 0 database after an abort during the initial `onupgradeneeded` event" | Migrations must never throw on first open; test the upgrade path in WebKit. https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes [V] |
| Safari 27 | "IndexedDB transactions could be blocked for an extended period before starting when another page's transaction was suspended in the background" | Keep transactions short; do not leave one open across an `await` on the network. Same page [V] |
| Safari 27.3 | An IndexedDB `put()` that fails a unique index constraint ended up "leaving the object store with neither the old nor the new record" | **Data loss on every iPhone below 27.3.** Avoid unique secondary indexes (`&field` in Dexie) in the schema; enforce uniqueness in `repo.ts`. https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes [V] |
| Safari 27.3 | `QuotaExceededError` now carries `quota` and `requested` | A clear "storage is full" message is possible. https://webkit.org/blog/18661/webkit-features-for-safari-27-3/ [V] |

### 4.3 Install prompts

| Platform | What happens | Evidence |
|---|---|---|
| iOS and iPadOS | No prompt and no install event. "A browser prompt to install your PWA doesn't exist On iOS and iPadOS." The user goes Share, then Add to Home Screen | https://web.dev/learn/pwa/installation [V] |
| iOS and iPadOS 26 and later | "By default, every website added to the Home Screen opens as a web app." The user can switch "Open as Web App" off. "there are now zero requirements for "installability" in Safari" | (15 Sep 2025) https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ [V] |
| iOS 16.4 and later | Add to Home Screen also works from the Share menu of Chrome, Edge, Firefox and Orion | https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable [V] |
| Android, Chrome and Samsung Internet | `beforeinstallprompt` fires once the criteria are met: not already installed; one tap and 30 seconds on the page; HTTPS; a manifest with a name, 192 px and 512 px icons, `start_url` and a standalone-type `display`. No service worker is listed | https://web.dev/articles/install-criteria [V] |
| `beforeinstallprompt` support | Chrome 44, Samsung Internet 5; not Safari, not Firefox; non-standard | MDN data [V] |
| Android without Google services, Firefox | A browser-badged shortcut that opens in the browser, not an app | MDN page above [V] |

Still true on iOS: Notification, Push and Badge exist only when the manifest sets a non-default `display` and the page runs from the Home Screen (MDN data: the `Notification` interface "is undefined, unless the page is a web app saved to the home screen") [V]. So the manifest still matters even though install no longer needs it.

### 4.4 Notifications and badges

| Capability | iOS and iPadOS | Android (Chrome) | Evidence |
|---|---|---|---|
| Ask permission | Home Screen app only, and only "in response to direct user interaction" | From a tap; any tab or installed app | (16 Feb 2023) https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ [V] |
| Push while closed | Web Push from 16.4, Home Screen app only. caniuse still marks iOS Safari 27.3 partial: "Requires website to first be added to the Home Screen." Declarative Web Push from 18.4 | Push API since Chrome 50 | https://caniuse.com/push-api [V, data file]; (31 Mar 2025) https://webkit.org/blog/16574/webkit-features-in-safari-18-4/ [V] |
| Push needs a server | **Yes on both.** Something must send the push at the right moment; a static host cannot | Same | Follows from the Push API design; see the next row |
| Scheduled local notification with no server | Not available | Not available: "The development of Notification Triggers API ... has ended." | https://developer.chrome.com/docs/web-platform/notification-triggers [V] |
| Notification while the app is open | `showNotification()` from the service worker, 16.4, Home Screen app | `showNotification()` only; the `Notification` constructor does not work on Android | MDN data [V] |
| App icon badge | `setAppBadge()` from 16.4 for Home Screen apps; it shows only after notification permission: "Once a user gives permission to allow notifications, the icon on the Home Screen will immediately display the current badge count." The count can be set while the app is in the foreground | `setAppBadge()` is **not supported** on Chrome for Android | WebKit post above [V]; MDN data [V] |

**For the product.** With no server, nothing can alert the owner while the app is closed, on either platform. Frost and watering warnings therefore live on the Today screen at open, and a badge on iOS can show the count left from the last open. Real push is a Release 3 item that arrives with the self-hosted server. A calendar file (.ics) for date-based jobs is the only server-free route to a reminder that fires when the app is shut.

### 4.5 Wake lock and haptics

| Capability | iOS and iPadOS | Android | Evidence |
|---|---|---|---|
| Screen Wake Lock | Safari tab from 16.4; Home Screen app from 18.4: "The Screen Wake Lock API now also works in Home Screen Web Apps on iOS and iPadOS 18.4." | Chrome 84 | Safari 18.4 post [V]; https://caniuse.com/wake-lock [V, data file] |
| `navigator.vibrate()` | Not supported, up to iOS Safari 27.3 | Chrome for Android 32 onward; "Beginning in Chrome 60, this method requires a user gesture." Firefox for Android accepts the call but "no vibration takes place" | https://caniuse.com/vibration [V, data file]; MDN data [V] |
| Switch tick | iOS 18 added a tick when the user taps a switch: "WebKit for Safari on iOS 18 adds haptic feedback for `<input type=checkbox switch>`." | Not applicable | (16 Sep 2024) https://webkit.org/blog/15865/webkit-features-in-safari-18-0/ [V] |
| Triggering that tick from script | One tool site says it worked on iOS 17.4 to 26.4 and that "Apple patched the underlying behavior in iOS 26.5". Apple's Safari 26.5 release notes do not mention it | Not applicable | https://rapidtoolset.com/en/tool/ios-haptics-tester [V that the site says so]; https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes [V, no mention]. **Still unknown** without a device |

**For the product.** Wake lock is safe to ship on both platforms. Haptics: Android only, inside a tap handler; on iOS use real switch controls where a switch is the honest control and expect nothing else.

### 4.6 Background work

| API | iOS and iPadOS | Android (Chrome) | Evidence |
|---|---|---|---|
| Background Sync (one-off) | Not supported, up to 27.3 | Chrome 49 | https://caniuse.com/background-sync [V, data file] |
| Periodic Background Sync | Not supported | Chrome 80, and "the permission is granted only to an installed web app that has been launched as a separate application"; frequency depends on the site's engagement score | https://developer.mozilla.org/en-US/docs/Web/API/Web_Periodic_Background_Synchronization_API [V] |
| Service worker static routing | Safari 27 | Chrome | https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes [V] |

**For the product.** All weather fetching and state replay happens when the app is opened or returns to the foreground (`visibilitychange`). Periodic sync is an optional Android-only nicety and must never be the only path.

### 4.7 View transitions

| Kind | Chrome | Safari and iOS Safari | Firefox | Evidence |
|---|---|---|---|---|
| Same document (`document.startViewTransition`) | 111 | 18.0 | 144 | https://caniuse.com/view-transitions [V, data file] |
| Cross document (`@view-transition`) | 126 | 18.2 | 162 | https://caniuse.com/cross-document-view-transitions [V, data file] |

A hash-routed single-page app needs only the same-document kind, which every current engine has. Safari 27 fixed "inserting a CSS rule while a view transition is active causing the group animation to snap to its final state" and Safari 26.2 fixed clipping of fixed and sticky content during transitions, so keep transitions simple and test in WebKit (https://webkit.org/blog/18325/webkit-features-for-safari-27-0/, https://webkit.org/blog/17640/webkit-features-for-safari-26-2/) [V].

### 4.8 Gestures, layout and other Safari fixes that touch the map

| Fixed in | Item, in Apple's words | Relevance |
|---|---|---|
| Safari 26.5 | "calling preventDefault() on pointerdown events did not prevent page scrolling when only passive touch event listeners are installed" | Before 26.5 a Pointer Events map could still scroll the page. Keep `touch-action: none` on the map surface and do not rely on `preventDefault()` alone [V] |
| Safari 26.5 | "pinch-to-zoom could cause web content to jump or disappear on some websites" | A reason to own the pinch inside the map and to block page zoom there [V] |
| Safari 27 | "calling `preventDefault()` during a `pointerdown` event to correctly suppress `mousedown` and `mouseup` events on iOS" | Use Pointer Events only; do not mix in mouse handlers [V] |
| Safari 27 | "an SVG filter applied via CSS to an element positioned below the viewport rendered a spurious black square" | Supports the house rule of no SVG `<filter>` in the map scene [V] |
| Safari 27 | "service worker registrations to be unregistered when the main script is missing" | A deploy that 404s `sw.js` now drops the worker on Safari; keep the file name stable [V] |
| Safari 27.3 | "Home Screen web apps showed an overly pronounced blur at the top of the screen" | Cosmetic; explains odd status-bar screenshots on 27.0 to 27.2 [V] |
| Safari 27.3 | New `interactive-widget` viewport key, `closedby` on dialogs, `popover="hint"` | Bottom sheets and the on-screen keyboard can be handled with platform features (https://webkit.org/blog/18661/webkit-features-for-safari-27-3/) [V] |

Source for the table: Apple's Safari 26.5, 27 and 27.3 release notes (URLs in §4.2).

Not recovered: whether `overscroll-behavior: none` fully stops pull-to-refresh in an installed Chrome app and rubber-banding in an iOS Home Screen app; whether safe-area insets misbehave in iPadOS 26 windowed mode; whether double-tap zoom is fully suppressed by `touch-action` on current iOS (the 2020 bug at https://bugs.webkit.org/show_bug.cgi?id=218015 is still a public open report). These need a real device (see file 00 §5).

### 4.9 SQLite in the browser on a static host that cannot set headers

| Statement | Status | Evidence |
|---|---|---|
| The standard `opfs` VFS needs SharedArrayBuffer, which needs COOP and COEP response headers | **Confirmed** | "Without these headers, the SharedArrayBuffer will not be available, so the OPFS VFS will not load." https://sqlite.org/wasm/doc/trunk/persistence.md [V]. caniuse: SharedArrayBuffer "Requires cross-origin isolation" in every engine https://caniuse.com/sharedarraybuffer [V, data file] |
| So SQLite cannot persist on GitHub Pages | **Corrected.** SQLite ships a second VFS for exactly this case | "clients which value performance more than concurrency, or are unable to set the COOP/COEP response headers, should use the "opfs-sahpool" VFS" (added in SQLite 3.43). Same page [V] |
| Limits of `opfs-sahpool` | One connection per origin at a time: "initializing it twice, e.g. via two tabs to the same origin, will fail for the second"; worker thread only; Safari 16.4 or later | Same page [V] |
| Safari support for the standard VFS | "Safari versions less than version 17 are incompatible with the current OPFS VFS implementation" | Same page [V] |
| A newer `opfs-wl` VFS (SQLite 3.53.0) uses Web Locks but still needs the headers and `Atomics.waitAsync()` | New fact | Same page [V] |

**For the product.** Research 05's choice of Dexie stands, but for a different reason than the one given: SQLite *is* possible on GitHub Pages through `opfs-sahpool`; it costs a worker, a single-tab lock and a WASM download, and buys nothing a 125 m² plot needs. Keep it as the documented fallback if query needs outgrow IndexedDB.

### 4.10 Dexie Cloud: self-hosting terms

| Question | Answer | Evidence |
|---|---|---|
| Can it be self-hosted? | Yes, but only as bought software: "available both as a cloud service and as a on-premise licensed software with source included and private git repo access" | https://dexie.org/docs/cloud/premium-software [V] |
| What does the server need? | A Node app (`dexie-cloud-server`) and PostgreSQL | Same page [V] |
| Price of self-hosting | The on-premises "Enterprise" licence with full source is listed at "€7,995 forever"; a lower "Business" on-premises tier exists (its price was not captured) | https://dexie.org/pricing [V] |
| Free hosted tier | "€0 per month", "3 production users", "100 MB storage" (25 MB object data plus 75 MB blobs), 10 connections, 20 requests a second | Same page [V] |
| Paid hosted tier | From "€3 per month for 25 seats" | Same page [V] |

**For the product.** Self-hosted Dexie Cloud is not free and not small, so it is not the sync route for this project. The hosted free tier would technically fit one user, but it puts the data on someone else's server and needs an account, which the scope rules out. The hand-rolled Hono and SQLite server in research 05 remains the plan.

### 4.11 GitHub Actions named in research 05

Read from each action's own repository files on 23 December 2026 (`package.json` and README on the default branch) [V]:

| Action | Tag in research 05 | Current | Verdict |
|---|---|---|---|
| actions/checkout | `@v7` (v7.0.1) | 7.0.1; README uses `@v7` | Confirmed |
| actions/setup-node | `@v7` (v7.2.0) | 7.2.0; README uses `@v7` | Confirmed |
| actions/upload-artifact | `@v7` "major tag unverified" | 7.0.2; README uses `@v7` | Confirmed |
| JamesIves/github-pages-deploy-action | `@v4` "version tag unverified" | 4.9.0; README uses `@v4`; `clean-exclude` and `force` are real options, and `force` "is turned on by default" | Confirmed |
| peaceiris/actions-gh-pages | `@v4` (v4.1.0), `keep_files: true` "[option name unverified]" | 4.1.0; README uses `@v4`; the option is `keep_files` | Confirmed |
| rossjrw/pr-preview-action | `@v1` (v1.8.2) | README uses `@v1`; `qr-code` is "Enabled by default"; `umbrella-dir` default `pr-preview` | Confirmed (patch version not re-read) |
| actions/upload-pages-artifact, actions/deploy-pages | Not used in 05 | READMEs show `@v3` and `@v4` | For reference only |

One difference to note: the preview action's README recommends `concurrency: preview-${{ github.ref }}` (one group per pull request). Research 05 uses one shared group with the deploy workflow so that pushes to `gh-pages` never race; that is this project's own choice and is still sound.

Sources: https://raw.githubusercontent.com/actions/checkout/main/package.json, https://raw.githubusercontent.com/actions/setup-node/main/package.json, https://raw.githubusercontent.com/actions/upload-artifact/main/package.json, https://raw.githubusercontent.com/JamesIves/github-pages-deploy-action/dev/README.md, https://raw.githubusercontent.com/peaceiris/actions-gh-pages/main/README.md, https://raw.githubusercontent.com/rossjrw/pr-preview-action/main/README.md.

### 4.12 Accessibility wording and licences

| Item | Earlier | Now | Evidence |
|---|---|---|---|
| WCAG 2.5.7 Dragging Movements (AA) | 04 §1, from memory | Confirmed: "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging, unless dragging is essential" | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html [V] |
| WCAG 2.5.1 Pointer Gestures (A) | 04 §1, from memory | Confirmed: multipoint or path-based gestures need a single-pointer alternative | https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html [V] |
| Apple's 44 pt target | 04 §6, page did not render | Confirmed: iOS and iPadOS default control size 44x44 pt, minimum 28x28 pt | https://developer.apple.com/design/human-interface-guidelines/accessibility [V, from the page's JSON] |
| Inter, IBM Plex | 04 §4, OFL from memory | Confirmed: SIL Open Font License 1.1 | https://raw.githubusercontent.com/rsms/inter/master/LICENSE.txt, https://raw.githubusercontent.com/IBM/plex/master/LICENSE.txt [V] |
| Figtree, Fraunces (the fonts in use) | 04 §4, [P] | Confirmed: SIL Open Font License 1.1 | https://raw.githubusercontent.com/erikdkennedy/figtree/master/OFL.txt, https://raw.githubusercontent.com/undercasetype/Fraunces/master/OFL.txt [V] |
| Lucide icons (in use) | Not checked | ISC licence | https://raw.githubusercontent.com/lucide-icons/lucide/main/LICENSE [V] |

### 4.13 Earlier statements about the platform: confirmed, corrected or still unknown

| Statement | Where | Verdict | Basis |
|---|---|---|---|
| "Home Screen app and Safari tab keep separate storage on iOS [unverified]" | 05 §9 | **Confirmed** | §4.1 |
| "installed app storage is isolated from Safari [V]" | 04 §7 | Confirmed, now with a WebKit source | §4.1 |
| "Reports conflict on whether data in an installed web app is ever cleared after inactivity" | 05 §3 | **Corrected**: WebKit says HTML storage of a Home Screen app is not deleted for inactivity; only JavaScript-set cookies are capped at seven days. Disk-pressure eviction still applies unless storage is persistent | §4.2 |
| "Script-set cookies are still capped at 7 days even when installed [P]" | 04 §7 | Confirmed | §4.2 |
| "local-only data is unsafe. Sync to the server as the source of truth" | 04 §7 | **Corrected in part**: unsafe in a Safari tab; in the Home Screen app with `persist()` granted it is as safe as any single device. A second copy (export or sync) is still needed against loss of the phone | §4.2 |
| "Since iOS/iPadOS 26, every site added to the Home Screen opens as a web app by default" | 04 §7 (secondary source) | Confirmed by WebKit | §4.3 |
| "iOS: Web Push only for Home Screen web apps (16.4+), plus App Badging; Declarative Web Push since 18.4; no Background Sync / Periodic Sync" | 04 §7 (secondary source) | Confirmed, and still true at 27.3. Added: the badge needs notification permission; Android Chrome has no badge API | §4.4, §4.6 |
| "Screen Wake Lock ... supported on iOS 16.4+, installed web apps from 18.4" | 04 §2 | Confirmed | §4.5 |
| "navigator.vibrate() ... Works on Chrome Android [U]" | 04 §7 | Confirmed (needs a user gesture) | §4.5 |
| "One tool site claims Apple patched programmatic use in iOS 26.5 [U]" | 04 §7 | **Still unknown**: the site does say so; Apple's notes do not | §4.5 |
| "Whether this fully suppresses pull-to-refresh ... needs a device test [U]" | 04 §7 | Still unknown | §4.8 |
| "One report says insets misbehave in iPadOS 26 windowed mode [U]" | 04 §7 | Still unknown (single blog post; not an iPhone concern) | §4.8 |
| "Legacy reports show iOS ignoring `touch-action` for double-tap zoom [P, dated 2020]" | 04 §1 | Still unknown on current iOS; related Pointer Events fixes landed in 26.5 and 27 | §4.8 |
| "call `preventDefault()` on Safari's `gesturestart` ... [unverified detail, standard practice]" | 05 §2 | Still unknown without a device; keep it as a harmless fallback | §4.8 |
| "the standard OPFS VFS needs SharedArrayBuffer, which needs COOP/COEP headers that GitHub Pages cannot set [unverified]" | 05 §3 | Confirmed for that VFS, **corrected** as a conclusion: `opfs-sahpool` needs no headers | §4.9 |
| "Dexie Cloud ... self-hosting terms are unverified" | 05 §3 | **Recovered**: paid on-premises licence, Node and PostgreSQL | §4.10 |
| "`actions/upload-artifact@v7` # major tag unverified" | 05 §6 | Confirmed (7.0.2) | §4.11 |
| "`JamesIves/github-pages-deploy-action@v4` # version tag unverified" | 05 §6 | Confirmed (4.9.0) | §4.11 |
| "`keep_files: true` [option name unverified]" | 05 §6 | Confirmed | §4.11 |
| "WCAG 2.5.7 ... and 2.5.1 ... [U: criteria cited from memory]" | 04 §1 | Confirmed | §4.12 |
| "Apple's 44 pt figure [U: HIG page did not render]" | 04 §6 | Confirmed | §4.12 |
| "IBM Plex ... [U: OFL from memory]", "Inter ... [U: Inter OFL from memory]" | 04 §4 | Confirmed | §4.12 |
| "Docker Compose option [unverified in detail]" | 05 §7 | Still unknown; not pursued (a Release 3 matter on the owner's machine) | none |
| "Service-worker behaviour on githack was not tested" | 05 §9 | Still unknown; not pursued (research 05 already says not to register a worker there) | none |
| View transitions | Not covered in 04 or 05 | New: usable everywhere for a single-page app | §4.7 |

## 5. Candidate requirements

One row per thing the app should do, store or avoid because of sections 2 to 4. Rows TP-01 to TP-28 are platform facts from section 4, and the "What" column names the part of the app each touches (shell, service worker, storage, map gestures, backup). Rows TP-29 to TP-43 come from the competitor facts and request counts in sections 2 and 3. Value is judged for one grower on an established half plot of about 125 m² with fruit trees and a hedge.

The last column was checked on 24 December 2026 against `docs/05-requirements.md` section 3 (as it stood; it is being edited by another writer), and against `docs/01-product-scope.md`, `docs/02-design.md`, `docs/03-architecture.md`, `docs/04-build-plan.md` and the code on `origin/main`. SUPPORTS names what already covers the row and says where main already does it. NEW means neither the documents nor the code on main do it. "Refines" means the thing exists and this row changes or adds to it.

| Id | What | Evidence (section) | Value | NEW or SUPPORTS |
|---|---|---|---|---|
| TP-01 | **Shell and onboarding.** On iOS the first run gets the owner into the Home Screen app before any real data is entered. The app tells a browser-tab session from an installed one (`display-mode: standalone`) and says which it is. Moving data from tab to app is export then import | 4.1 | High | NEW (refines DATA-02 and package X1). Main plans an install coach (03 §7, package X1), but the first-run flow in 02 §4.5 lists "install to the home screen" fourth on a checklist, after "add what is growing now", and nothing in `src` on main checks for standalone mode |
| TP-02 | **Storage.** Persistent storage is asked for when the owner first saves real data, inside the tap that saves it, and asked again later if it was refused. The result is shown | 4.2 | High | SUPPORTS DATA-02 (refines). Main asks once, on page load (`src/app/App.tsx:28`), and shows the result in Settings (`src/features/settings/BackupSection.tsx:170`). Asking at the save and asking again are not on main |
| TP-03 | **Storage (schema).** No unique secondary index (`&field` in Dexie) in any table; uniqueness is enforced in `repo.ts`. A failed unique `put()` loses the record on every iPhone below Safari 27.3 | 4.2 | High | SUPPORTS: main already complies (no unique secondary index in migrations 001 to 003). The rule is not written in 03-architecture, so a later migration could break it |
| TP-04 | **Storage and shell.** A failed database open or transaction is caught and the owner is offered a reload, not a blank screen | 4.2 | Medium | SUPPORTS in part: main has an error screen with a Reload button (`src/app/ErrorBoundary.tsx:53`). Whether a failed IndexedDB open reaches it was not checked |
| TP-05 | **Storage (migrations).** A migration never throws on first open, and the upgrade path is tested in WebKit as well as in unit tests | 4.2 | Medium | NEW (refines DATA-02). Main has migration unit tests (`src/db/migrations/migrations.test.ts`); no upgrade test in the WebKit end-to-end project was found |
| TP-06 | **Storage.** Transactions are kept short and never stay open across a wait on the network | 4.2 | Medium | SUPPORTS: all writes go through `repo.transaction` (`src/db/repo.ts`), which does no network work. The rule is not written down |
| TP-07 | **Storage and shell.** When storage is full the app says so in plain words, using the quota and requested sizes where the browser gives them | 4.2 | Low | NEW |
| TP-08 | **Backup.** A second copy is always needed, even when installed with persistent storage: the "last backup" age and the weekly nudge stay | 4.2, 4.13 | High | SUPPORTS DATA-02; 03 §7 on main already lists both |
| TP-09 | **Shell (install).** iOS gets a coach, not a prompt: Share, then Add to Home Screen, which also works from other iOS browsers. Android uses the browser's install event when it fires | 4.3 | Medium | SUPPORTS package X1 (iOS install coach, not built yet). Handling the Android install event is not mentioned in the documents or in `src` on main |
| TP-10 | **Shell (manifest).** The manifest keeps a standalone display mode, a name, 192 px and 512 px icons and a start address, because notifications and the badge on iOS depend on it | 4.3 | Low | SUPPORTS: `vite.config.ts` on main already has all four |
| TP-11 | **Shell and Today.** With no server nothing can alert the owner while the app is closed, so frost and watering warnings live on the Today screen at open. Real push arrives only with the self-hosted server | 4.4 | High | SUPPORTS WX-03, TODAY-15, the Release 3 line in 01-product-scope and 03 §8 ("With a server present, it can also ... send push notifications") |
| TP-12 | **Shell.** On iOS an icon badge can show the count of jobs left at the last open, once notification permission is given. Not available on Android Chrome | 4.4 | Low | NEW |
| TP-13 | **Backup and export.** A calendar file of date-based jobs is the only server-free reminder that fires when the app is shut | 4.4 | Medium | SUPPORTS PLAN-18 (priority Could). This fact is an argument for doing it sooner |
| TP-14 | **Shell.** Screen wake lock is safe to offer on both platforms | 4.5 | Medium | SUPPORTS: 02 §6 "Keep screen on" switch; already on main (`src/app/theme.ts:57`) |
| TP-15 | **Map gestures and shell.** Haptics: Android only, inside a tap handler. On iOS use real switch controls where a switch is the honest control and expect nothing else | 4.5 | Low | SUPPORTS: main vibrates on a long press where the browser allows (`src/map/PlotMap.tsx:214`). The documents do not mention haptics |
| TP-16 | **Service worker and weather.** All weather fetching and state replay happens when the app opens or returns to the foreground. Periodic background sync is an Android-only extra and never the only path | 4.6 | Medium | SUPPORTS: 03 §5.2 on main and `src/services/weather/service.ts:399` already do this. Periodic sync is not used |
| TP-17 | **Shell (motion).** Sheet and tab animations can use same-document view transitions with no library; keep them simple and test in WebKit | 4.7 | Low | NEW: 03-architecture on main does not mention view transitions and `src` does not use them |
| TP-18 | **Map gestures.** The map surface sets `touch-action: none`, owns the pinch, blocks page zoom there, and does not rely on `preventDefault()` alone | 4.8 | High | SUPPORTS: 03 §6 on main ("The editor surface sets `touch-action: none`"), `src/map/map.css:19` and the Safari pinch handler at `src/map/surface.ts:446` |
| TP-19 | **Map gestures.** Pointer Events only; no mouse handlers mixed in | 4.8 | Medium | SUPPORTS: 03 §2 on main names native Pointer Events, and no mouse handler was found in `src/map` |
| TP-20 | **Map (scene).** No SVG `<filter>` in the map scene | 4.8 | Medium | SUPPORTS: already a hard rule and in 03 §6 |
| TP-21 | **Service worker.** The worker's file name stays the same across deploys: on Safari 27 a deploy that returns 404 for it unregisters the worker | 4.8 | Medium | SUPPORTS: main uses the PWA plugin's default file name. The rule is not written down |
| TP-22 | **Shell (sheets).** Bottom sheets and the on-screen keyboard can use the `interactive-widget` viewport key, `closedby` on dialogs and `popover="hint"` where they help | 4.8 | Low | NEW (optional) |
| TP-23 | **Map gestures.** Three behaviours still need a real phone: pull-to-refresh and rubber-banding in the installed app, double-tap zoom, and safe-area insets | 4.8, 4.13 | Medium | SUPPORTS packages P1 and X3 (on-device check). Only the owner can do it |
| TP-24 | **Storage.** Dexie stays. SQLite through `opfs-sahpool` is recorded as the fallback if query needs outgrow IndexedDB, with its costs: a worker, one tab at a time and a WASM download | 4.9 | Low | NEW as a note: 03-architecture on main does not mention it |
| TP-25 | **Backup and sync.** Sync stays the hand-rolled server; Dexie Cloud is not used (self-hosting is paid, the hosted tier needs an account) | 4.10 | Low | SUPPORTS: 03 §8 on main (Hono and SQLite), package S1, DATA-04 |
| TP-26 | **Shell (deploy).** The workflow action tags and options in research 05 are right as written | 4.11 | Low | SUPPORTS: no change needed |
| TP-27 | **Shell (assets).** Figtree, Fraunces and the icon set may be bundled; their licences are confirmed | 4.12 | Low | SUPPORTS: no change needed |
| TP-28 | **Map gestures and shell.** Every drag has a single-pointer alternative, and targets stay at or above the house 48 px, which is above Apple's 44 pt default | 4.12 | High | SUPPORTS UX-04 and the hard rule in CLAUDE.md |
| TP-29 | Water engine: forecast rain may postpone a watering prompt, but only rain that has been recorded fills a bed's balance, and one tap corrects every bed after real rain or a real soak | 3.2, 3.4 item 5 | High | SUPPORTS WAT-01, WAT-08, WAT-09, WAT-11 (refines: the rule about forecast rain is not stated in any of them, and the engine on main was not checked for it) |
| TP-30 | Seed box: a seed list can be imported from the grower's own spreadsheet, with a preview that marks bad rows | 2.1, 3.4 item 2 | Low | NEW. SEED-01 covers the box and DATA-03 covers export only |
| TP-31 | Seed box: packets carry stock and an expiry date, and the crop picker can be limited to seeds owned | 2.1, 3.2 | Medium | SUPPORTS SEED-01, SEED-05 |
| TP-32 | Records of what really happened, kept apart from the plan, matter more to planner users than drawing | 3.2, 3.4 item 1 | High | SUPPORTS SOW-02, TODAY-03, OBS-01 |
| TP-33 | Perennials and fruit trees are first-class from the start | 3.2, 3.4 item 3 | High | SUPPORTS PER-01, CROP-07 |
| TP-34 | Frost dates can be corrected by the grower, and the place they come from can be changed | 2.1, 3.4 item 4 | High | SUPPORTS WX-01 |
| TP-35 | Undo and free shapes are in the map editor from the first release | 3.2, 3.4 item 6 | High | SUPPORTS MAP-01, MAP-05 |
| TP-36 | The phone map editor is tested for the faults Planter fixed in 2026: the dragged thing stays under the finger, zoom range on a large plot, a tap alternative to dragging, and jobs that follow a planting's dates | 3.3, 3.4 item 7 | High | SUPPORTS MAP-04, UX-04, SOW-03 |
| TP-37 | Jobs can be pushed back more than once, whole kinds of job can be muted, and the owner's own jobs can be dated a number of days after sowing | 2.3 | Medium | SUPPORTS TODAY-02, TODAY-05, TODAY-10, TODAY-14 |
| TP-38 | Rotation warnings are by family, shown on the ground, weaker with age, advisory, with editable history; and, unlike GrowVeg, the gap differs by disease and a recorded problem feeds it | 2.1 | Medium | SUPPORTS PLAN-10, PLAN-11, PLAN-12, PROB-03 |
| TP-39 | A cover over a planting moves its dates by an editable number of weeks | 2.1 | Medium | SUPPORTS CROP-10 |
| TP-40 | Journal entries attach to beds and places as well as to plants, and the journal can be exported | 2.1 | Medium | SUPPORTS BED-01, JRNL-03, DATA-03 |
| TP-41 | Each bed keeps a history of when it had water and from what, and can carry notes | 3.2 | Medium | SUPPORTS WAT-12, JRNL-03 |
| TP-42 | Working offline with no login is a real difference from the benchmark planner, whose phone layout needs a signal and a login every time | 2.1 | High | SUPPORTS DATA-01 |
| TP-43 | Giving a watering amount with its reason is a real difference from Fryd, which declines to give one | 2.3 | High | SUPPORTS WAT-03 |

Count: 43 rows. NEW: 8 (TP-01, TP-05, TP-07, TP-12, TP-17, TP-22, TP-24, TP-30). Four SUPPORTS rows have a part that main does not do: TP-02 (when and how often persistent storage is asked for), TP-04 (not checked), TP-09 (the Android install event) and TP-29 (the forecast-rain rule is not stated). Three are true on main today only by habit, with no written rule: TP-03, TP-06 and TP-21.

## 6. Access log

Written on 24 December 2026 from sections 2 to 4 above and from `00-research-log.md` sections 4.5 and 4.6. Nothing here was hands-on: no account was created in any product, and nothing was done to get round a refusal.

### 6.1 Sources tried in this file

| Source | What happened | What was used instead | What is still missing |
|---|---|---|---|
| GrowVeg help centre (L-059 to L-064) | Read as raw HTML, twelve collections | Not applicable | Whether a lapsed subscriber can still open old plans (a customer would have to ask); the number of weather stations; how it feels in the hand |
| `gardenplanner.rhs.org.uk` (L-058) | Does not resolve | GrowVeg's about page and the company site, which name no RHS product | Nothing |
| Charles Dowding's site (planner product page) | 429 to a direct request; not retried | A search listing [U] | Whether that planner is built on GrowVeg, at source |
| Fryd support pages (L-066) | Read; the old support address redirects to them | Not applicable | Nothing |
| Seedtime request board (L-067) | 503: "This service has been suspended by its owner." | Three search listings of the old page, compared [U]; Seedtime's current site [V] | The board itself. The request counts are rough and which column each sat in is uncertain |
| Planter request tool (L-068) | The address returns only the app's loading shell | Planter's release notes | The list and its votes. Anyone who opens the web app can read it, which needs the owner |
| VegPlotter (L-068, L-069) | The Community link redirects to a subreddit, which is closed to this environment. Vendor replies were seen only in a search listing [U] | The site's own menu, which shows Timeline as shipped | The free-tier limit; the request list |
| From Seed to Spoon | Home page read once; the site reset the connection on two later requests | Not applicable | Nothing more was sought |
| Seedleaf help desk | 404 | The article's title from a search listing [U] | The article |
| GardenPuzzle UserVoice forum | 410, portal no longer active | None | The forum |
| Hedira Canny board | 404 | A search listing of its top requests [U] | The board |
| Rachio community (L-086) | Read as JSON | Not applicable | Hydrawise and Planta, which the same log row names, were not read |
| github.com pages (Jninty, Growstuff, OpenFarm issue trackers) (L-079) | 403 from the session's own policy: repository access is limited to this project | Raw file host for action READMEs and licence files only | The issue trackers and source trees |
| Apple, WebKit, web.dev, MDN, caniuse, SQLite, Dexie, W3C (L-092 to L-109) | Read. caniuse and MDN figures came from the projects' data files; Apple's guideline page from its JSON | Not applicable | The price of Dexie's lower on-premises tier |
| One tool site on iOS haptics (L-099) | Read; it says Apple patched scripted use in iOS 26.5. Apple's notes do not mention it | Apple's Safari 26.5 release notes | Whether a scripted tick works on current iOS. Needs a device |

### 6.2 What still needs a real device

| Question | Log row |
|---|---|
| Does `overscroll-behavior: none` fully stop pull-to-refresh in an installed Chrome app and rubber-banding in an iOS Home Screen app? | L-102 |
| Is double-tap zoom fully suppressed by `touch-action` on current iOS? | L-104 |
| Do safe-area insets misbehave in iPadOS 26 windowed mode? (not an iPhone concern) | L-103 |
| Does a scripted switch tick still work on current iOS? | L-099 |
| Is `persist()` granted on the owner's phone? The app can show this | L-094 |
| Is SVG pan and zoom smooth enough on a real iPhone? | L-112 |

### 6.3 Not done

These log rows are owned by this file and were not researched in it. Each stays as the earlier research left it.

| Log row | Topic | What is missing |
|---|---|---|
| L-065 | GrowVeg "130 new garden objects" video | The size of the structure library |
| L-069 | VegPlotter free-tier limit | The limit. That the timeline shipped is in section 3.3 |
| L-070 | Whether Seedtime has a continuous date scrubber | A check; research 04 and 08 disagree |
| L-071 | Whether Vercro checks rotation | A check; research 01 and 08 disagree |
| L-072 | Planter plant and variety counts; Leaftide price | Current figures |
| L-073, L-074, L-075 | Tend, Smart Gardener, Croppa | Status, price and features |
| L-076, L-077 | Growstuff and Permapeople | Status, licence and API terms. Section 3.2 notes only that Permapeople's API keys are now self-service |
| L-078, L-079 | Garden Party and Jninty source | The data models |
| L-080 to L-084 | Farmbrite, Agrivi, Heirloom, Gardena, Greg | Not reached |
| L-085 | Kitchen Garden Planner | Status. Section 2.2 shows the Old Farmer's Almanac planner is a GrowVeg white-label |
| L-086 | Hydrawise and Planta | How they explain a water balance. Rachio is in section 3.2 |
| L-088 | Perenual plant API | Whether a usable open crop API exists |
| L-090 | Vendor pages cited in research 01 and 08 | Re-reading each one raw; this file read raw HTML or JSON only for its own quotes |
| L-110, L-111 | Docker Compose recipe; service worker on the preview host | Left on purpose: a Release 3 matter, and research 05 already says not to register a worker there |

L-089 (hands-on use of any planner) belongs to no file: a trial account is outside the rules for agents, so only the owner can do it.
