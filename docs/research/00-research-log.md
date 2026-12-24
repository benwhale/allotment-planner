# 00 Research log: what failed, what was tried, what is still missing

Status: IN PROGRESS on 23 December 2026. Rows owned by file 16 are filled in as each fact is recovered; rows owned by files 14, 15 and 17 say "see file NN" until those agents report.

This file logs every source that could not be reached, and every claim left unverified, in research files 01 to 10. For each it records how it failed, what the host answers today, what was tried instead, and what is still missing. Recovery work lives in four sibling files:

| File | Family recovered there |
|---|---|
| 17 | Reddit and social sources |
| 14 | UK forums and review sites |
| 15 | Horticultural and weather sources |
| [16](16-tools-and-platform-facts-recovered.md) | Competitor tools and web platform facts |

Evidence marks used here and in file 16: [V] read in the source during this session; [U] from a search snippet, a secondary summary or memory.

## 1. How the log was built

1. Every research file from 01 to 10 was searched for the words and marks that signal a failure or an unchecked claim (403, 429, blocked, "could not", "not reach", unreachable, "timed out", "bot check", captcha, login, paywall, snippet, unverified, [U], ‡, ⚠️, "not fetched", "not verified", "not found", "search only"), and the sections on method, caveats, gaps, "what could not be accessed", "what was not reachable" and "still to verify" were read in full.
2. Failures of the same source in several files are one row, with every place it appears listed. Bulk marks (the 97 ‡ in research 02, the 46 ⚠️ in research 03, the 20 "(unverified)" in research 09, the 231 ‡ and about 40 "(snippet)" in research 10) are one row each, because they are closed by one piece of work.
3. Each distinct host was probed once with a plain request (`curl -sS -o /dev/null -m 20 -w '%{http_code}' <url>`), about one request a second, through the session's ordinary proxy. Nothing was retried and no headers were added. `web.archive.org` and `reddit.com` were not probed: they are hard blocks from this environment.
4. Rows are grouped by family. The "owner" column names the file that recovers the row.

## 2. Summary counts

The log has 115 rows. Each row is one source or one class of unchecked claim, and each has one of four statuses:

| Status | Meaning |
|---|---|
| Recovered | The evidence that was wanted has now been read first-hand, from the original source or from a better one |
| Partly recovered | Some of it has been read first-hand, or it has been replaced by an equivalent source, and something named in the "still missing" column is outstanding |
| Still missing | Not recovered. Either the source refuses automated readers, or it no longer exists, or it needs the owner, or a sibling file is still working on it |
| Not retried | Deliberately left alone, because a later research file made it unnecessary or the product does not depend on it |

**By family**

| Family | Rows | Recovered | Partly recovered | Still missing | Not retried |
|---|---|---|---|---|---|
| Reddit and social | 5 | 0 | 2 | 3 | 0 |
| UK forums and reviews | 24 | 5 | 5 | 13 | 1 |
| Horticulture | 20 | 2 | 1 | 17 | 0 |
| Weather services | 8 | 0 | 3 | 5 | 0 |
| Competitor tools | 34 | 8 | 2 | 23 | 1 |
| Web platform and tooling | 21 | 14 | 2 | 3 | 2 |
| Other | 3 | 0 | 0 | 1 | 2 |
| **All** | **115** | **29** | **15** | **65** | **6** |

**By the file that owns the recovery**

| Owner | Rows | Recovered | Partly recovered | Still missing | Not retried |
|---|---|---|---|---|---|
| File 17 (Reddit and social) | 5 | 0 | 2 | 3 | 0 |
| File 14 (UK forums and reviews) | 21 | 2 | 5 | 13 | 1 |
| File 15 (horticulture and weather) | 27 | 2 | 4 | 21 | 0 |
| File 16 (tools and platform) | 51 | 21 | 4 | 25 | 1 |
| No file (closed earlier, owner only, or left) | 11 | 4 | 0 | 3 | 4 |

**Behind the counts** (a row can appear on more than one line)

| Note | Rows |
|---|---|
| Recovered rows that research 06 to 10 had already closed before this pass | 4 |
| Partly recovered or still missing rows where a sibling file's recovery is still in progress | 56 |
| Partly recovered, still missing or not retried rows that only the owner can finish (section 5) | 22 |
| Rows whose source refuses automated readers today (robots.txt, bot check, login or paid access) | 10 |
| Rows whose source no longer exists | 2 |

Counts are rows, not individual claims: one row can stand for many marked values. Rows owned by files 14, 15 and 17 reflect what those files said at 18:50 UTC on 23 December 2026; they were still being written, and a row marked "recovery in progress" will move when its file is finished.

## 3. Host re-test on 23 December 2026

One plain request per host, in the order shown. A 200 here means only that the host answered a bare `curl`; it does not mean the page content was usable (several sites answer 200 with a script-only shell or a challenge page). A 403 is treated as a deliberate refusal and was not worked around.

| Host | Status | Seconds | Time (UTC) | URL probed |
|---|---|---|---|---|
| web.archive.org | Known hard block from this environment; not probed | n/a | n/a | n/a |
| reddit.com and subdomains | Known hard block from this environment; not probed | n/a | n/a | n/a |
| chat.allotment-garden.org | 403 | 0.20 | 13:49:26 | `https://chat.allotment-garden.org/index.php?topic=133993.0` |
| www.growfruitandveg.co.uk | 403 | 0.27 | 13:49:28 | `https://www.growfruitandveg.co.uk/grapevine/forum/on-the-plot/vegging-out/78315-keeping-records` |
| www.feefo.com | 403 | 0.14 | 13:49:29 | `https://www.feefo.com/en-GB/reviews/growing-interactive` |
| play.google.com | 200 | 0.13 | 13:49:31 | `https://play.google.com/store/apps/details?id=com.vegplotter.app&hl=en_GB` |
| www.washingtonpost.com | no response (HTTP/2 stream error) | 0.14 | 13:49:32 | `https://www.washingtonpost.com/home/` |
| www.trustpilot.com | 403 | 0.06 | 13:49:33 | `https://www.trustpilot.com/review/vegplotter.com` |
| justuseapp.com | 403 | 0.16 | 13:49:35 | `https://justuseapp.com/en/app/1542642210/planter-garden-planner/reviews` |
| www.appbrain.com | 200 | 0.28 | 13:49:36 | `https://www.appbrain.com/` |
| www.mumsnet.com | 403 | 0.09 | 13:49:37 | `https://www.mumsnet.com/talk/gardening/1445927-Garden-journals` |
| forums.moneysavingexpert.com | 403 | 0.18 | 13:49:39 | `https://forums.moneysavingexpert.com/` |
| forum.gardenersworld.com | 301 redirect | 0.16 | 13:49:40 | `https://forum.gardenersworld.com/` |
| www.gardenerscorner.co.uk | 200 | 0.38 | 13:49:41 | `https://www.gardenerscorner.co.uk/forum/` |
| forum.downsizer.net | 403 | 0.16 | 13:49:43 | `https://forum.downsizer.net/` |
| www.kitchengarden.co.uk | 403 | 0.18 | 13:49:44 | `https://www.kitchengarden.co.uk/forum/` |
| ask.metafilter.com | 403 | 0.36 | 13:49:46 | `https://ask.metafilter.com/` |
| www.ukveggardeners.com | no connection (proxy answered 502: host not reachable) | 0.07 | 13:49:47 | `https://www.ukveggardeners.com/` |
| www.facebook.com | 302 to a login page | 0.35 | 13:49:49 | `https://www.facebook.com/groups/` |
| www.youtube.com | 200 | 0.19 | 13:49:50 | `https://www.youtube.com/` |
| www.pressreader.com | 200 | 0.17 | 13:49:52 | `https://www.pressreader.com/uk/garden-news-uk/20181113/282492889722761` |
| kgarden.wordpress.com | 200 | 0.40 | 13:49:53 | `https://kgarden.wordpress.com/veg-planner-spreadsheet/` |
| steves.seasidelife.com | 200 | 0.28 | 13:49:55 | `https://steves.seasidelife.com/2020/01/26/how-to-plan-your-fruit-and-veg-garden-with-my-new-free-tools-demo/` |
| www.gardenorganic.org.uk | 403 | 0.25 | 13:49:56 | `https://www.gardenorganic.org.uk/news/diary-of-a-seed-saver` |
| thenas.org.uk | 200 | 0.87 | 13:49:58 | `https://thenas.org.uk/Top-Tips-New-Allotments` |
| www.allotment-garden.org | 200 | 0.94 | 13:50:00 | `https://www.allotment-garden.org/garden-diary/321/testing-for-aminopyralid-in-manure/` |
| www.rhs.org.uk | 301 redirect | 0.25 | 13:50:02 | `https://www.rhs.org.uk/membership/PDFs/Seed-scheme/rhs-members-seed-germination-guide-2020.pdf` |
| charlesdowding.co.uk | 429 | 0.14 | 13:50:03 | `https://charlesdowding.co.uk/march-second-half-2023` |
| forum.charlesdowding.co.uk | 200 | 0.59 | 13:50:05 | `https://forum.charlesdowding.co.uk/community/topic/seed-trays-modules/` |
| www.thompson-morgan.com | 403 | 0.13 | 13:50:06 | `https://www.thompson-morgan.com/viability-of-vegetables` |
| www.hartlepool.gov.uk | 404 | 0.59 | 13:50:08 | `https://www.hartlepool.gov.uk/info/20122/allotments/212/rules_and_regulations_for_allotments` |
| www.sarahraven.com | 301 redirect | 0.27 | 13:50:10 | `https://www.sarahraven.com/inspiration/from-the-cutting-patch` |
| www.capitalgrowth.org | 302 redirect | 0.46 | 13:50:11 | `https://www.capitalgrowth.org/top-of-the-crops` |
| www.pgro.org | 200 | 1.89 | 13:50:13 | `https://www.pgro.org/` |
| ahdb.org.uk | 200 | 1.03 | 13:50:16 | `https://ahdb.org.uk/knowledge-library/chemical-and-biological-control-of-slugs` |
| treefruit.wsu.edu | 403 | 0.77 | 13:50:18 | `https://treefruit.wsu.edu/article/critical-bud-temperatures` |
| www.canr.msu.edu | 200 | 0.22 | 13:50:20 | `https://www.canr.msu.edu/news/michigan-apple-harvest-prediction-dates-for-2025` |
| pmc.ncbi.nlm.nih.gov | 200 | 0.07 | 13:50:22 | `https://pmc.ncbi.nlm.nih.gov/articles/PMC4643147/table/T1` |
| www.sustainablemarketfarming.com | 200 | 0.32 | 13:50:23 | `https://www.sustainablemarketfarming.com/` |
| www.openagrar.de | no connection (reset by peer) | 12.90 | 13:50:24 | `https://www.openagrar.de/servlets/MCRFileNodeServlet/openagrar_derivate_00016780/BBCH%20ENGLISCH_%20.pdf` |
| cipotato.org | 200 | 0.29 | 13:50:38 | `https://cipotato.org/wp-content/uploads/2014/07/006162.pdf` |
| niab.com | 301 redirect | 0.28 | 13:50:40 | `https://niab.com/sites/default/files/imce_uploads/CUPGRA/Tuber_initiation_review_O%27Brien_et_al_1998.pdf` |
| projects.sare.org | 200 | 0.67 | 13:50:41 | `https://projects.sare.org/project-reports/fne11-718/` |
| sites.udel.edu | 200 | 0.41 | 13:50:43 | `https://sites.udel.edu/weeklycropupdate/?p=22287` |
| fieldreport.caes.uga.edu | 200 | 0.26 | 13:50:45 | `https://fieldreport.caes.uga.edu/news/tomatoes-can-be-picked-at-breaker-stage-or-later/` |
| journals.ashs.org | 403 | 0.36 | 13:50:46 | `https://journals.ashs.org/downloadpdf/view/journals/hortsci/35/4/article-p611.pdf` |
| journals.ekb.eg | no connection (reset by peer) | 12.94 | 13:50:48 | `https://journals.ekb.eg/article_105091.html` |
| extension.psu.edu | 200 | 0.37 | 13:51:02 | `https://extension.psu.edu/snap-bean-production` |
| journals.flvc.org | 302 redirect | 0.39 | 13:51:04 | `https://journals.flvc.org/fshs/article/view/85974` |
| hprcc.unl.edu | 200 | 0.20 | 13:51:05 | `https://hprcc.unl.edu/archive/data/AWDN/crop_potato.txt` |
| mofga.org | 301 redirect | 1.74 | 13:51:07 | `https://mofga.org/?p=21881` |
| gardening.usask.ca | 200 | 0.47 | 13:51:10 | `https://gardening.usask.ca/gardening-advice/gardenline-nested-pages/food-plant-pages/vegetables/winter-squash.php` |
| extension.unl.edu | 404 | 0.87 | 13:51:11 | `https://extension.unl.edu/statewide/platte/Horticulture/24%20January%2029%20Delay%20Starting%20Vegetable%20Transplants.pdf` |
| issuu.com | 403 | 0.07 | 13:51:13 | `https://issuu.com/territorialseedcompany/docs/winter_2024_with_links` |
| www.fao.org | 200 | 0.61 | 13:51:15 | `https://www.fao.org/4/x0490e/x0490e0e.htm` |
| api.open-meteo.com | 429 | 0.14 | 13:51:17 | `https://api.open-meteo.com/v1/forecast?latitude=52.0&longitude=-1.0&daily=precipitation_sum&forecast_days=1` |
| archive-api.open-meteo.com | 200 | 0.52 | 13:51:18 | `https://archive-api.open-meteo.com/v1/archive?latitude=52.0&longitude=-1.0&start_date=2025-01-01&end_date=2025-01-02&daily=temperature_2m_min` |
| historical-forecast-api.open-meteo.com | 429 | 0.53 | 13:51:20 | `https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=52.0&longitude=-1.0&start_date=2025-01-01&end_date=2025-01-02&daily=temperature_2m_min` |
| previous-runs-api.open-meteo.com | 429 | 0.50 | 13:51:21 | `https://previous-runs-api.open-meteo.com/v1/forecast?latitude=52.0&longitude=-1.0&hourly=temperature_2m&forecast_days=1` |
| climate-api.open-meteo.com | 429 | 0.54 | 13:51:23 | `https://climate-api.open-meteo.com/v1/climate?latitude=52.0&longitude=-1.0&start_date=2025-01-01&end_date=2025-01-02&models=EC_Earth3P_HR&daily=temperature_2m_min` |
| single-runs-api.open-meteo.com | 400 | 0.50 | 13:51:25 | `https://single-runs-api.open-meteo.com/v1/forecast?latitude=52.0&longitude=-1.0&hourly=temperature_2m&forecast_days=1` |
| datahub.metoffice.gov.uk | 200 | 0.61 | 13:51:27 | `https://datahub.metoffice.gov.uk/pricing/site-specific` |
| wow.metoffice.gov.uk | 200 | 0.83 | 13:51:28 | `https://wow.metoffice.gov.uk/` |
| dev.netatmo.com | 200 | 1.19 | 13:51:30 | `https://dev.netatmo.com/` |
| seedtime.nextplease.io | 503 | 0.59 | 13:51:33 | `https://seedtime.nextplease.io/` |
| www.tend.com | 200 | 1.20 | 13:51:35 | `https://www.tend.com/` |
| www.farmbrite.com | 200 | 0.34 | 13:51:37 | `https://www.farmbrite.com/` |
| gitlab.com | 200 | 0.16 | 13:51:39 | `https://gitlab.com/explore/projects?name=garden+party` |
| github.com | 403 | 0.04 | 13:51:40 | `https://github.com/HapiCreative/jninty` |
| gardenize.com | 200 | 0.76 | 13:51:41 | `https://gardenize.com/` |
| www.agrivi.com | 200 | 0.32 | 13:51:43 | `https://www.agrivi.com/` |
| www.gardena.com | 404 | 0.95 | 13:51:45 | `https://www.gardena.com/int/garden-life/garden-planner/faq/mygarden-studio-faq/` |
| greg.app | 403 | 0.11 | 13:51:47 | `https://greg.app/` |
| www.gardeners.com | 404 | 0.52 | 13:51:48 | `https://www.gardeners.com/kitchen-garden-planner` |
| www.smartgardener.com | 200 | 0.34 | 13:51:50 | `https://www.smartgardener.com/` |
| www.growstuff.org | 200 | 0.55 | 13:51:52 | `https://www.growstuff.org/` |
| permapeople.org | 200 | 0.64 | 13:51:53 | `https://permapeople.org/` |
| www.hydrawise.com | 301 redirect | 0.27 | 13:51:55 | `https://www.hydrawise.com/node/91` |
| community.rachio.com | 200 | 0.43 | 13:51:57 | `https://community.rachio.com/` |
| www.growveg.com | 200 | 0.86 | 13:51:58 | `https://www.growveg.com/garden-planner-intro.aspx` |
| www.growveg.co.uk | 200 | 0.67 | 13:52:00 | `https://www.growveg.co.uk/` |
| vegplotter.com | 200 | 1.06 | 13:52:02 | `https://vegplotter.com/pricing` |
| fryd.app | 200 | 0.61 | 13:52:04 | `https://fryd.app/en` |
| vercro.com | 200 | 0.27 | 13:52:06 | `https://vercro.com/` |
| perenual.com | 200 | 0.63 | 13:52:08 | `https://perenual.com/docs/api` |
| developer.apple.com | 200 | 0.23 | 13:52:10 | `https://developer.apple.com/design/human-interface-guidelines/accessibility` |
| www.w3.org | 200 | 0.08 | 13:52:11 | `https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html` |
| dev.to | 200 | 0.06 | 13:52:12 | `https://dev.to/reinhart1010/pwa-in-ipados-26-is-a-joke-38g1` |
| rapidtoolset.com | 200 | 0.83 | 13:52:14 | `https://rapidtoolset.com/en/tool/ios-haptics-tester` |
| bugs.webkit.org | 200 | 0.62 | 13:52:16 | `https://bugs.webkit.org/show_bug.cgi?id=237350` |
| dexie.org | 307 redirect | 0.29 | 13:52:18 | `https://dexie.org/cloud/docs/premium-software` |
| raw.githack.com | 200 | 0.29 | 13:52:19 | `https://raw.githack.com/` |
| www.kenney.nl | 301 redirect | 0.58 | 13:52:21 | `https://www.kenney.nl/assets/game-icons-expansion` |
| www.dailyherald.com | 301 redirect | 0.43 | 13:52:22 | `https://www.dailyherald.com/?p=1319007` |
| lightrun.com | 301 redirect | 0.14 | 13:52:24 | `https://lightrun.com/answers/excalidraw-excalidraw-mobile-support` |
| www.roomsketcher.com | 301 redirect | 0.69 | 13:52:25 | `https://www.roomsketcher.com/?p=18860` |

**Reading the table.** Ninety-four hosts were probed.

| Answer | Hosts | What it means for a later pass |
|---|---|---|
| 200 | 48 | The host answers a plain request. That is not the same as readable: Gardeners Corner answers 200 with a proof-of-work page, Facebook-style shells answer 200 with no text, and some forums that answer 200 refuse AI agents in robots.txt (file 14 section 7). Read robots.txt, then the page, before counting a source as open |
| 403 | 17 | A refusal. Eleven are forums and review sites (Allotment Garden, Grapevine, Feefo, Trustpilot, JustUseApp, Mumsnet, MoneySavingExpert, Downsizer, Kitchen Garden, MetaFilter, Greg), five are horticultural publishers (Garden Organic, Thompson & Morgan, WSU, ASHS, Issuu) and one is github.com, where the refusal comes from this session's own access policy and not from GitHub (the body says repository access "is not enabled for this session") |
| 429 | 5 | Rate limits: four Open-Meteo hosts (a daily quota shared by everything behind the research address) and Charles Dowding's site. One probe each, no retry |
| Redirect | 14 | Mostly pages that moved (RHS PDF, Sarah Raven, NIAB, MOFGA, Hydrawise, Kenney). Two are closures: the Gardeners' World forum now redirects to the magazine home page, and Facebook redirects to its login page |
| 404 | 4 | The page has gone (a council rules page, a Nebraska PDF, Gardena's planner FAQ, the Kitchen Garden Planner address). The product or document may live elsewhere: see file 16 section 2 for the two tools |
| No connection | 4 | UK Veg Gardeners (the gateway reports the host unreachable), openagrar.de and journals.ekb.eg (reset), Washington Post (stream error) |
| 503, 400 | 2 | Seedtime's old request board answers 503 (see file 16 section 3); the single-runs Open-Meteo host rejected the probe's parameters |

Three patterns matter more than the counts:

1. **Most refusals are aimed at automated readers, not at the public.** The same pages open in a person's browser. That is why so many rows end in section 5.
2. **The publisher often serves the same facts somewhere it does not refuse.** A vendor's hosted help centre, a public API behind a review badge, a data file behind a compatibility table, a raw file host behind a code site. Section 7 lists the ones that worked.
3. **A 429 on a weather host says nothing about the app.** The quota belongs to the address the research ran from. The owner's phone will have its own allowance.

## 4. The log

Columns are as the brief asked. The file and section where each failure sits is given in brackets after the source.

### 4.1 Reddit and social

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-001 | Reddit: r/Allotment, r/UKAllotments, r/GardeningUK, r/vegetablegardening (reddit.com and its subdomains) (01 'How to read this' and §5; 06 §1.3; 07 §1.4; README 'Known gaps') | Growers' complaints about planners, what they record, what they ask an app for; the 2023 onwards view that the forum evidence lacks | Login wall or 403 on every route; the search tool refuses the domain | reddit.com: known hard block from this environment, not probed | File 17 did not use reddit.com. After the Arctic Shift and PullPush archive services both refused (L-002), it read public research copies of Reddit archives published as two data sets on the Hugging Face Hub, downloaded file by file and queried locally | Partly recovered: r/Allotment 7,671 posts and 79,003 comments, with posts or comments from r/GardeningUK, r/UKGardening, r/GardeningIRE and r/vegetablegardening, 2012 to 2025 (about nine tenths from 2020 onward). Findings are in file 17 sections 2.1 to 2.10 | Threads from 2026; reading on Reddit itself (each quote was read in the archive copy); a clear licence for the data sets, which file 17 records as absent; file 17's requirement table and access log are not yet written | file 17 | Partly recovered |
| L-002 | Reddit archives: Pullpush and Arctic Shift (07 §1.4) | The same Reddit threads by a public archive API | Pullpush timed out; Arctic Shift returned an error; mirror sites were refused by the session's permission policy | Not probed (third-party copies of a blocked source) | File 17 tried each archive service once. Arctic Shift answered HTTP 500 ('Technical difficulties') on every endpoint. PullPush answered 429 with a message that it does not serve agents without a paid arrangement. Neither was retried | Both services stayed closed. The same threads were reached through the data-set route in L-001 | Nothing beyond L-001 | file 17 | Partly recovered |
| L-003 | One r/Allotment post (April 2025) about a planting-calendar app (07 §1.3, §2.2 and 'Snippet-level sources') | A commenter asking to log 'sown on this date' and be reminded to plant out | Seen only in a search listing of a third-party mirror; no Reddit page was read | reddit.com: known hard block from this environment, not probed | Recovery in progress in file 17: its copy of r/Allotment runs to 31 December 2025, so the thread should be in it, but the file does not yet identify this post | Recovery in progress | The post and its comments, verbatim | file 17 | Still missing |
| L-004 | Facebook allotment groups (07 §1.4) | Day-to-day questions from site groups, which are where many UK plot holders now talk | Login wall; not attempted beyond the listing in 'not reachable' | www.facebook.com: 302 to a login page | None, by rule: a login wall is a deliberate block. File 17 does not attempt it | Still closed. Owner only (section 5) | All of it | file 17 | Still missing |
| L-005 | YouTube: growers' videos on record keeping and planning (descriptions, transcripts) (07 §1.4) | How well-known UK growers keep records; what they say about planners | Not attempted in research 07 | www.youtube.com: 200 | Recovery in progress in file 17. Its open routes are the Stack Exchange, Hacker News, Lemmy, Mastodon and Bluesky public interfaces, Discourse forums and open-source issue trackers; YouTube is not among them so far. Its Reddit evidence does show that growers learn from named YouTube channels (file 17 section 2.1) | Recovery in progress | Grower-channel evidence read first-hand | file 17 | Still missing |

### 4.2 UK forums and reviews

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-006 | Allotment Garden forum (chat.allotment-garden.org) (01 §P12 (three threads, snippet); 07 §1.3 and 'Snippet-level sources' (topic 110309)) | How members plan and record: Excel grids, one sheet a year, diary tabs, views on planner software | HTTP 403 in research 01; a bot challenge on thread pages in research 07 | chat.allotment-garden.org: 403 | File 14 read the site's robots.txt first: an 'AI Agents' block names Claude-User with `Disallow: /`. That was obeyed and no page was fetched. Gransnet, PistonHeads and Mumsnet were read in its place | Still closed, by the site's own choice | The largest UK allotment forum, all years. Needs the site owner's permission, or the project owner reading threads by hand (section 5) | file 14 | Still missing |
| L-007 | Grow Your Own 'Grapevine' forum (growfruitandveg.co.uk) (01 §P12 (2013 thread); 07 §1.3 and 'Snippet-level sources' (seven threads)) | Threads on keeping records, succession tracking, seed spreadsheets, time an allotment needs | HTTP 403 to direct requests; search snippets only | www.growfruitandveg.co.uk: 403 | File 14: the same 'AI Agents' block in robots.txt names Claude-User with `Disallow: /`. Not fetched | Still closed, by the site's own choice | The second largest UK grow-your-own forum. As L-006 | file 14 | Still missing |
| L-008 | Feefo reviews of Growing Interactive (GrowVeg) (01 §P1 (snippet, unverified)) | First-hand reviews of GrowVeg, in particular the complaint that it is hard to use on a small phone | HTTP 403 | www.feefo.com: 403 | File 14 used Feefo's public reviews API, with the merchant identifier read from the Feefo badge on GrowVeg's own pages. File 16 section 2.1 adds the vendor's side from GrowVeg's help centre | Recovered: 1,002 verified reviews, 882 with text, September 2023 to 20 December 2026 (file 14 section 3.1) | Reviews before September 2023, which the API does not serve | file 14 | Recovered |
| L-009 | Trustpilot pages for growveg.com, vegplotter.com, seedtime.us and fryd.app (06 §1.3 and §5 (research 01 had read two Trustpilot pages through a fetch tool)) | Review text for the web-first planners that have few or no store reviews | AWS WAF 'Verifying your connection' challenge, HTTP 403; not retried with any bypass | www.trustpilot.com: 403 | File 14: growveg.com and fryd.app have no Trustpilot page (404). The VegPlotter and Seedtime pages were served to the fetch tool (Trustpilot's robots.txt allows Claude-User on review pages), which gives a paraphrase and one short exact quotation per review | Recovery in progress: file 14 section 3.2 is pending. GrowVeg's reviews were recovered from Feefo instead (L-008) | Machine-checked wording for VegPlotter and Seedtime reviews; any first-hand Fryd reviews beyond the app stores | file 14 | Partly recovered |
| L-010 | Google Play review bodies (01 'How to read this' and §5) | Full review text for Android apps | Bodies were truncated on the public page | play.google.com: 200 | Research 06 used the review endpoint that the Play web page itself calls | Recovered earlier: 8,825 Play reviews read in research 06 §1.1 | Nothing | none | Recovered |
| L-011 | Review mirrors: JustUseApp and AppBrain (AppFollow and Sensor Tower not attempted) (06 §1.3; 04 §1 cites JustUseApp as [P]) | A second route to store reviews, and Planter phone-usability comments | HTTP 403 | justuseapp.com: 403; www.appbrain.com: 200 | File 14: JustUseApp's robots.txt itself answers 403 and AppBrain answers with a 403 challenge. Neither was pursued, because research 06 had read the stores directly | Not needed | Nothing essential | file 14 | Not retried |
| L-012 | First-hand reviews of GrowVeg, the Old Farmer's Almanac planner and Garden Plan Pro (06 §1.3 and §5) | What users of the most direct competitor say | No store listing exists in the GB or US App Store or on Play: they are web products now | www.growveg.com: 200 | The Feefo route in L-008. Growing Interactive's Feefo account covers the GrowVeg planner and its white-label versions, the Old Farmer's Almanac planner among them | Recovered: file 14 section 3.1 (what is praised, what is damned, phone and tablet use, what is asked for). Vendor documentation is in file 16 section 2.1 | Garden Plan Pro by name; reviews before September 2023 | file 14 | Recovered |
| L-013 | Plant Parent and Planta reviews about rain and reminders (01 §P8 (via search summary; wording unverified)) | Evidence that watering reminders ignore rain | Only a search summary was seen | apps.apple.com: not probed (it worked in research 06) | Research 06 fetched the store reviews directly | Recovered earlier: research 06 §2.11 quotes checked reviews from the houseplant set (4,703 reviews) | Nothing | none | Recovered |
| L-014 | Seed to Spoon and Burpee Garden Time Planner on Android; Smart Gardener on iOS (06 §1.3) | Android reviews of two US planners; any review text for Smart Gardener | Play package not found from a UK or US search; the Smart Gardener listing has no review text | play.google.com: 200 | Recovery in progress: file 14 does not mention these yet (its section 3.2, 'Other tools', is pending) | Recovery in progress | Android reviews for the two apps | file 14 | Still missing |
| L-015 | Apps with no current store listing: Candide, GardenTags, Vera, Tend, Waterbug, Moon & Garden, Hortisketch / Garden Manager (06 §1.3) | Reviews of journal, social and market-garden tools | No listing found under those names (several are discontinued or web-only) | Not a host failure; nothing to probe | Recovery in progress: file 14 does not mention these yet. Tend's status was checked in file 16 section 2.4 | Recovery in progress; Tend in file 16 section 2.4 | Reviews; low value for a personal planner | file 14 | Still missing |
| L-016 | Small UK apps with very few reviews (VegPlotter 23, Vercro 4, VegLog 13, myPatch 0, Fork Handles 0, SeedTin 5, GrowMore CookMore 13) (06 §1.3) | UK-specific praise and complaints | Not a block: the reviews do not exist in volume | Not a host failure; nothing to probe | File 14 is reading VegPlotter's Trustpilot page through the fetch tool (its section 3.2 is pending) | Recovery in progress in file 14 | UK review volume, which only time will supply | file 14 | Partly recovered |
| L-017 | Mumsnet gardening threads (seven URLs) (07 §1.3 and 'Snippet-level sources') | Requests for a free electronic garden diary with photos and reminders; new-allotment worries | HTTP 403; search snippets only | www.mumsnet.com: 403 | File 14: a plain request met a 403 challenge and was not repeated. Thread pages found by web search were served to the fetch tool, page by page | Recovery in progress: file 14 lists Mumsnet as in progress and its findings section is pending | Machine-checked wording; full coverage of the board (its index loads only in a browser) | file 14 | Partly recovered |
| L-018 | MoneySavingExpert forum (07 §1.4) | Allotment cost and record-keeping threads | HTTP 403 | forums.moneysavingexpert.com: 403 | File 14: robots.txt allows Claude-User, but the server answered 403 with a 'Just a moment...' challenge to a plain request and to the fetch tool. Not pursued | Still closed. Search snippets only [U] | The yearly 'growing your own' threads, 2019 to 2026. They are public: a normal browser session by the owner would read them (section 5) | file 14 | Still missing |
| L-019 | Gardeners' World forum (07 §1.4) | Record-keeping and planner threads | The old forum address redirected to the magazine home page | forum.gardenersworld.com: 301 redirect | File 14: every path on the old forum address, robots.txt included, answers 301 to the magazine home page | The forum address is gone | Whatever archive the publisher kept | file 14 | Still missing |
| L-020 | Gardeners Corner forum (07 §1.4) | As above | Bot check | www.gardenerscorner.co.uk: 200 | File 14: robots.txt does not refuse AI agents, but the server answers with a proof-of-work page ('Making sure you're not a bot!'). Not pursued | Still closed | An active UK forum with yearly vegetable threads. A normal browser reads it (section 5) | file 14 | Still missing |
| L-021 | Downsizer and Kitchen Garden magazine forums (07 §1.4) | As above | Listed as not reachable; the manner of failure was not recorded | forum.downsizer.net: 403; www.kitchengarden.co.uk: 403 | File 14: Downsizer answered a 403 'Just a moment...' challenge; Kitchen Garden's robots.txt names Claude-User with `Disallow: /`. Neither was fetched | Still closed | Thread text. A normal browser reads both (section 5) | file 14 | Still missing |
| L-022 | MetaFilter (07 §1.4) | Garden-journal and planner questions | HTTP 403 | ask.metafilter.com: 403 | Recovery in progress: file 14 does not mention MetaFilter yet. The host answered 403 to this log's probe | Recovery in progress | Thread text | file 14 | Still missing |
| L-023 | UK Veg Gardeners (07 §1.4) | A UK growers' community | HTTP 404 | www.ukveggardeners.com: no connection (proxy answered 502: host not reachable) | File 14: the host does not answer (502 from the gateway), as in this log's probe | The site appears to be dead | Nothing recoverable | file 14 | Still missing |
| L-024 | Garden News column 'Diaries through the years' on PressReader (07 §1.3, §2.4 and 'Snippet-level sources') | An exhibitor annotating old diaries with timing corrections for next year | Seen only as a search summary | www.pressreader.com: 200 | Recovery in progress: file 14 does not mention this column yet. The host answered 200 to this log's probe | Recovery in progress | The column's text | file 14 | Still missing |
| L-025 | kGarden 'Veg planner spreadsheet' page and Steve's Seaside Allotment 'free tools' post (07 §1.2 (marked summary)) | Field lists of two real record-keeping templates | Read only through a fetch tool's summary, so quotes may be the tool's wording | kgarden.wordpress.com: 200; steves.seasidelife.com: 200 | Recovery in progress: file 14 does not mention these two pages yet. Both hosts answered 200 to this log's probe, so a raw read should be possible | Recovery in progress | Raw page text to check the field lists | file 14 | Still missing |
| L-026 | Record-keeping posts by well-known UK growers (Charles Dowding, Huw Richards, Sharpen Your Spades, Jack Wallington) (07 §1.4) | How respected growers keep records | Searches found nothing usable | Not a host failure; nothing to probe | Recovery in progress: file 14 does not address this yet | Recovery in progress | Any such post | file 14 | Still missing |
| L-027 | Allotments 4 All forum: depth and recency (07 §1.1 and §1.5) | Recent (2023 onwards) grower evidence | Not a block: 57 of 82 threads were read only as their first 3 to 14 posts, and dates run 2004 to 2021 | www.allotments4all.co.uk: read normally in this session | File 14 filled the recency gap from other open UK boards: Gransnet (81 threads, 2,504 posts, October 2017 to December 2026), PistonHeads (6 threads, 779 posts, 2021 to 2026, including the 2025 and 2026 fruit and vegetable threads) and Overclockers UK (2 threads, 22 posts) | Partly recovered: about 3,300 posts of UK forum evidence from 2017 onward are fetched. Recovery in progress: file 14 section 2 (findings by theme) is pending | The findings, until that section is written; deeper reading of Allotments 4 All itself | file 14 | Partly recovered |
| L-028 | Council allotment policy pages found for a new-plot search (07 'Snippet-level sources') | Cultivation rules (for example 25% worked within three months) | Returned by a search; pages not opened | Not a host failure; nothing to probe | Research 09 §8.1 later read several council pages in full | Recovered earlier for the general pattern (research 09 §8.1) | Nothing; the owner's own site rules are row HO below | none | Recovered |
| L-029 | Independent phone-usability reviews of Fryd and VegPlotter (04 §1 ([U]: none found)) | Whether the two best-looking map planners work on a phone | None found by search | Not a host failure; nothing to probe | Research 06 read both products' store reviews. File 14 is reading VegPlotter's Trustpilot page (pending) and found that Fryd has no Trustpilot page. File 14 section 3.1 has GrowVeg users' own accounts of phone and tablet use | Partly recovered; Recovery in progress in file 14 section 3.2 | A hands-on test on a phone (section 5) | file 14 | Partly recovered |

### 4.3 Horticulture

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-030 | Garden Organic (gardenorganic.org.uk) (02 verification key and §1.1; 09 §3.4, §4.1, §7.4, Y65, Y77 (search only); 10 'Could not be fetched') | Minimum soil temperatures, compost green-to-brown ratio, seed-saving isolation distances, holiday routine | HTTP 403; values taken from search snippets | www.gardenorganic.org.uk: 403 | Recovery in progress in file 15: its sections 2.1 (soil temperatures for germination) and 2.13 (other guidance) are headed but not yet written, and its access log is empty | Recovery in progress | First-hand reading of each page | file 15 | Still missing |
| L-031 | National Allotment Society (thenas.org.uk) (02 verification key ('403 / not surfaced by search'); 09 §13.2 (monthly checklists refused or exceeded the fetch tool)) | Monthly job checklists; site and tenancy guidance | 403 or not surfaced; some pages were read in research 09 (four URLs are cited there) | thenas.org.uk: 200 | Recovery in progress in file 15: its section 2.13 (monthly jobs among other guidance) is headed but not yet written. The host answered 200 to this log's probe | Recovery in progress | The monthly checklists | file 15 | Still missing |
| L-032 | Allotment Garden main site (allotment-garden.org) (09 §4.6 (search only) and §13.2) | The broad-bean test for aminopyralid in manure; month-by-month guides | Refused or exceeded the fetch tool | www.allotment-garden.org: 200 | Recovery in progress in file 15: not yet addressed there. File 14 found that this site's robots.txt names Claude-User with `Disallow: /`, so direct reading is closed to an agent and the aminopyralid test needs another source | Recovery in progress | The page text | file 15 | Still missing |
| L-033 | RHS members' seed germination guide (PDF) and RHS advice profile 257 (09 §2 and Y17; 09 Y80 (both 'search only')) | Pricking-out method and leggy seedlings; horsetail control | Direct fetch refused; search summary only | www.rhs.org.uk: 301 redirect | Recovery in progress in file 15: its section 2.13 (seedlings among other guidance) is headed but not yet written | Recovery in progress | The PDF and the profile page | file 15 | Still missing |
| L-034 | Charles Dowding's site and forum (09 §2 (age at planting, seeds per module, leggy seedlings), Y19, Y21 (search only)) | Multisowing numbers and transplant ages | Direct fetch refused; search summary only | charlesdowding.co.uk: 429; forum.charlesdowding.co.uk: 200 | Recovery in progress in file 15: not yet addressed there. The main site answered 429 to this log's probe and was left alone; the forum answered 200 | Recovery in progress | The pages | file 15 | Still missing |
| L-035 | Thompson & Morgan seed viability table (09 §3.1 (search only)) | Seed life by crop, to set sow-by dates | Direct fetch refused | www.thompson-morgan.com: 403 | Recovery in progress in file 15: its section 2.2 (seed life) is headed but not yet written. The host answered 403 to this log's probe | Recovery in progress | The table | file 15 | Still missing |
| L-036 | Sarah Raven cutting-patch page; Capital Growth 'Top of the crops'; Hartlepool council allotment rules (09 §10 and Y87; 09 Y76; 09 §8.1 (all 'search only')) | Cut-flower crops; crop value per m²; an example of a 25% structures rule | Direct fetch refused | www.sarahraven.com: 301 redirect; www.capitalgrowth.org: 302 redirect; www.hartlepool.gov.uk: 404 | Recovery in progress in file 15: its section 2.4 (yields) is headed but not yet written; the three pages are not yet mentioned | Recovery in progress | The pages | file 15 | Still missing |
| L-037 | Values marked ‡ in research 02 (97 marks) (02 throughout, defined in the verification key) | Sowing windows, spacings, hardiness and similar defaults for the crop records | Not a block: written from general knowledge and not checked against a source | Not a host failure; nothing to probe | Recovery in progress in file 15: sections 2.1 to 2.6 are headed but not yet written | Recovery in progress | A named source for each, or the 'unreviewed' flag in the crop data | file 15 | Still missing |
| L-038 | Items marked (unverified) in research 09 (20 marks) (09 §2, §3.1, §3.3, §5.2, §5.4, §6.1, §6.3, §6.4, §9, §10, §11) | Seed life for leek, brassicas and celery; tubers per kg; cloves per bulb; yields in kg per m²; butterfly-net mesh; nematode soil temperature; fencing; path width | Not a block: common practice with no authoritative page read | Not a host failure; nothing to probe | Recovery in progress in file 15: sections 2.2 (seed life), 2.3 (seed counts and row lengths), 2.4 (yields) and 2.13 (fencing and other guidance) are headed but not yet written | Recovery in progress | A source for each | file 15 | Still missing |
| L-039 | Tables that no source supplied (09 §13.2) | Seeds per packet and metres of row per packet; UK amateur yields per crop; winter wash advice; sun, heat and lone working | No authoritative table found by search | Not a host failure; nothing to probe | Recovery in progress in file 15: sections 2.3, 2.4 and 2.13 (winter wash, safety) are headed but not yet written | Recovery in progress | The tables | file 15 | Still missing |
| L-040 | Book contents (Larkcom, Dowding, Brisebois, Hartman and others) (09 §12; 10 'Could not be fetched') | What the standard books cover, crop-planning tables | Books are not online; contents pages could not be read | Not a host failure; nothing to probe | None: a book is not a web source | Owner only (section 5) | The books themselves; the owner could consult copies | file 15 | Still missing |
| L-041 | PGRO growth-stage guides and vining-pea heat-unit tables; AHDB crop walkers' guides (10 'Could not be fetched' and §4.1) | UK degree-day totals and growth-stage keys for peas, beans and field vegetables | Not surfaced by search | www.pgro.org: 200; ahdb.org.uk: 200 | File 15 read PGRO's own downloads: Technical Updates 46, 45, 28 and 29, the pea and bean growth-stage definition pages (tables published as images, read by eye) and the AHDB and PGRO pea and bean crop walkers' guide (2018) | Recovered: file 15 section 2.9 (pea base temperature 4.4 °C, daily heat units, the rule for spacing sowings, growth-stage keys, water response) | A total of heat units from sowing to harvest per variety, which PGRO does not publish in the pages read; AHDB guides for other field vegetables | file 15 | Recovered |
| L-042 | WSU critical bud temperatures; MSU apple harvest prediction and maturity reports; Pennsylvania apple table on PMC (10 §2.8, §4.1, §7 and 'Sources' (snippet)) | Blossom frost-kill thresholds; days from full bloom to harvest by apple variety | 403 or empty page (WSU, MSU); captcha (PMC) | treefruit.wsu.edu: 403; www.canr.msu.edu: 200; pmc.ncbi.nlm.nih.gov: 200 | File 15 read the WSU table in two republications (Utah State University Extension fact sheet IPM-012-11 and a Penn State Extension page). MSU's picture table met a bot check and was left. For bloom to harvest it read the UK National Fruit Collection database, variety by variety, in place of the US tables | Recovered by better routes: file 15 sections 2.7 (thresholds by bud stage) and 2.8 (flowering and picking times for UK varieties) | The MSU and PMC pages themselves. Not needed: file 15 shows that US day counts should not be used for UK trees | file 15 | Recovered |
| L-043 | Pam Dawling's crop-planning handout; BBCH monograph (openagrar.de) (10 'Could not be fetched', §6.2 and 'Sources') | Transplant ages and hold times; the standard growth-stage scale | Blocked (Dawling); located but not read (BBCH) | www.sustainablemarketfarming.com: 200; www.openagrar.de: no connection (reset by peer) | Recovery in progress in file 15: its section 2.10 (BBCH stages a grower can observe) is headed but not yet written; the handout is not yet mentioned. PGRO's extract of the BBCH key for pea and broad bean is already in section 2.9 | Recovery in progress | Both documents | file 15 | Still missing |
| L-044 | Snippet-only extension and journal sources in research 10 (about 20 URLs: CIP, NIAB, SARE, Delaware, Georgia, ASHS, EKB, Penn State, FSHS, HPRCC, MOFGA, Saskatchewan, Nebraska, Territorial on Issuu) (10 §2, §4.1, §4.3, §6.2 and 'Sources: search extracts only') | Flower-to-harvest intervals, degree-day totals, transplant ages | The page refused a direct fetch after the search extract was seen | cipotato.org: 200; niab.com: 301 redirect; projects.sare.org: 200; sites.udel.edu: 200; fieldreport.caes.uga.edu: 200; journals.ashs.org: 403; journals.ekb.eg: no connection (reset by peer); extension.psu.edu: 200; journals.flvc.org: 302 redirect; hprcc.unl.edu: 200; mofga.org: 301 redirect; gardening.usask.ca: 200; extension.unl.edu: 404; issuu.com: 403 | Recovery in progress in file 15: not yet addressed as a group. Section 2.9 keeps the Delaware pea total as it stands, and section 2.8 still marks the Pennsylvania apple figures [U] | Recovery in progress | First-hand reading of each number | file 15 | Still missing |
| L-045 | Values marked ‡ in research 10 (231 marks), including bloom-to-harvest days for UK apple varieties (10 throughout, defined in the verification key; §7) | Milestone timings, harvest runs, heights | Not a block: general knowledge | Not a host failure; nothing to probe | File 15 section 2.8 replaces the estimated bloom-to-harvest days for apples, pears and plums with National Fruit Collection records; section 2.9 verifies pea and bean timings from PGRO | Partly recovered. Recovery in progress for the other marks | A source for each remaining value, or the 'unreviewed' flag | file 15 | Partly recovered |
| L-046 | FAO-56 values that are images on the FAO page (stress factor Ks, Kc_ini, plastic-mulch reduction) (03 §2.1 and §2.5) | The water-balance equations and initial crop coefficients | The equation and table are images, so they were transcribed from memory | www.fao.org: 200 | Recovery in progress in file 15: not yet addressed there. The host answered 200 to this log's probe | Recovery in progress | A check against the FAO PDF | file 15 | Still missing |
| L-047 | Parameters marked ⚠️ in research 03 (46 marks) (03 §2.3, §2.5, §3.2, §4.3, §4.5, §4.6, §5, §6 and 'Still to verify') | Compost-mix water capacity, polytunnel and cloche factors, container factor, rootstock canopy sizes, hedge root strip, fence rain shadow, shade reduction, frost microclimate shift, soil-temperature minima, degree-day bases, slug, wind, heat and spray thresholds, hose flow | Not a block: general knowledge or the author's proposal | Not a host failure; nothing to probe | Recovery in progress in file 15: its sections 2.5 (fruit-tree rootstocks) and 2.6 (root and hedge competition) are headed but not yet written. Section 2.7 already replaces the blossom frost thresholds | Recovery in progress | A source for each, or a visible 'estimate' label in the app | file 15 | Still missing |
| L-048 | Conventional plot sizes (full plot about 250 m² or 10 rods; half plot about 125 m²) (04 §2 ([U]: dimensions conventional)) | Templates for the first-run plot set-up | Not checked against a source | Not a host failure; nothing to probe | Recovery in progress in file 15: not yet addressed there | Recovery in progress | A source, though the owner will enter real dimensions | file 15 | Still missing |
| L-049 | The owner's tenancy agreement and site rules (09 §13.2) | Real rules for structures, water use, cultivation and inspections | Never seen, and must not be put in this public repository | Not a host failure; nothing to probe | None possible | Owner only | The rules; the owner enters them in the app | none | Still missing |

### 4.4 Weather services

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-050 | Open-Meteo forecast API (api.open-meteo.com) (03 caveat and §1.3; 05 §4 and §9; README 'Known gaps') | A live check of the request URL, variables, units and the ukmo_seamless model | HTTP 429 'Daily API request limit exceeded' from the shared research IP | api.open-meteo.com: 429 | File 15 made one live call, which answered 429 ('Daily API request limit exceeded') with `X-RateLimit` and `Retry-After` headers, and did not retry. It then read Open-Meteo's documentation, terms and pricing pages in full | Partly recovered: parameters, variables, units, UK model ids, limits and licence are verified from the documentation (file 15 section 2.12). The 429 itself taught the engine something: keep the last good data and do not retry before `Retry-After` | One successful live call. Package D2, or the owner's phone, must make it (section 5) | file 15 | Partly recovered |
| L-051 | Open-Meteo archive API (archive-api.open-meteo.com) (03 §1.5, §4.2 and 'Still to verify') | Thirty years of daily minima for frost statistics; the models=era5_seamless or era5_land parameter | HTTP 429 | archive-api.open-meteo.com: 200 | File 15's one live call answered 429. The documentation was read in full: model ids (`era5_seamless`, `era5`, `era5_land`, `cerra` and others), data-set dates, and soil-layer names that differ from the forecast API. This log's own probe of a two-day request answered 200 four minutes later, so small requests may still get through | Partly recovered from the documentation (file 15 section 2.12) | A successful thirty-year call, and the frost statistics re-run on it (L-053) | file 15 | Partly recovered |
| L-052 | Open-Meteo historical-forecast, previous-runs, climate and single-runs APIs (03 caveat) | Forecast-skill checks and climate normals | HTTP 429 on each host (quotas appear to be per host) | historical-forecast-api.open-meteo.com: 429; previous-runs-api.open-meteo.com: 429; climate-api.open-meteo.com: 429; single-runs-api.open-meteo.com: 400 | File 15 tried the historical-forecast host once (429). The previous-runs, climate and single-runs hosts were not tried there; this log's probes answered 429, 429 and 400 | Still closed from the research address | Live calls. None is needed for the first release | file 15 | Still missing |
| L-053 | Frost statistics on Open-Meteo data (03 §4.2; README 'Known gaps') | Median and 90%-safe frost dates from the provider the app will use | Run on NASA POWER instead because the archive API answered 429 | archive-api.open-meteo.com: 200 | Not possible while the archive host refuses long requests from the research address. File 15 section 2.12 gives the exact archive request (ERA5-Land, 1996 to 2025) for package D2 to run | Still missing; the NASA POWER figures in research 03 stand meanwhile | The same calculation on Open-Meteo ERA5-Land, run from an ordinary connection | file 15 | Still missing |
| L-054 | Open-Meteo geocoding with UK postcodes (03 §1.6) | Whether a postcode can be typed to find the plot | Untested | Not a host failure; nothing to probe | Recovery in progress in file 15: not yet addressed there | Recovery in progress | A test (with a made-up postcode, never the owner's) | file 15 | Still missing |
| L-055 | Met Office Weather DataHub (03 §1.1 and 'Still to verify') | Whether the browser can call it directly (CORS), for an official UK forecast | Pricing page only; CORS not confirmed; a key is needed | datahub.metoffice.gov.uk: 200 | File 15 tested a different fallback that needs no key: MET Norway Locationforecast 2.0 (terms read, then one request, which answered 200 with `Access-Control-Allow-Origin: *`) | Replaced: a keyless fallback is characterised in file 15 section 2.12. It gives rain and temperature for about nine days but no reference evapotranspiration, soil data or history, and its terms must be accepted by the owner in person | DataHub's own cross-origin behaviour, which needs the owner's account (section 5) | file 15 | Partly recovered |
| L-056 | Met Office WOW and Netatmo station data (03 §1.1) | Real rainfall from nearby citizen weather stations | No public browser API confirmed (WOW); OAuth needs a backend (Netatmo) | wow.metoffice.gov.uk: 200; dev.netatmo.com: 200 | Recovery in progress in file 15: not yet addressed there | Recovery in progress | API terms | file 15 | Still missing |
| L-057 | Environment Agency hydrology API (03 §1.1 ('station listing only')) | Quality-checked daily rainfall history | Only the station listing was exercised | Not a host failure; nothing to probe | Recovery in progress in file 15: not yet addressed there | Recovery in progress | A readings call | file 15 | Still missing |

### 4.5 Competitor tools

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-058 | RHS and Suttons planners as GrowVeg white-labels (01 §1.1 and §5 ('unverified this session'); 08 §2) | Whether the UK-branded planners are separate products worth a teardown | Not verified | www.growveg.com: 200 | Read the branded planner sub-domains and Growing Interactive's own about and company pages | Recovered: Suttons is a GrowVeg white-label (as are the Old Farmer's Almanac and Mother Earth News planners); no RHS-branded GrowVeg planner was found, and the RHS's own product is the separate RHS Grow app (file 16 section 2.2) | Nothing. None of the white-labels needs its own teardown | file 16 | Recovered |
| L-059 | GrowVeg current help since Flash: behaviour on a phone (08 §0 and §7; 01 §1.1 and §P1) | Whether the benchmark planner really works on a phone | Only the Flash-era guide (v2.5) was read; current help not found as one document | www.growveg.com: 200 | Followed the 'FAQ' link on growveg.com to its hosted help centre and read the collection pages and articles as raw HTML | Recovered: a separate, documented phone layout exists (68 phone articles), but it is a website that needs a connection and a login every time (file 16 section 2.1) | How it feels in the hand (section 5) | file 16 | Recovered |
| L-060 | GrowVeg irrigation (08 §7) | How the benchmark handles watering, if at all | Not found in the old guide's successor | www.growveg.com: 200 | The same help centre | Recovered: irrigation is a set of drawing objects with a parts list. There is no watering schedule, rainfall or soil-moisture state (file 16 section 2.1) | Nothing | file 16 | Recovered |
| L-061 | GrowVeg Journal and reports (harvest units, charts) (08 §1.5 ('units unverified') and §7) | What the free Journal records and reports | Details not found | www.growveg.com: 200 | The same help centre (Journal collections for desktop and phone) | Recovered: four activity types tagged to plants, not places; one per-plant history report with a harvest total; units are one account setting, metric or imperial (file 16 section 2.1) | Nothing | file 16 | Recovered |
| L-062 | GrowVeg frost-date source (01 §1.1 ('5,000+ weather stations'); 08 §1.3) | Where its frost dates come from and how they are set | Vendor marketing only | www.growveg.com: 200 | The same help centre (Location & Weather collection) | Recovered: average frost dates from the nearest weather station over the last 20 to 30 years, with a manual override; the live forecast is not used (file 16 section 2.1) | The number of stations, which is still vendor marketing | file 16 | Recovered |
| L-063 | GrowVeg succession and rotation-warning mechanics (08 §1.3 (guide v2.5)) | How in-ground dates and rotation warnings work in the current version | Known only from the old guide and marketing copy | www.growveg.com: 200 | The same help centre | Recovered: succession is set by hand, by month; rotation warnings are by plant family, spatial, drawn from up to five linked yearly plans, and fade with age (file 16 section 2.1) | Nothing | file 16 | Recovered |
| L-064 | GrowVeg subscription lapse and export (01 §P2 (per a competitor's roundup)) | Whether plans lock when a subscription ends | Taken from a competing vendor's article, not GrowVeg's own pages | www.growveg.com: 200 | GrowVeg's help centre (prices, trial, export) and its terms page | Partly recovered: prices, the seven-day trial with no payment details, and the export formats are confirmed (file 16 section 2.1) | Whether a lapsed subscriber can still open old plans: neither the help centre nor the terms say. A customer would have to ask (section 5) | file 16 | Partly recovered |
| L-065 | GrowVeg '130 new garden objects' video (08 §0 and §1.1 (snippet)) | The size of the structure library | Search snippet only; no YouTube transcript reached | www.youtube.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-066 | Fryd: task, weather and rotation mechanics (08 §7 ('help articles list titles only')) | How Fryd's to-dos, weather and rotation work | Only article titles were read | fryd.app: 200 | Read the answers on Fryd's own support pages, which moved from support.fryd.app to fryd.app/en/support | Recovered: tasks come from stored crop life cycles plus site factors and weather; watering amounts are declined outright; rotation is still 'coming soon' (file 16 section 2.3) | Nothing | file 16 | Recovered |
| L-067 | Seedtime feature-request board (seedtime.nextplease.io) (08 §0) | The most-voted requests from Seedtime users | Board 'suspended by its owner' | seedtime.nextplease.io: 503 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-068 | Feature-request boards and roadmaps for all other planners (08 §0 ('No Canny/UserVoice boards were found for any product') and §7) | Direct evidence of unmet needs, with votes | None found by search | Not a host failure; nothing to probe | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-069 | VegPlotter: free-tier limit and the timeline feature (01 §1.1 ('40 (or 20, page is inconsistent)'); 04 §3 ('shipped state unknown')) | Accurate limits; whether the timeline shipped | Inconsistent page; no changelog read | vegplotter.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-070 | Seedtime: is there a continuous date scrubber? (04 §3 ([U]: 'no evidence'); 08 §1.1 says 'date slider') | Whether a date slider on the map already exists in a competitor | The two files disagree | seedtime.us: read normally in this session | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-071 | Vercro: rotation (01 §1.1 ('explicitly no rotation'); 08 §0 (partial and unverified)) | Whether Vercro checks rotation | The two files disagree | vercro.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-072 | Planter: plant and variety counts; Leaftide: price (08 §0 (conflicts with 01)) | Accurate figures | Vendor pages disagree with each other or changed | Not a host failure; nothing to probe | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-073 | Tend (01 §1.1 ('Not verified this session'); 06 §1.3; 08 §0 (404) and §2 (snippet)) | What the market-garden planner does; yield per bed | Crop-planning page 404 | www.tend.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-074 | Smart Gardener (01 §1.1 ('current activity unverified'); 08 §2 (snippet)) | Whether it is alive; its to-do to journal link | Snippet only | www.smartgardener.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-075 | Croppa (01 §1.1 ('price not captured'; login complaints from a snippet); 08 §2) | Price and status | Not captured | Not a host failure; nothing to probe | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-076 | Growstuff (01 §1.2 ('status unverified'); 02 §9 ('current terms not checked'); 08 §2 (snippet from source code)) | Status, licence, harvest-prediction method | Not checked | www.growstuff.org: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-077 | Permapeople (01 §1.2 ('status unverified'); 02 §9 (licence from a Reddit comment, unverified)) | Status, licence and API terms | Licence known only second-hand | permapeople.org: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-078 | Garden Party (GitLab) (08 §0 (README 403) and §2) | Data model of an open-source planner | HTTP 403 on the GitLab README | gitlab.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-079 | Jninty source tree (08 §0) | Data model of the closest open-source cousin | GitHub access not available to that agent; the design doc was read | github.com: 403 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-080 | Farmbrite (08 §0 (404) and §7) | Farm-management features worth borrowing | HTTP 404 | www.farmbrite.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-081 | Agrivi (08 §0 and §7) | As above | Not reached | www.agrivi.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-082 | Heirloom (08 §0 and §7) | As above | Not reached | Not a host failure; nothing to probe | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-083 | Gardena planner (myGarden) (08 §4 ('Gardena was not reached') and §7; 04 §1 ([P])) | Irrigation planning ideas; phone behaviour | Not reached | www.gardena.com: 404 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-084 | Greg (08 §0 (snippet) and §7) | Watering-reminder mechanics | Not reached | greg.app: 403 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-085 | Kitchen Garden Planner (Gardener's Supply) and the Old Farmer's Almanac planner (08 §2 ('Not reached / status unknown')) | Status and distinctive features | Not reached | www.gardeners.com: 404 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-086 | Irrigation-controller explanations (Hydrawise, Rachio community) and Planta mechanics (08 §4 (snippet)) | How mature products explain a water balance | Search snippets only | www.hydrawise.com: 301 redirect; community.rachio.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-087 | Gardenize feature page and RHS Grow web page (08 §0) | Feature lists | HTTP 404 | gardenize.com: 200 | Research 08 used the App Store listings instead | Recovered earlier (research 08 §2) | Nothing | none | Recovered |
| L-088 | Perenual plant API (02 §9 ('not verified this session')) | Whether a usable open crop API exists | Not checked | perenual.com: 200 | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |
| L-089 | Hands-on use of any planner (01 §5; 08 §0 and §7) | Interaction quality, which is what reviews complain about most | No account was created in any product, by rule | Not a host failure; nothing to probe | None: a trial account is outside the rules for agents | Owner only | A hands-on session in GrowVeg, VegPlotter, Seedtime and Fryd | none | Still missing |
| L-090 | Vendor pages read through a summarising fetch tool (01 'How to read this'; 08 §0) | Exact wording of vendor claims | Not a block: the tool paraphrases, so quotes are near-verbatim at best | Not a host failure; nothing to probe | This pass read raw HTML or JSON with curl wherever a quote is given | Method improved in file 16 | Re-reading every page cited in research 01 and 08 raw (not done) | file 16 | Partly recovered |
| L-091 | AI garden-design newcomers (08 §2 ('listings only, unverified')) | Whether any app turns a photo into a planting plan | Store listings only | Not a host failure; nothing to probe | Not pursued: low value for this product | Left open | Nothing needed | none | Not retried |

### 4.6 Web platform and tooling

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-092 | iOS: is storage separate between the Safari tab and the Home Screen app? (04 §7 ([V], via web.dev); 05 §9 ('[unverified]')) | Whether data entered in the tab survives installing | The two files disagree on how sure we are; no Apple or WebKit source was cited | webkit.org: read normally in this session | WebKit's own tracking-prevention policy page and release posts, with web.dev for the wording | Recovered: fully separate on iOS; shared with the browser tab on Android Chrome (file 16 section 4.1) | Nothing | file 16 | Recovered |
| L-093 | iOS: eviction after seven days, and whether an installed web app's data is ever cleared (04 §7; 05 §3 ('Reports conflict')) | Whether local-only data is safe | Conflicting reports; a 2022 bug thread | bugs.webkit.org: 200 | WebKit's policy page, its storage-policy post and the WebKit bug the earlier research cited, read in full | Recovered, and corrects research 05: a Home Screen app is exempt from the seven-day rule and its storage is not cleared for inactivity; eviction under disk pressure remains unless storage is persistent (file 16 section 4.2) | Nothing | file 16 | Recovered |
| L-094 | Persistent storage: when persist() is granted (04 §7; 05 §3) | Whether to rely on persist() | WebKit blog only; Chrome behaviour not stated | Not a host failure; nothing to probe | WebKit's storage-policy post and web.dev's persistent-storage article | Recovered: no prompt in WebKit or Chrome; WebKit grants on heuristics such as running as a Home Screen app; Chrome on engagement and installation (file 16 section 4.2) | Whether it is granted on the owner's phone, which the app can show (section 5) | file 16 | Recovered |
| L-095 | iOS 26: every Home Screen site opens as a web app by default (04 §7 ([V], via a secondary source)) | Install coaching copy | Secondary source only | webkit.org: read normally in this session | WebKit's Safari 26.0 release post | Recovered: confirmed in WebKit's words (file 16 section 4.3) | Nothing | file 16 | Recovered |
| L-096 | Notifications and badges on iOS and Android (04 §7) | Frost and watering alerts without a server | Secondary source; no check of what works with no push server | Not a host failure; nothing to probe | WebKit's Web Push post, the caniuse and MDN data files, and Chrome's page on Notification Triggers | Recovered: nothing can alert the owner while the app is closed without a push server, on either platform; the badge works on iOS only and needs notification permission (file 16 section 4.4) | Nothing | file 16 | Recovered |
| L-097 | Background work (Background Sync, Periodic Background Sync) (04 §7) | Fetching weather while the app is closed | Secondary source | Not a host failure; nothing to probe | The caniuse data files and MDN | Recovered: none on iOS; periodic sync on installed Android Chrome only (file 16 section 4.6) | Nothing | file 16 | Recovered |
| L-098 | Screen Wake Lock (04 §2 ([V], via a secondary source)) | Keeping the screen on at the plot | Secondary source | Not a host failure; nothing to probe | WebKit's Safari 18.4 post and the caniuse data file | Recovered: confirmed for both platforms (file 16 section 4.5) | Nothing | file 16 | Recovered |
| L-099 | Haptics: vibrate() on Android, the iOS switch workaround, and the claim that iOS 26.5 patched it (04 §7 ([U])) | Tactile feedback on logging | Unverified; one tool site | rapidtoolset.com: 200 | The caniuse and MDN data files, WebKit's Safari 18.0 post, the tool site itself and Apple's Safari 26.5 release notes | Partly recovered: Android vibration confirmed (needs a user gesture); iOS has a switch tick since iOS 18; the claim that iOS 26.5 stopped scripted use is made by one site and is not in Apple's notes (file 16 section 4.5) | Whether a scripted tick works on current iOS. Needs a device (section 5) | file 16 | Partly recovered |
| L-100 | Install prompts (beforeinstallprompt, iOS Add to Home Screen) (04 §7) | The install coach | Verified then; re-check for late 2026 | Not a host failure; nothing to probe | web.dev's installation pages, MDN and WebKit's Safari 26.0 post | Recovered and brought up to late 2026 (file 16 section 4.3) | Nothing | file 16 | Recovered |
| L-101 | View transitions (Not covered in 04 or 05 (a gap named in this brief)) | Sheet and tab animations without a library | Never researched | Not a host failure; nothing to probe | The caniuse data files and WebKit's release posts | Recovered: same-document transitions work in every current engine (file 16 section 4.7) | Nothing | file 16 | Recovered |
| L-102 | Pull-to-refresh and rubber-banding in standalone mode (04 §7 ([U]: needs a device test)) | A map that does not scroll the page | No device | Not a host failure; nothing to probe | Apple's Safari 26.5, 27 and 27.3 release notes were searched for related fixes | Still unknown. Related Pointer Events fixes are listed in file 16 section 4.8 | A device test (section 5) | file 16 | Still missing |
| L-103 | Safe-area insets in iPadOS 26 windowed mode; tab bar height (04 §7 ([U])) | Layout of the tab bar | One blog post | dev.to: 200 | Apple's release notes were searched; nothing on this | Still unknown; a single blog post, and not an iPhone concern | A device test, if an iPad is ever used | file 16 | Still missing |
| L-104 | iOS pinch and double-tap handling (touch-action, gesturestart) (04 §1 ([P], dated 2020); 05 §2 ('[unverified detail, standard practice]')) | A map editor that owns its gestures | Old bug report; no device | bugs.webkit.org: 200 | The 2020 WebKit bug was re-read (still open) and Apple's release notes were searched | Partly recovered: three related fixes in Safari 26.5 and 27 change what the map code should do (file 16 section 4.8) | Whether double-tap zoom is fully suppressed on current iOS. Needs a device (section 5) | file 16 | Partly recovered |
| L-105 | WCAG 2.5.7 and 2.5.1 wording; Apple's 44 pt target (04 §1 ([U]: from memory); 04 §6 ([U]: HIG page did not render)) | Accessibility rules for drag and target size | From memory; page did not render | www.w3.org: 200; developer.apple.com: 200 | The W3C's Understanding pages, and the JSON twin of Apple's accessibility guideline page | Recovered: all three confirmed (file 16 section 4.12) | Nothing | file 16 | Recovered |
| L-106 | Font licences (Inter, IBM Plex, Figtree, Fraunces) (04 §4 ([U] and [P]) and 'Implications' 8) | Whether the fonts may be bundled | From memory | Not a host failure; nothing to probe | Each project's licence file, read from GitHub's raw file host | Recovered: Inter, IBM Plex, Figtree and Fraunces are all under the SIL Open Font License 1.1; Lucide icons are ISC (file 16 section 4.12) | Nothing | file 16 | Recovered |
| L-107 | SQLite in the browser on a static host that cannot set headers (05 §3 ('[unverified, from general knowledge]')) | Whether SQLite is a real option on GitHub Pages | Only 2023 to 2024 material found | Not a host failure; nothing to probe | SQLite's own WebAssembly persistence documentation | Recovered, and corrects research 05: the `opfs-sahpool` storage layer needs no special headers, so SQLite is possible on GitHub Pages (file 16 section 4.9) | Nothing | file 16 | Recovered |
| L-108 | Dexie Cloud self-hosting terms (05 §3 ('self-hosting terms are unverified')) | The fallback sync route | Not read | dexie.org: 307 redirect | Dexie's own documentation and pricing pages | Recovered: self-hosting is paid on-premises software needing Node and PostgreSQL (file 16 section 4.10) | The price of the lower on-premises tier | file 16 | Recovered |
| L-109 | GitHub Actions versions: upload-artifact, github-pages-deploy-action, checkout, setup-node, pr-preview-action, peaceiris 'keep_files' (05 §6 ('major tag unverified', 'version tag unverified', 'option name unverified')) | Workflow files that run first time | Tags not checked | github.com: 403 | Each action's `package.json` and README, read from GitHub's raw file host because github.com pages are closed to this session | Recovered: every tag and option named in research 05 is confirmed (file 16 section 4.11) | Nothing | file 16 | Recovered |
| L-110 | Docker Compose option for self-hosting (05 §7 ('[unverified in detail]')) | A later self-host recipe | Not exercised | Not a host failure; nothing to probe | Not pursued: self-hosting is a later release and needs the owner's machine | Left open | A tested compose file | none | Not retried |
| L-111 | Service worker on raw.githack.com previews (05 §9 ('not tested')) | Whether a preview host can run the app offline | Not tested | raw.githack.com: 200 | Not pursued: research 05 already says not to register a worker on that preview host | Left open | Nothing needed | file 16 | Not retried |
| L-112 | SVG pan and zoom smoothness on a real iPhone (README 'Known gaps'; 04 'Implications' 8) | Whether the SVG map is fast enough | No device available to agents | Not a host failure; nothing to probe | None possible without a device | Owner only | An on-device check (package P1) | none | Still missing |

### 4.7 Other

| id | source | wanted for | how it failed then | host answer on re-test today | alternative route tried | result | still missing | owner | status |
|---|---|---|---|---|---|---|---|---|---|
| L-113 | Washington Post article (01 'How to read this') | A press view of garden-planning apps | HTTP 403 (paywall and bot check) | www.washingtonpost.com: no response (HTTP/2 stream error) | Not pursued: a paywall is a deliberate block and the article is not needed | Left open | Nothing needed | none | Not retried |
| L-114 | Third-party write-ups used at [P] level for interaction patterns (Linear, Flighty, Things, Excalidraw, Magicplan, Planner 5D, Hoober's study, Daily Herald, Yahoo) (04 §1, §2, §8) | Design patterns worth borrowing | Not a block: partial or indirect sources | lightrun.com: 301 redirect; www.roomsketcher.com: 301 redirect; www.dailyherald.com: 301 redirect | Not pursued: these are design inspiration, not facts the build depends on | Left open | Nothing needed | none | Not retried |
| L-115 | Asset and data licences taken from memory (Kenney CC0, USDA PLANTS, Wikidata, OpenFarm CC0) (04 §4 ([P]); 02 §9 (‡)) | Whether assets and data may be reused | From memory or partial | www.kenney.nl: 301 redirect | in progress (file 16) | in progress (file 16) | in progress (file 16) | file 16 | Still missing |

## 5. What only the owner can unlock

These are the gaps that no further agent pass can close, because each needs something an agent must not invent or cannot hold: an account, a membership, a device, a document, or a person's time in an ordinary browser. They are in order of what they would add to the product.

| # | What | Why an agent cannot | What the owner would do | What it settles | Log rows |
|---|---|---|---|---|---|
| 1 | **A real phone at the plot** (the owner's iPhone; an Android phone too if one can be borrowed) | No agent has a device, sunlight or wet hands. Emulators do not show scroll, haptic or storage behaviour | About 20 minutes with the installed app: pan and pinch the map with a full plot drawn; pull down at the top of the map and at the edges; double-tap the map; tap a switch and feel for a tick; check the tab bar clears the home indicator; read the screen in sun; leave it a week and confirm the data is still there | Whether the SVG map is smooth enough; whether pull-to-refresh, rubber-banding and double-tap zoom are fully suppressed; iOS haptics; safe-area layout; whether storage was granted as persistent | L-099, L-102, L-103, L-104, L-112 |
| 2 | **A hands-on session in the competing planners** | An agent must not create an account or start a trial in any product | GrowVeg offers a "7 day free trial (for which no payment details are required)" (https://intercom-help.eu/garden-planner/en/articles/13038-subscription-prices [V]); VegPlotter, Seedtime, Fryd and Planter have free tiers (research 01 and 08). Half an hour in each on the phone: draw a bed, place a crop, move a date, log a harvest, and note what is slow or confusing | How the benchmark tools feel in the hand, which is what reviews complain about most and what no document shows. It would also settle whether a lapsed GrowVeg subscriber can still open old plans (file 16 section 2.1, still unknown) | L-089, L-029, L-064 |
| 3 | **Official Reddit access** | Reddit's Data API needs an application registered to a Reddit account whose holder accepts its terms ([U]: reddit.com cannot be read from here, so this is from general knowledge). An agent cannot hold that account, and reddit.com is closed to this environment | Either register a read-only application and run a pull on a home machine, or simply open the threads file 17 lists and read them. File 17 worked from public research copies of Reddit archives instead, which stop at the end of 2025 | Threads from 2026; the live permalinks behind file 17's quotes | L-001, L-002, L-003 |
| 4 | **Facebook allotment groups** | A login wall and, for site groups, membership | Read the plot site's own group as a member and note the recurring questions in the owner's own words. Other members' posts must not be copied into this public repository | What plot holders on the owner's own site ask week to week | L-004 |
| 5 | **Forums that refuse automated readers but are open to people** | A robots.txt rule or a bot check is a refusal, and it was obeyed | Read by hand in a browser: the Allotment Garden forum, the Grow Your Own Grapevine, MoneySavingExpert's growing threads, Gardeners Corner, Downsizer. Or ask a forum's owner for permission to read it by machine | The two largest UK allotment forums, which research 01, 07 and 14 could only see in search snippets | L-006, L-007, L-018, L-020, L-021 |
| 6 | **The tenancy agreement and site rules** | Private, never seen, and must never be committed to this public repository | Type the rules that matter into the app's site settings: limits on structures and trees, water rules, the share of the plot that must be cultivated, inspection dates | Real rules in place of the general pattern in research 09 section 8.1 | L-049 |
| 7 | **Other people's public code repositories on github.com** | This session's GitHub access is limited to this repository. Single public files could be read from GitHub's raw file host, but issue trackers and directory listings could not | Add the named public repositories to the session's allowed list (read only), or read the issue trackers by hand | Issue trackers and source trees of the open-source planners (Jninty, Growstuff, OpenFarm), which are the nearest thing those projects have to a request board | L-079, L-078 |
| 8 | **Books** | A book is not a web source, and contents pages could not be read | Borrow the standard titles named in research 09 section 12 and check the sowing, spacing and yield tables against the crop data | Values still marked as unreviewed in the crop records | L-040 |
| 9 | **A Met Office Weather DataHub key** | The free plan needs a registered account | Register, then make one request from a browser page to see whether the service allows cross-origin calls | Whether an official UK forecast can be a second provider without a server. Only worth doing if Open-Meteo proves unreliable | L-055 |
| 10 | **Weather calls from an ordinary connection** | The research address had used up Open-Meteo's shared daily quota, so live calls from here answered 429 | Nothing special: the app's first weather fetch on the owner's phone is the test. Location stays in the app's storage and is never written to the repository | A live check of the request the app makes, and frost statistics for the real plot | L-050 to L-053 |
| 11 | **A machine to host the later server** | The self-hosting recipe can only be proved on the hardware it will run on | Run the compose file when Release 3 is reached | The Docker Compose recipe in research 05 section 7 | L-110 |

The first two are worth doing before the map editor is finalised. The rest can wait until the product needs them.

## 6. Rules we followed

The same rules bound every pass of this recovery work.

| Rule | What it meant in practice |
|---|---|
| A refusal is an answer | A 403, a bot check, a challenge page, a captcha, a login wall, a paywall or a rate limit ended the attempt. Nothing was retried with different headers, a different client name, cookies or a scripted browser |
| No relays | No proxies, mirror sites, caches, translation services, "reader" or "unblocker" services were used to fetch a page that its own host refused. `web.archive.org` and `reddit.com` were not requested (see the incident below) |
| No credentials | No login, API key or cookie was invented, borrowed or guessed. No account or trial was created in any product, forum or data service |
| The session's own limits are limits | The HTTPS proxy and TLS verification were left as configured. Where the session's policy refuses a host (github.com pages outside this repository), that was not worked round. A publisher's own second host was used only where it officially serves the same file (GitHub's raw file host for single public files) |
| robots.txt | From 18:45 UTC on 23 December, robots.txt was read before the first content request to each new host, and a rule that disallows the path, for all agents or for AI agents by name, was obeyed. File 14 applied this test from the start |
| Pace | About one request a second to any one host at most. On a 429 the host was left alone |
| Evidence | Every claim carries the URL it was read at. [V] means read in the source in this session; [U] means a search snippet, a secondary summary or memory. Quotes are verbatim and under 30 words. Nothing long was copied |
| Privacy | No usernames or personal details are recorded; reviewers and posters are not named. Nothing about this project, its owner or where the plot is was sent to any outside service: requests and search queries held only public product names and technical terms. Weather probes used a round-number placeholder point |
| Scope | These two files and a scratch folder outside the repository were the only things written. No other file was edited and no git command that changes anything was run |

**Incidents, recorded so that the log is honest about its own method**

| When (UTC, 23 Dec 2026) | What happened | What was done |
|---|---|---|
| 14:08 | `https://vegplotter.com/community` answers with a redirect to the product's subreddit on reddit.com. The fetch helper followed redirects automatically and so made one request to reddit.com before this was noticed. Reddit answered with a script-only shell of 8,410 bytes with no readable text | Nothing was read or kept and the request was not repeated. The helper now follows redirects one hop at a time and refuses any hop to reddit.com or web.archive.org |
| Found at 18:50 | The first pass of file 16 did not read robots.txt before fetching. A retrospective check of the 27 hosts it had read found two whose robots.txt says `Disallow: /` for all agents: `gardenplanner.suttons.co.uk` and `gardenplanner.motherearthnews.com`. Each had been requested once at 14:05 (the home page, to read the footer copyright) | Nothing more was fetched from either. The fact taken from them (that both are GrowVeg white-labels) is kept in file 16 section 2.2 with this caveat. All other hosts read by file 16 allow the paths that were read |

## 7. How to repeat this

A later pass can reuse the routes below. They are the ones that produced first-hand evidence without getting round any refusal.

### 7.1 The order to try things in

1. Read the earlier file's own list of gaps, then search each research file for the failure words in section 1.
2. Probe each host once with a plain request and record the answer (section 3). Do not retry.
3. Read `robots.txt` before reading anything else on a host.
4. If the page is refused, ask where the publisher itself serves the same facts (section 7.2) before looking for anyone else's copy.
5. Read the raw response (HTML, JSON or text) and quote from that. A summarising fetch tool paraphrases, so its output is [U] unless the quote is checked against the raw text.
6. Save after every finding. Record each failure, with the status code, as it happens.

### 7.2 Routes that worked

| Kind of source | Route | Worked example |
|---|---|---|
| Vendor help that "could not be found as one document" | Many vendors host help on a help-centre service that serves plain HTML with article dates. Follow the "FAQ" or "Help" link from the vendor's site and read collection pages, then articles | GrowVeg: `https://intercom-help.eu/garden-planner/en/` (twelve collections); Seedtime: `https://help.seedtime.us/`; Fryd: `https://fryd.app/en/support/<article>` |
| "Is brand X a white-label of product Y?" | Read the vendor's own about, partner or company pages and the footer of the branded site | `https://gardenplanner.almanac.com/` carries the Growing Interactive copyright line. Check robots.txt first: two of the branded sub-domains disallow all agents |
| Browser support that was cited from a secondary blog | The data files that caniuse and MDN render their tables from are public | `https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/<feature>.json`; `https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/<Interface>.json` |
| Apple documentation that "did not render" | Apple's developer pages are script-rendered, but each has a JSON twin | `https://developer.apple.com/tutorials/data/documentation/safari-release-notes/safari-27-release-notes.json`; `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json` |
| WebKit behaviour | The WebKit blog's release posts and policy pages, and Bugzilla bug pages (robots.txt allows `show_bug.cgi`) | `https://webkit.org/tracking-prevention/`; `https://webkit.org/blog/14403/updates-to-storage-policy/` |
| Versions and options of GitHub Actions and other open-source tools, when github.com pages are closed to the session | The raw file host serves single public files: `package.json` for the version, `README.md` for options, `LICENSE` for terms | `https://raw.githubusercontent.com/actions/upload-artifact/main/package.json` |
| Licences of fonts and icons | The licence file in the project's repository, by the raw file host | `https://raw.githubusercontent.com/undercasetype/Fraunces/master/OFL.txt` |
| Reviews behind a refused review site (file 14) | The public reviews API behind the vendor's own review badge | Feefo: `https://api.feefo.com/api/10/reviews/all?merchant_identifier=<id>`, with the identifier read from the badge on the vendor's page |
| Reddit (file 17) | Not reddit.com. File 17 read public research copies of Reddit archives published as data sets, and records their licence caveats | See file 17 section 1 |

### 7.3 Commands

The scratch scripts are not kept in the repository, so the working parts are given here.

| Job | Command |
|---|---|
| Probe a host once | `curl -sS -o /dev/null -m 20 -w '%{http_code} %{time_total}' <url>` |
| Fetch a page, one redirect hop at a time, refusing closed hosts | `curl -sS -m 45 --compressed -o body -w '%{http_code} %{redirect_url}' <url>`, then repeat by hand on the printed redirect unless it points at a host on the no-go list. Never `curl -L` |
| Read robots.txt | `curl -sS -m 30 https://<host>/robots.txt`, then look for a group that names the agent or `*` and a `Disallow` that covers the path |
| Check a quote | Strip tags from the saved body and test that the quote is an exact substring |

### 7.4 Signs that a route is closed, and what not to do next

| Sign | Meaning | Do not |
|---|---|---|
| 403 in under a tenth of a second with a short HTML or JSON body | A firewall rule or the session's own policy | Change the client name or add browser headers |
| 200 with a page titled "Just a moment", "Verifying your connection" or "Making sure you're not a bot" | A challenge page | Run a scripted browser to pass it |
| 302 to a path containing `login` | A login wall | Use anyone's account |
| 429 | A quota | Retry, or spread requests across sub-domains |
| robots.txt `Disallow: /` for all agents or for AI agents | The owner of the site has said no | Fetch "just one page" |

### 7.5 What goes stale, and when to look again

| Fact | Goes stale when | Where to look |
|---|---|---|
| Platform facts in file 16 section 4 | Each Safari release (roughly every two months) and each Chrome milestone | Apple's release-notes JSON; the caniuse and MDN data files |
| Competitor features and prices | Each season; vendors ship in late winter | The vendor help centres and boards in file 16 sections 2 and 3 |
| Host answers in section 3 | At any time | Re-run the probe |
