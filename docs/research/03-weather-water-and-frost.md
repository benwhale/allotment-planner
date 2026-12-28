# 03 — Weather data, soil-water modelling and frost prediction

Research date: 23 Dec 2026. Test location: Birmingham, lat 52.48, lon -1.89.

**Verification legend**

- ✅ **Verified** — I made the call or fetched the page in this session.
- 📄 **Docs only** — read from official documentation, not exercised live.
- ⚠️ **Unverified** — from general knowledge or secondary sources; check before relying on it.

> **Important caveat on Open-Meteo verification.** The research sandbox shares one egress IP with other users, and that IP had already used Open-Meteo's free daily quota. `api.open-meteo.com` (forecast), `archive-api`, `historical-forecast-api`, `previous-runs-api`, `climate-api` and `single-runs-api` all returned `429 {"reason":"Daily API request limit exceeded. Please try again tomorrow.","error":true}`. Quotas appear to be counted per host, because `ensemble-api`, `geocoding-api` and `satellite-api` answered normally. So: the forecast and archive endpoints are 📄 docs-only here, and the frost calculation in §4 was run on NASA POWER data instead. **Re-run both against Open-Meteo from a normal connection before building on them.**

---

## 1. Weather APIs

### 1.1 Recommendation

Use **Open-Meteo** as the single primary source (forecast, recent past, long history, geocoding), with the **Environment Agency rain-gauge API** as an optional "nearest real gauge" cross-check, and a **manual rain-gauge reading** as the top-priority override. Everything listed as recommended is keyless and sends `Access-Control-Allow-Origin: *`.

| Source | Key? | CORS | Use for | Status |
|---|---|---|---|---|
| Open-Meteo forecast | No | `*` | 16-day forecast, 92 past days, ET0, soil temp/moisture | 📄 (429 here; CORS headers seen on the 429 response ✅) |
| Open-Meteo archive | No | `*` | 1940→now daily history for frost stats, GDD normals | 📄 |
| Open-Meteo ensemble | No | `*` | Probabilities ("70% chance of ≥5 mm", "P(frost)") | ✅ |
| Open-Meteo geocoding | No | `*` | Place-name search | ✅ |
| Environment Agency flood-monitoring rainfall | No | `*` | Real 15-min tipping-bucket gauges, last ~4 weeks | ✅ |
| Environment Agency hydrology | No | `*` | Quality-checked daily rainfall history from the same gauges | ✅ (station listing only) |
| NASA POWER | No | `*` | Fallback daily history from 1981 (coarse ~50 km grid) | ✅ |
| RainViewer | No | `*` | Radar map tiles (visual only, not mm totals) | ✅ |
| Met Office Weather DataHub | **Yes** | Not confirmed | Official site-specific forecast; free plan 360 calls/day | 📄 pricing page only |
| Met Office WOW | — | — | Citizen weather stations | ⚠️ no public browser API confirmed |
| Netatmo | OAuth | — | The user's own or neighbours' stations | ⚠️ needs a backend for the token exchange |

### 1.2 Open-Meteo terms

- **Free tier limits** (terms page ✅): fewer than **10,000 calls/day, 5,000/hour, 600/minute**; the pricing table also shows 300,000/month. I observed the header `X-RateLimit-Limit: 10000`, `X-RateLimit-Window: 86400` ✅. Limits are per client IP, so each phone has its own allowance. A personal app with no ads or subscription counts as non-commercial.
- **Licence**: CC BY 4.0. A link must appear next to wherever the data is displayed. Suggested markup: `<a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>`. UK Met Office model data is CC BY-SA 4.0.
- **CORS** ✅: `access-control-allow-origin: *`, methods `GET, POST, OPTIONS`, and the rate-limit headers are exposed to JavaScript (`access-control-expose-headers: x-ratelimit-remaining, retry-after, …`), so the app can read them.
- **Errors**: JSON `{"error": true, "reason": "…"}` with HTTP 400 for bad parameters, 429 for quota.

### 1.3 Forecast API (📄 — build this URL, test on first run)

```
https://api.open-meteo.com/v1/forecast?latitude=52.48&longitude=-1.89
  &daily=temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,
         et0_fao_evapotranspiration,precipitation_probability_max,
         wind_gusts_10m_max,sunshine_duration
  &hourly=temperature_2m,relative_humidity_2m,dew_point_2m,cloud_cover,
          wind_speed_10m,soil_temperature_6cm,soil_moisture_3_to_9cm
  &past_days=14&forecast_days=10&timezone=Europe%2FLondon
```

Documented facts:

- `past_days` 0–92, `forecast_days` 0–16 (default 7). One call therefore covers three months of water-balance catch-up plus the forecast.
- Soil temperature at `0cm, 6cm, 18cm, 54cm`; soil moisture (m³/m³) at `0_to_1cm, 1_to_3cm, 3_to_9cm, 9_to_27cm, 27_to_81cm`.
- `et0_fao_evapotranspiration` is FAO-56 Penman-Monteith reference ET in mm, hourly or as a daily sum.
- `sunshine_duration` is in seconds.
- `models=` selects a model; default is "best match". `elevation=` overrides the 90 m terrain model used for temperature downscaling — useful for a plot in a valley.
- `timezone` is required when requesting `daily`.

**UK Met Office models** (docs page ✅): `models=ukmo_seamless` blends UKV 2 km (UK and Ireland, hourly, **2-day horizon**, hourly updates) with the Global 10 km (7 days). Open data arrives with an extra ~4-hour delay. The docs page does not list soil variables for UKMO, and my ensemble call confirmed soil temperature and moisture come back `null` for the UK 2 km ensemble ✅. **So take soil temperature from the default best-match model, not from UKMO.**

### 1.4 Ensemble API (✅ verified)

```
https://ensemble-api.open-meteo.com/v1/ensemble?latitude=52.48&longitude=-1.89
  &daily=temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration
  &models=ecmwf_ifs025&forecast_days=5&past_days=2&timezone=Europe%2FLondon
```

Trimmed response:

```json
{"latitude":52.5,"longitude":-2.0,"elevation":118.0,"timezone":"Europe/London",
 "daily":{"time":["2026-12-21","2026-12-22","2026-12-23","2026-12-24","2026-12-25","2026-12-26","2026-12-27"],
  "temperature_2m_min":[2.7,3.2,5.4,7.8,11.3,4.6,5.1],
  "precipitation_sum":[4.5,0.0,0.2,0.3,0.2,8.0,0.5],
  "et0_fao_evapotranspiration":[0.18,0.39,0.65,0.55,0.53,0.37,0.82],
  "temperature_2m_min_member01":[…], … "temperature_2m_min_member50":[…]}}
```

There are 50 members plus a control. From them I computed, for 26 Dec: median rain 7.1 mm, **P(≥5 mm) = 78%**, tmin range 2.7–6.0 °C. That is exactly the shape needed for "hold off watering" and "frost risk" messages.

Also verified: `models=ukmo_uk_ensemble_2km` (hourly, 3 members visible at this point, temperature/precipitation/ET0/humidity/gusts/cloud populated, soil variables null) and `models=ukmo_global_ensemble_20km`. Connections to this host were occasionally reset; build in a retry.

### 1.5 Archive API (📄)

```
https://archive-api.open-meteo.com/v1/archive?latitude=52.48&longitude=-1.89
  &start_date=1996-01-01&end_date=2025-12-31
  &daily=temperature_2m_min,temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration
  &timezone=Europe%2FLondon
```

Sources per the docs: ERA5 (25 km, 1940→, 5-day delay), ERA5-Land (11 km, 1950→), ECMWF IFS (9 km, 2017→), CERRA (5 km Europe, 1985–Jun 2021). The docs advise using only ERA5 or ERA5-Land for multi-decade studies, because the default blend changes over time. The docs page did not show the `models` parameter in its table; the UI offers `era5_seamless` — ⚠️ confirm the exact parameter value. Daily soil moisture/temperature are offered at 0–7, 7–28, 28–100 cm.

Thirty years of four daily variables is one request (weighted as several calls against the quota). Fetch once, cache the *derived statistics* in local storage, refresh yearly.

### 1.6 Geocoding (✅)

```
https://geocoding-api.open-meteo.com/v1/search?name=Birmingham&count=2&language=en&format=json&countryCode=GB
```
```json
{"results":[{"id":2655603,"name":"Birmingham","latitude":52.48142,"longitude":-1.89983,
  "elevation":149.0,"country_code":"GB","timezone":"Europe/London","admin1":"England"}, …]}
```

It searches place names, not full postcodes (⚠️ postcode behaviour untested). Better UX: the browser's geolocation, or dropping a pin on the map.

### 1.7 Environment Agency rain gauges (✅)

Stations near a point:
```
https://environment.data.gov.uk/flood-monitoring/id/stations?parameter=rainfall&lat=52.48&long=-1.89&dist=8
```
Returned several gauges, including station `3781` at 52.490, -1.867 (about 2 km from the test point).

Readings:
```
https://environment.data.gov.uk/flood-monitoring/id/measures/3781-rainfall-tipping_bucket_raingauge-t-15_min-mm/readings?since=2026-12-21T00:00:00Z&_limit=500
```
```json
{"items":[{"dateTime":"2026-12-21T00:15:00Z","value":0.0,
  "measure":"http://environment.data.gov.uk/flood-monitoring/id/measures/3781-rainfall-tipping_bucket_raingauge-t-15_min-mm"}, …]}
```

I summed the 15-minute values to daily totals: **21 Dec 5.2 mm, 22 Dec 0.0 mm, 23 Dec (part) 0.2 mm**. The ECMWF model figure for 21 Dec was 4.5 mm — a reassuring match on a frontal-rain day.

Notes from the docs: about 1,000 gauges; locations rounded to 100 m; readings kept roughly four weeks; values can be `NaN`; beta service; Open Government Licence v3. Suggested attribution: "this uses Environment Agency rainfall data from the real-time data API (Beta)". The gauges are the Environment Agency's, so expect England only (⚠️ not stated on the page; Scotland, Wales and Northern Ireland have separate agencies). The sister API `https://environment.data.gov.uk/hydrology/id/stations?observedProperty=rainfall&lat=…&long=…&dist=…` lists the same gauge ("Saltley") with quality-checked 15-minute and daily measures and also allows CORS ✅ (I listed stations; I did not fetch readings).

### 1.8 Rainfall accuracy and user correction

Model rainfall is a grid-cell average (2–25 km). Frontal winter rain is usually close. Summer showers are not: one plot can get 15 mm while another a mile away gets none, and summer is when the water balance matters. Design for this rather than pretending otherwise:

1. **Source priority per day**: user's rain-gauge reading > nearest EA gauge (if within ~5 km, with distance shown) > Open-Meteo.
2. **One-tap correction**: "Rain since last visit: model says 12 mm. Your gauge? [ ]". Spread the user's total across the days in proportion to the model's daily pattern.
3. **Soil check override**: "Poked a finger in — soil is [wet / moist / dry]" sets depletion to 0%, 30% or 70% of available water. This resets accumulated error from any cause and is the most valuable control in the whole feature.
4. Show honest wording: "about 6 mm (estimate)".
5. A £5 rain gauge on the plot is worth recommending in onboarding.

---

## 2. Soil water balance

### 2.1 FAO-56 in brief

Source: FAO Irrigation and Drainage Paper 56, chapters 6–8 and 11 (✅ fetched; URLs at the end).

- **Reference ET (ET0)**: water use of a well-watered grass surface, mm/day. Open-Meteo supplies it. UK summer days are typically 3–5 mm; winter 0.2–0.8 mm (the verified December values above are 0.2–0.8).
- **Crop ET**: `ETc = Kc × ET0`. Kc moves through stages: `Kc_ini` (seedlings, mostly soil evaporation) → linear rise → `Kc_mid` (full canopy) → `Kc_end`.
- **Total available water**: `TAW = 1000 × (θFC − θWP) × Zr` in mm, where Zr is root depth in metres.
- **Readily available water**: `RAW = p × TAW`. Below this the plant is stressed. `p` can be adjusted: `p = p_table + 0.04 × (5 − ETc)`, limited to 0.1–0.8.
- **Stress factor**: `Ks = 1` while depletion `Dr ≤ RAW`; beyond that `Ks = (TAW − Dr) / (TAW − RAW)` (standard FAO-56 Eq. 84; the equation is an image on the FAO page, so ⚠️ transcribed from memory).
- **Daily balance** (Eq. 85): `Dr,i = Dr,i−1 − (P − RO) − I − CR + ETc + DP`, kept within 0…TAW. Any surplus above field capacity (Dr < 0) is deep percolation and is lost.

### 2.2 Per-bed daily bucket algorithm

```text
for each bed, for each day d from lastComputed+1 to today (+ forecast days for projection):

  # --- inputs
  ET0   = weather.et0[d]                       # mm
  rain  = userRain[d] ?? gaugeRain[d] ?? weather.precip[d]

  # --- what the bed is like today
  crop  = dominant crop in bed (largest area share; or area-weighted Kc)
  Kc    = stageKc(crop, daysSincePlanting)     # bare soil: 0.35 if wet in last 3 days else 0.15
  Zr    = rootDepth(crop, daysSincePlanting)   # grows linearly 0.10 m -> Zr_max by mid stage
  Zr    = min(Zr, bed.soilDepth)               # shallow raised beds and containers
  TAW   = soil.awc_mm_per_m * Zr
  RAW   = crop.p * TAW

  # --- water in
  if bed.cover in (polytunnel, greenhouse, cloche, cold frame): rainIn = 0
  else:
      rainIn = rain * (1 - bed.interception)   # tree canopy / wall rain shadow, §3
      if rainIn < 2: rainIn = 0                # light showers wet leaves and mulch, not roots
      if rainIn > 25 and soil is clay or bed slopes: rainIn = 25 + 0.5*(rainIn - 25)   # crude runoff
  irrig = sum(wateringEvents[d].litres) / bed.area_m2 * efficiency   # 1 L on 1 m2 = 1 mm

  # --- water out
  Ks    = 1 if D <= RAW else max(0, (TAW - D) / (TAW - RAW))
  mulch = 1 - 0.25*bed.mulchCover*(1 - canopyCover)    # mulch only saves soil evaporation
  env   = 0.7 if polytunnel/greenhouse (use outdoor ET0 x 0.7) else 1.0 ; x1.1 if very exposed
  ETc   = ET0 * Kc * Ks * mulch * env
  extra = treeUptake(bed, d)                   # mm/day, §3

  # --- update
  D = D + ETc + extra - rainIn - irrig
  D = clamp(D, 0, TAW)                         # below 0 = drained away; cap at TAW
  bed.depletionPct = D / TAW
```

When the crop or root depth changes, TAW changes; keep the *fraction* `D/TAW` constant across the change so the state does not jump.

### 2.3 Manual watering

- **1 litre on 1 m² = 1 mm.** `mm = litres / bed area`.
- Watering can: 10 L (let the user set 5–12 L). Two cans on a 1.2 × 3 m bed = 20 / 3.6 = 5.6 mm — a useful thing to show users, because it is much less than most people assume. A proper soak is 15–25 mm.
- Hose: default 12 L/min (⚠️ varies 8–20; offer "time a 10 L bucket" calibration). Allotment troughs and dip tanks imply cans, so cans are the default unit.
- Efficiency: can at the base 0.9, hose/rose 0.8, sprinkler 0.7, drip/soaker 0.95 (⚠️ conventional irrigation-efficiency values).
- Quick buttons: "Light (5 mm)", "Good soak (to full)", "N cans". "Good soak" sets D = 0 and records the implied litres.

### 2.4 Presenting state

Express depletion relative to RAW (the stress point), not TAW:

| `D / RAW` | Label | Colour | Meaning |
|---|---|---|---|
| < 0.25 | Wet | deep blue | At or near field capacity; do not water |
| 0.25–0.7 | Fine | green | Nothing to do |
| 0.7–1.0 | Water soon | amber | Will reach stress point in a day or two |
| ≥ 1.0 | Water today | red | Crop is drawing on hard-to-get water |

Seedbeds and transplants in their first 14 days use a 5 cm "surface bucket" (TEW-style, roughly 10–25 mm of water from FAO Table 19) so that a newly sown carrot row shows "keep moist" even when the deep bucket is full.

**Forecast-aware advice.** Run the same loop forward over the forecast using ensemble-median rain, then:

```text
if state is "Water soon" or "Water today":
    need = D - 0.25*RAW                           # mm to get back to comfortable
    r48  = effective forecast rain in next 48 h (median)
    p    = share of ensemble members with r48 >= 0.6*need
    if p >= 0.7 and D < 1.3*RAW:  "Hold off — about {r48} mm expected {day} ({p}% likely)"
    elif p >= 0.4:                "Rain possible {day}; water only seedlings and pots"
    else:                         "Water today: about {need*area} L ({cans} cans)"
always: seedlings, new transplants, containers and covered beds ignore the hold-off rule.
```

Also show "days until water needed" from the forward projection — it is the best single number for someone who visits twice a week.

### 2.5 Default tables

**Soil** — available water capacity (AWC), mid-range of FAO-56 Table 19 (✅) except the last two rows:

| Soil | θFC | θWP | AWC mm per m | Notes |
|---|---|---|---|---|
| Sand / loamy sand | 0.12–0.15 | 0.05–0.06 | 80 | Drains fast; little and often |
| Sandy loam | 0.23 | 0.10 | 130 | |
| Loam | 0.25 | 0.12 | 155 | Sensible default |
| Silt / silt loam | 0.30–0.32 | 0.15–0.17 | 170 | Caps and crusts |
| Clay | 0.36 | 0.22 | 160 | High total, slow intake; apply runoff rule |
| Raised-bed compost mix | — | — | 200 ⚠️ | Estimate; high organic matter, but depth-limited |
| Container compost | — | — | 250 ⚠️ | Estimate; tiny volume, so TAW is small |

Each +1% organic matter adds very roughly 10–15 mm/m ⚠️ — a "well manured / no-dig" toggle could add 10% to AWC.

**Crops** — Kc_mid, Kc_end, max root depth and p from FAO-56 Tables 12 and 22 (✅). Kc_ini is an image on the FAO page; the values shown are the standard group values (⚠️ from memory except where the page gave them: cucumber 0.6, parsnip 0.5, beans/peas 0.5, strawberry 0.4). Root depths are the low end of FAO's range, which suits hand-dug allotment soil. Stage lengths are my UK-oriented estimates ⚠️.

| Crop | Kc ini | Kc mid | Kc end | Root depth m | p | Stages ini/dev/mid/late (days) |
|---|---|---|---|---|---|---|
| Lettuce | 0.7 | 1.00 | 0.95 | 0.3 | 0.30 | 20/25/20/5 |
| Spinach / chard | 0.7 | 1.00 | 0.95 | 0.3 | 0.20 | 20/20/25/5 |
| Radish | 0.7 | 0.90 | 0.85 | 0.3 | 0.30 | 7/10/10/3 |
| Onion (bulb) | 0.7 | 1.05 | 0.75 | 0.3 | 0.30 | 20/35/70/30 |
| Garlic | 0.7 | 1.00 | 0.70 | 0.3 | 0.30 | 60/60/60/30 |
| Leek (as green onion) | 0.7 | 1.00 | 1.00 | 0.3 | 0.30 | 30/45/90/30 |
| Carrot | 0.7 | 1.05 | 0.95 | 0.5 | 0.35 | 25/35/40/20 |
| Beetroot | 0.5 | 1.05 | 0.95 | 0.6 | 0.50 | 20/30/30/10 |
| Parsnip | 0.5 | 1.05 | 0.95 | 0.5 | 0.40 | 30/40/70/30 |
| Potato | 0.5 | 1.15 | 0.75 | 0.4 | 0.35 | 25/30/40/25 |
| Turnip / swede | 0.5 | 1.10 | 0.95 | 0.5 | 0.50 | 20/30/40/20 |
| Cabbage / kale | 0.7 | 1.05 | 0.95 | 0.5 | 0.45 | 30/40/50/20 |
| Broccoli / cauliflower | 0.7 | 1.05 | 0.95 | 0.4 | 0.45 | 30/35/35/10 |
| Brussels sprouts | 0.7 | 1.05 | 0.95 | 0.4 | 0.45 | 30/45/90/30 |
| Celery / celeriac | 0.7 | 1.05 | 1.00 | 0.3 | 0.20 | 25/40/60/20 |
| Tomato | 0.6 | 1.15 | 0.80 | 0.7 | 0.40 | 30/40/45/30 |
| Sweet pepper | 0.6 | 1.05 | 0.90 | 0.5 | 0.30 | 30/35/40/20 |
| Cucumber | 0.6 | 1.00 | 0.75 | 0.7 | 0.50 | 20/30/40/15 |
| Courgette | 0.5 | 0.95 | 0.75 | 0.6 | 0.50 | 20/30/40/15 |
| Pumpkin / winter squash | 0.5 | 1.00 | 0.80 | 1.0 | 0.35 | 25/35/35/25 |
| French / runner beans | 0.5 | 1.05 (1.15 on canes) | 0.90 | 0.5 | 0.45 | 20/30/40/10 |
| Broad beans | 0.5 | 1.15 | 1.10 | 0.5 | 0.45 | 30/40/40/15 |
| Peas | 0.5 | 1.15 | 1.10 | 0.6 | 0.35 | 20/30/35/15 |
| Sweetcorn | 0.3 | 1.15 | 1.05 | 0.8 | 0.50 | 20/30/40/15 |
| Strawberries | 0.4 | 0.85 | 0.75 | 0.2 | 0.20 | perennial |
| Bare soil | 0.15 dry / 0.35 recently wet ⚠️ | | | 0.15 | — | |

**Modifiers**

| Factor | Default | Source |
|---|---|---|
| Organic mulch | −5% of Kc_ini per 10% of surface covered (so up to −50% early; I cap the overall effect at −25% and fade it as the canopy closes) | FAO-56 ch. 11 ✅ |
| Plastic mulch / membrane | −10% to −30% of Kc ⚠️ | FAO-56 ch. 10, from memory |
| Polytunnel / greenhouse | rain = 0; ET0 × 0.7 ⚠️ | common rule of thumb; no source fetched |
| Cloche / fleece / cold frame | rain = 0 (fleece and mesh: rain × 0.8 ⚠️); ET0 × 0.85 ⚠️ | estimate |
| Containers | Zr = pot depth; TAW from pot volume; Kc × 1.2 ⚠️ (exposed sides) — expect daily watering in summer | estimate |
| Light-rain cut-off | under 2 mm/day counts as zero | simplification of effective rainfall |

---

## 3. Tree and hedge competition

### 3.1 Evidence

The studies linked here were read on 24 December 2026, most of them as abstracts. ⚠️ marks what no source gives.

**How far roots go**

- **Against the crown.** One study dug out young nursery trees. Their roots reached 2.9 times as far as the crown on average, from 1.7 times in green ash to 3.8 times in southern magnolia (Gilman 1988, in the review by [Day and others 2010](https://auf.isa-arbor.com/content/36/4/149)). The [Forestry Commission's Information Note 78](https://cdn.forestresearch.gov.uk/2005/11/fcin078.pdf) quotes the same trees. Pears and apples in orchards reached 2 to 3 times as far as the crown, says [the study itself](https://auf.isa-arbor.com/content/14/4/85), after work from 1933. The review warns that the crown is a poor guide unless it has been worked out for the species. Trunk diameter is the best one: about 38 cm of root for each centimetre, levelling off at 25 to 30 cm.
- **Dwarf apples stay closer.** On M9, 80% of the roots were in the top 70 cm and within a width of 1.2 m ([Acta Horticulturae 1261](https://doi.org/10.17660/ActaHortic.2019.1261.16), abstract).

**How deep they are**

- 80 to 90% of a tree's roots are in the top 60 cm, and 90 to 99% in the top metre (Information Note 78). That is where vegetables root too.
- [Jackson and others 1996](https://jacksonlab.stanford.edu/sites/g/files/sbiybj20871/files/media/file/oecol96c.pdf), table 1, fits one curve to the roots of temperate broadleaved woods: the share above a depth of `d` cm is `1 − 0.966^d`. That gives 65% above 30 cm, 75% above 40 cm, 82% above 50 cm, 87% above 60 cm and 97% above a metre, which agrees with the Forestry Commission's ranges.
- Water comes from where the roots are. In wet ground a grown apple tree took 70% of its water from the top 40 cm, which held about 70% of its fine roots ([Green and Clothier 1999](https://doi.org/10.1023/A:1004368906698), abstract).
- On a farm near Exeter, soil 2 m from apple trees on MM111 and MM106 held 18.6% water in May, against 20.5% in the middle of the alley. Most of the difference was at 20 to 50 cm and little in the top 20 ([Judson and others 2025](https://doi.org/10.1016/j.catena.2025.109439)). So a deep-rooted crop loses more to a tree than a lettuce does.

**How much they drink**

- **FAO-56 Kc** for apples (✅ Table 12): 0.95 mid-season with bare ground, 1.20 with grass underneath; 0.45–0.50 at leaf-out; root depth 1–2 m, p = 0.5.
- Grown 'Splendour' apple trees used about **70 L/day in midsummer** and about 20 L/day in early autumn, measured by sap flow and soil moisture ([Green and others 2003](https://doi.org/10.1071/SR02129), abstract). Eight 4-year-old 'Braeburn' trees near Bonn used 1.8 to 5 L/day ([Acta Horticulturae 732](https://doi.org/10.17660/ActaHortic.2007.732.85), abstract). In South Africa, mature orchards used 600 to 800 mm in a season and those under three years old 200 to 300 mm ([Ntshidi and others 2018](https://uwcscholar.uwc.ac.za/handle/10566/3760), abstract).
- **Cross-check.** A tree with a 4 m canopy (12.6 m²) on a 4 mm ET0 day at Kc 1.0 uses about 50 L; a 6 m canopy about 113 L. That is consistent with the measured 70 L/day.
- **Hedges.** A hawthorn hedge in southern England used about 3.5 mm a day over its canopy, and 8 mm at most. That was equal to potential evaporation in the hot summer of 2003 and above it in 2004, because a narrow hedge also takes energy from the wind ([Herbst and others 2007](https://nora.nerc.ac.uk/id/eprint/1961), abstract). So Kc 1.0 is no overestimate. A thin hedge has more leaf for each square metre that it covers, and probably uses more than the model gives it: [FAO-56 chapter 10](https://www.fao.org/4/x0490e/x0490e0g.htm), equation 105, allows a single row of trees up to 2.5, and calls that very uncertain.

**What grows beside a hedge**

- A review of 60 studies of hedges and grass strips beside fields in north-west Europe found that crops yielded 29% less from the hedge out to twice its height, and 6% more from there to 20 heights ([Van Vooren and others 2017](https://biblio.ugent.be/publication/8530704), abstract). In Germany, wheat within 1 to 3 m of a hedge yielded 38% less ([Raatz and others 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6635954/)). Shade and roots both have a part in that, and nobody has told them apart.

**Rain that never arrives**

- **Trees.** In the rows of an apple orchard about **15% of the rain** over three months never reached the ground ([de Miranda and Butler 1986](https://doi.org/10.1016/0022-1694(86)90017-X), abstract). On the Loess Plateau a mature orchard kept off 27 to 40 mm from May to September and a young one 22 to 29 mm ([Wang and others 2022](https://ideas.repec.org/a/eee/agiwat/v269y2022ics0378377422002141.html), abstract). So small trees keep off somewhat less.
- **Hedges.** Two hedges in southern England kept off rain over a strip about two hedge heights wide in all. What was lost came to 57% of the rain on the ground under the canopy, **or** 24% of the rain on that whole strip. Without leaves it was 49% and 19% ([Herbst and others 2006](https://nora.nerc.ac.uk/id/eprint/2866), abstract). These are one amount of water, given over two areas, and not two losses in two places. It follows that the canopies were about 0.84 of a height wide.
- **Walls and fences.** The [RHS](https://www.rhs.org.uk/plants/for-places/wall-side) says that borders beside them may be drier because they cast a "rain shadow". It gives no width.

### 3.2 Proposed model

Each tree or hedge is an object with canopy radius `Rc`, a leaf-season calendar, and a derived root-influence radius `Rr = k × Rc`.

```text
treeDemand_L(d)  = Kc_tree(d) * ET0[d] * pi * Rc^2          # litres/day (mm x m2)
weight(r)        = 1                      if r <= Rc
                 = (Rr - r) / (Rr - Rc)   if Rc < r < Rr    # linear decay
                 = 0                      if r >= Rr
# normalise so all of the tree's demand is drawn from the root disc:
uptake_mm(r, d)  = treeDemand_L(d) * weight(r) / integral_of_weight_over_disc
# for linear decay: integral = pi * (Rc^2 + Rc*Rr + Rr^2) / 3
bed.extra(d)     = mean of uptake_mm over the bed's area (sample a grid of points)
                   * (1 - 0.966 ^ rootDepth_cm)     # what comes from within reach of the crop
bed.interception = 0.15 * (fraction of bed under canopy), in leaf only
```

Worked example: Rc = 2 m, Rr = 5 m, ET0 = 4 mm, Kc = 1.0. Demand ≈ 50 L/day. Integral = π × (4 + 10 + 25)/3 = 40.8 m², so uptake under the canopy ≈ 1.2 mm/day from every depth. A crop that roots to 50 cm loses 82% of that, **1.0 mm/day**, and a lettuce that roots to 30 cm 65%, 0.8 mm/day. That is about a quarter on top of a vegetable bed's own use, tapering to nothing at 5 m. This matches the practical experience that beds beside a tree dry noticeably faster without being impossible.

**Defaults**

| Object | Canopy radius Rc | Root factor k | Kc (in leaf) | Leaf season | Interception |
|---|---|---|---|---|---|
| Apple and other trees | by rootstock, below | 2.0 on M27 and M9, else 2.5 ⚠️ | 0.95 under 2 m, else 1.0 ⚠️ | mid-Apr → early Nov | 15%, or 12% under 2 m and 10% under 1.5 m ⚠️ |
| Soft fruit bush ⚠️ | 0.6 m | 1.5 | 0.9 | Apr → Oct | 5% |
| Hedge | half its width | root strip = 2 × height each side ⚠️ | 1.0 | Apr → Nov, or all year when evergreen | below |
| Fence / shed wall | — | — | — | — | rain × 0.5 within 0.3–0.5 m on the lee (default NE) side ⚠️ |

The root factors are a choice within the 2 to 3 of orchard trees in §3.1, at the low end for the two smallest rootstocks because M9 keeps its roots close. That a hedge's roots reach as far as it lowers yields is an inference too.

**Sizes by rootstock**, for a tree that is grown and stands free. The [RHS](https://www.rhs.org.uk/fruit/fruit-trees/rootstocks) gives a width for apples, and half of that is the radius. For M116, which it does not list, [Frank P Matthews](https://www.frankpmatthews.com/advice/fruit_rootstocks/) says that it is 10% less vigorous than MM106, and for Wavit that it is about 10% less vigorous than St Julien A. No source gives a width for the other fruits, so theirs is half the usual distance between trees, which is the middle of what the RHS and [Orange Pippin Trees](https://www.orangepippintrees.co.uk/articles/how-to-choose-fruit-trees/fruit-tree-rootstock-tree-sizes) say. For apples that comes to about the same as the width.

| Crop | Rootstock | RHS width, or distance | Orange Pippin distance | Canopy radius Rc |
|---|---|---|---|---|
| Apple | M27 | 1.5 m wide | 1.2 m | 0.75 m |
| | M9 | 2.7 m wide | 2.5 m | 1.35 m |
| | M26 | 3.6 m wide | 3 m | 1.8 m |
| | M116 | | 3.5 m | 1.8 m |
| | MM106 | 4 m wide | 3.5 to 4 m | 2.0 m |
| | MM111 | 4.5 m wide | 4 to 5 m | 2.25 m |
| | M25 | 6 m wide | 6 to 7 m | 3.0 m |
| Pear | Quince C | 3 m apart | 2.5 m | 1.4 m |
| | Quince A | 3 to 4.5 m apart | 3.5 m | 1.8 m |
| Plum, gage, damson | Pixy | 4 m apart | 3 m | 1.75 m |
| | VVA-1 (Krymsk 1), as big as Pixy | | 3 m | 1.75 m |
| | Wavit | | 3.5 m | 2.0 m |
| | St Julien A, the usual one in the UK | 5 m apart | 3.5 to 4 m | 2.2 m |
| | Brompton | | 7 m | 3.5 m |
| Cherry | Gisela 5 | 2.7 m apart | 3 m | 1.45 m |
| | Colt | 6 m apart | 4 to 5 m | 2.6 m |

A tree with no rootstock given counts as MM106: 2 m, and roots to 5 m. Let the user drag the canopy circle on the map to match reality; the rootstock only sets the starting size and the expected mature size.

For hedges use a linear strip rather than a disc: demand per metre = `Kc × ET0 × width`, spread over the root strip with the same linear decay. With a strip of twice the height on each side, three quarters of the water comes from within one height, which fits the yields above.

**Rain beside a hedge** falls short by 34% at its foot in leaf and 29% without, fading in a straight line to nothing at one hedge height from the middle. On a hedge of the measured shape that adds up to 24% over the strip in leaf, as measured, and 21% without, against 19%. How the loss is spread over the strip is our own inference, because the abstract does not say. Evergreen hedges have no measurement of their own and keep the figure for leaves all year.

**Shade** shares the same geometry: a bed's sun-hours can be estimated from tree height and bearing (a separate topic), and shaded beds should get an ET0 reduction of 20–40% ⚠️. Under a canopy the two effects partly cancel — less evaporation, but less rain and root competition — which the model reproduces.

---

## 4. Frost

### 4.1 Method

1. Fetch 30 years of daily `temperature_2m_min` (Open-Meteo archive; one call).
2. For each year, **last spring frost** = last day between 1 Jan and 31 Jul with tmin ≤ threshold; **first autumn frost** = first day from 1 Aug with tmin ≤ threshold.
3. Use thresholds of **0 °C** (air frost) and **2 °C** (a proxy for ground/grass frost: grass-level minimum is typically 2–5 °C below the 2 m air minimum on clear calm nights).
4. Report the median ("average last frost") and the 80th/90th percentile ("safe in 4 years out of 5 / 9 out of 10"). For autumn use the 10th/20th percentile.
5. Offer a "recent 10 years" weighting toggle, since the climate is warming.

### 4.2 Verified calculation

Open-Meteo's archive was unavailable (429), so I ran the method on **NASA POWER** daily `T2M_MIN` for 1996–2025 (✅ real data, script `/tmp/wx/frost.py`):

```
https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MIN,T2M_MAX,PRECTOTCORR&community=AG&longitude=-1.89&latitude=52.48&start=19960101&end=20251231&format=JSON
```

Results for Birmingham (52.48, -1.89), 30 years:

| Threshold | Earliest | 10th pct | Median | 80th pct | 90th pct | Latest |
|---|---|---|---|---|---|---|
| Last spring tmin ≤ 0 °C | 21 Mar | 30 Mar | **17 Apr** | 29 Apr | **5 May** | 17 May |
| Last spring tmin ≤ 1 °C | 22 Mar | 10 Apr | 28 Apr | 6 May | 13 May | 17 May |
| Last spring tmin ≤ 2 °C | 10 Apr | 19 Apr | **5 May** | 15 May | **19 May** | 30 May |

| Threshold | Earliest | 10th pct | 20th pct | Median | 90th pct |
|---|---|---|---|---|---|
| First autumn tmin ≤ 0 °C | 25 Oct | 29 Oct | 4 Nov | **16 Nov** | 7 Dec |
| First autumn tmin ≤ 2 °C | 5 Oct | 11 Oct | 15 Oct | **2 Nov** | 13 Nov |

Median frost-free season (0 °C): about 210 days. The most recent 10 years gave a *later* median last frost (26 Apr) than the first 10 (16 Apr) — small samples are noisy, which is an argument for the full 30 years.

Reading the table: tender plants (courgettes, beans, tomatoes) go out after the **2 °C / 90th percentile date — about 19 May** — which lines up well with the traditional Midlands "after mid-May" advice. That agreement is the main evidence the method is sound.

**Checked against Open-Meteo later the same day.** The app's own archive request (`models=era5_seamless`, 1996 to 2025, same place) answered in 1.6 s with 10,958 days and no gaps. Counting in a 365-day year:

| Threshold | Earliest | 10th pct | Median | 80th pct | 90th pct | Latest |
|---|---|---|---|---|---|---|
| Last spring tmin ≤ 0 °C | 19 Mar | 24 Mar | **16 Apr** | 28 Apr | **6 May** | 13 May |
| Last spring tmin ≤ 2 °C | 28 Mar | 16 Apr | **2 May** | 13 May | **16 May** | 30 May |
| First autumn tmin ≤ 0 °C | 19 Oct | 25 Oct | **16 Nov** | | 27 Nov | |

The two sources agree to within three days on every date the app uses. Median annual rain is similar too (763 mm in NASA POWER, a mean of 733 mm here).

Caveats: NASA POWER is a ~50 km reanalysis grid (MERRA-2). Open-Meteo's ERA5-Land is finer (11 km, elevation-adjusted), but any gridded product smooths out frost pockets and urban warmth.

The same run gave growing-degree-day normals for April–September: **base 5 °C ≈ 1,550** (range 1,370–1,760), **base 10 °C ≈ 700** (range 540–880), and median annual rain 763 mm.

### 4.3 Microclimate adjustment

Offer one plain-language setting that shifts both the dates and the alert thresholds:

| Site | Tmin offset | Date shift (spring later / autumn earlier) ⚠️ |
|---|---|---|
| Frost pocket: valley bottom, hollow, below a hedge or wall that dams cold air | −2 °C | 10–14 days |
| Open, rural, exposed | −1 °C | 5–7 days |
| Typical suburban plot | 0 | 0 |
| Urban, sheltered, south-facing slope, near large water | +1 °C | 5–7 days earlier/later in the user's favour |

Rule of thumb for converting: in a UK spring, mean minimum temperature rises about 1 °C per week ⚠️, so 1 °C ≈ 5–7 days. Better still, compute the shift directly: re-run the percentile calculation with the offset applied to tmin. Let the user log "frost seen on plot" to calibrate over time.

### 4.4 Short-range frost alerts

From the hourly forecast for tonight and the next 3 nights, after applying the site offset:

| Condition | Alert |
|---|---|
| tmin ≤ 0 °C | **Air frost** — protect or bring in tender plants |
| tmin ≤ 2 °C | **Ground frost likely** — fleece potatoes, early sowings, blossom |
| tmin ≤ 4 °C **and** night cloud cover < 30% **and** wind < 8 km/h | **Ground frost possible** (radiative night) |
| tmin > 4 °C or cloudy and breezy | No alert |

**How far ahead a low can be relied on.** The Met Office checks its forecasts at about 120 UK sites and counts a temperature as right when it is within 2 °C. For night minimums that was [83% a day ahead and 58% five days ahead in winter 2025/26](https://www.metoffice.gov.uk/blog/2026/how-accurate-was-the-met-office-during-winters-weather), and [86% and 59% in spring 2026](https://www.metoffice.gov.uk/blog/2026/how-accurate-was-the-met-office-forecast-during-a-record-laden-spring-) (both ✅). It gives nothing for the days between or beyond. A straight line puts three days ahead at about 70% ⚠️, and the app calls a frost "possible" from there on. The app's forecast is from Open-Meteo, for which we have no such check.

A dew point below 0 °C in the evening raises confidence in a damaging frost. Use the ensemble for a probability ("40% chance of frost Thursday night"). Only show alerts when something frost-tender is actually planted out, hardening off, or in blossom — otherwise it is noise from October to March.

### 4.5 Soil temperature for sowing

Open-Meteo `soil_temperature_6cm` (hourly; use the mean of the 9 am values over the last 5 days, and require the forecast not to drop back).

Minimum germination temperatures from the Oregon State / UC extension tables (✅ search result; converted from °F), with a practical sowing threshold:

| Crop | Minimum °C | Sow when soil ≥ |
|---|---|---|
| Lettuce, onion, parsnip, spinach | 0–2 | 5 °C |
| Peas, broad beans, radish, brassicas ⚠️ | 4–5 | 7 °C |
| Carrot, beetroot ⚠️ | 4 | 7 °C |
| Potato (planting) ⚠️ | — | 7–8 °C |
| Sweetcorn | 10 | 12 °C |
| French and runner beans | 16 | 12–15 °C (UK practice sows slightly cooler ⚠️) |
| Courgette, squash, cucumber ⚠️ | 16 | 15 °C |

### 4.6 Growing degree days

`GDD = max(0, (min(Tmax, 30) + Tmin) / 2 − Tbase)`, summed from sowing or planting. Use Tbase 10 °C for warm crops (sweetcorn, tomato, beans, squash) and 4–5 °C for cool crops (peas, brassicas, lettuce) ⚠️. Seed-packet "days to maturity" can be converted: `GDD_needed = days × typical GDD/day` for the packet's assumed season, then predicted harvest is the date accumulated GDD (actual to date + 30-year daily normals beyond the forecast) reaches it. This fixes the classic problem that a March sowing and a June sowing with the same "70 days" mature at very different speeds. Per-crop GDD requirements were not researched here.

---

## 5. Water butts

- **Yield**: `litres = roof plan area (m²) × rain (mm) × runoff coefficient × filter efficiency`. Coefficients found: pitched roof 0.85–0.9, flat/gravel 0.55–0.8; filter/diverter efficiency 0.8–0.9. UK rule of thumb: deduct 20% overall. **Default 0.8 combined.** Add a first-flush loss of 0.5 mm per rain day ⚠️ (wetting the roof).
- Example: a 1.8 × 2.4 m shed (4.3 m²) in 763 mm/year gives about 2,600 L/year — but only ~35 L from a 10 mm summer storm. A 6 × 8 ft greenhouse (4.5 m²) is similar. One 200 L butt per small roof is enough to catch most events; a second linked butt matters mainly for carrying winter rain into spring.
- **Size**: British Standard 8515 stores the lesser of 5% of a year's yield and 5% of a year's need, about 18 days' worth. For the shed above that is about 120 L, so a 200 L butt. Butts as sold: 100 L is about 32 × 36 cm on the ground, 200 to 210 L 65 to 68 cm across, 300 L 59 to 82 cm, 500 L from 61 cm. A second-hand 1,000 L bulk tank is about 1.2 × 1.0 m ⚠️ (not checked).
- **Level tracking**:
  ```text
  level = clamp(level + roofArea * max(0, rain - 0.5) * 0.8 - litresDrawn, 0, capacity)
  ```
  Watering events are tagged with a source (butt / trough / mains), so cans drawn from a butt reduce its level automatically. Provide a "set level" slider (empty, ¼, ½, ¾, full) to correct drift. Forecast: "Butt will be empty in about 6 days at the current rate; 12 mm due Friday would add 40 L."
- **Placement advice** to surface in the planner:
  - On a downpipe from the shed, greenhouse or polytunnel gutter; the map can snap a butt to a roofed structure and take the roof area from it.
  - Raised 30–50 cm on a stand so a can fits under the tap.
  - Close to the thirstiest beds: each 10 L can is a round trip, so show the walking distance from butt to bed and total "can-metres" for a layout.
  - Shaded side if possible and lidded (algae, mosquitoes, child safety); overflow directed away from paths; link butts in series for capacity.
  - Use butt water on established plants; mains for seedlings (damping-off risk) ⚠️ common RHS-style advice, not fetched.

---

## 6. Other weather-driven prompts

| Prompt | Rule | Data | Confidence |
|---|---|---|---|
| **Potato/tomato blight** | **Hutton Criteria**: two consecutive days each with min temp ≥ 10 °C **and** ≥ 6 hours of RH ≥ 90%. Replaced the Smith Period (11 h) in 2017; caught 69% of historic outbreaks versus 41%. | hourly `temperature_2m`, `relative_humidity_2m`, past and forecast | ✅ definition (AHDB / James Hutton Institute) |
| Slug activity | Mild, wet nights: night temp 5–20 °C ⚠️, rain or wet soil in the last 24–48 h, RH > 85%, low wind. Highest value when seedlings or new transplants exist. | hourly temp, RH, rain; bed states | ⚠️ heuristic |
| Wind | Gusts ≥ 50 km/h: check netting, fleece, cloches, tall beans, sweetcorn, brassica stakes. ≥ 70 km/h: polytunnel doors, greenhouse vents. | `wind_gusts_10m_max` | ⚠️ thresholds are my proposal |
| Heat | Tmax ≥ 27 °C: shade and ventilate greenhouse, water in the evening, lettuce/spinach bolting risk, hold off transplanting. Tmax ≥ 30 °C: tomato/bean flower drop. | `temperature_2m_max` | ⚠️ |
| Sowing window | Soil temp above crop threshold (§4.5) + soil not saturated (bucket not "wet" for 2 days on clay) + no frost in the next 5 days (tender crops) + light rain due. | soil temp, bucket, forecast | derived |
| Planting-out window | Past the 90% safe date or no ensemble member below 2 °C for 7 days; overcast, calm day preferred. | ensemble | derived |
| Hardening off | Start 10–14 days before planting out; flag nights below 5 °C to bring plants in. | forecast | ⚠️ |
| Dry spell / deluge | No effective rain for 10 days; or > 25 mm in 24 h (check for waterlogging, delay digging clay). | rain | derived |
| Good working day | Dry, gusts < 30 km/h, soil not saturated: "good day for digging / hoeing" (hoe on dry sunny days so weeds desiccate). | forecast | derived |
| Spray / feed timing | Dry for 6 h and wind < 15 km/h. | hourly | ⚠️ |

---

## 7. Implications for our design

1. **One weather module, one daily fetch.** A single Open-Meteo forecast call with `past_days=92&forecast_days=16` covers the water balance, frost alerts, blight and soil temperature. Cache it in IndexedDB keyed by date; refetch at most every 3 hours; the app must work offline from cache. Add one ensemble call for probabilities and one archive call per year for climate statistics.
2. **Handle 429 and resets gracefully.** I hit the quota wall on a shared IP and saw connection resets. Read `Retry-After`, back off, show "weather last updated…" and keep the last good data. Keep the provider behind an interface so NASA POWER (history) or Met Office DataHub (via a tiny proxy later) can be swapped in.
3. **Store weather per day, compute state by replay.** Persist daily rain/ET0 and the user's events (watering, gauge readings, soil checks); derive bed state by replaying the bucket. Corrections then propagate automatically and the algorithm can be improved without migrating data.
4. **User truth always wins.** Priority: soil check > rain-gauge reading > EA gauge > model. Make the two correction controls one tap from the bed card.
5. **Every number needs a plain-language face.** Four states (wet / fine / water soon / water today), "days until water needed", and litres or cans — never "depletion 43 mm".
6. **Beds need these attributes** for the model: area, soil type, soil depth, mulch cover, cover type (open / fleece / cloche / polytunnel), organic-matter flag, slope, and current crops with planting dates. Trees, hedges, fences and sheds are map objects with radius/height that project influence zones onto beds; draw those zones faintly on the map so the effect is explainable.
7. **Water butts are map objects tied to a roof.** Roof area comes from the structure's footprint; watering events name their source.
8. **Frost dates are computed, not looked up.** Show median and "safe" dates with the microclimate setting, drive the whole sowing calendar from them (sow indoors = safe date − N weeks), and let the user override the date outright.
9. **Alerts must be relevant.** Gate each alert on what is actually in the ground (no blight alert without potatoes or tomatoes; no frost alert without tender plants out).
10. **Attribution footer**: "Weather data by Open-Meteo.com" (linked, CC BY 4.0), plus the Environment Agency line if gauges are used, plus Met Office (CC BY-SA 4.0) if UKMO models are selected.
11. **Be honest about uncertainty.** The model is an estimate; the UI should say "about" and invite a soil check after long gaps (e.g. more than 3 weeks without any user correction in summer).

### Still to verify

- `ukmo_seamless` in the forecast endpoint. (The default forecast call and the archive call with `models=era5_seamless` are now ✅ verified; see §4.2 and `src/services/weather/open-meteo.ts`. Two things the docs do not say: the last forecast day can come back with every value null, and a reply's hours all use the offset from UTC at the time of asking.)
- Met Office DataHub CORS behaviour; whether WOW has any usable API.
- All rows marked ⚠️ in the tables, especially polytunnel ET factor, container factor, how far the roots of trees and hedges reach, and how much rain small trees keep off.

---

## Sources

The studies of trees and hedges are linked where §3 uses them. Fetched or called this session:

- Open-Meteo terms: https://open-meteo.com/en/terms
- Open-Meteo licence: https://open-meteo.com/en/licence
- Open-Meteo forecast docs: https://open-meteo.com/en/docs
- Open-Meteo UK Met Office docs: https://open-meteo.com/en/docs/ukmo-api
- Open-Meteo historical docs: https://open-meteo.com/en/docs/historical-weather-api
- Environment Agency rainfall API docs: https://environment.data.gov.uk/flood-monitoring/doc/rainfall
- NASA POWER daily API (called): https://power.larc.nasa.gov/api/temporal/daily/point
- RainViewer index (called): https://api.rainviewer.com/public/weather-maps.json
- FAO-56 ch. 6, Kc tables: https://www.fao.org/4/x0490e/x0490e0b.htm
- FAO-56 ch. 7, Table 19 soils: https://www.fao.org/4/x0490e/x0490e0c.htm
- FAO-56 ch. 8, TAW/RAW/root depth/water balance: https://www.fao.org/4/x0490e/x0490e0e.htm
- FAO-56 ch. 11, mulch: https://www.fao.org/4/x0490e/x0490e0h.htm

Found via search (summaries read, pages not opened individually):

- Hutton Criteria (AHDB): https://potatoes.ahdb.org.uk/development-and-implementation-of-a-new-national-warning-system-for-potato-late-blight-in-great-britain-hutton-criteria
- Hutton Criteria (EuroBlight): https://agro.au.dk/forskning/internationale-platforme/euroblight/research-projects/ipmblight20/decision-support-systems-overview/uk-hutton-criteria
- Root spread 2–3× dripline (University of Florida): https://hort.ifas.ufl.edu/woody/root-growth-lateral4.shtml
- Roots 1.5–3× canopy (UC ANR, Kourik): https://ucanr.edu/sites/Mendocino/files/301338.pdf
- Rainwater harvesting coefficients: https://www.designingbuildings.co.uk/wiki/Rainwater_recycling
- Tank sizing under BS 8515 (University of the West of England): https://uwe-repository.worktribe.com/OutputFile/817829
- Sizes of water butts: https://store.jdpipes.co.uk/100ltr-water-butt/, https://southeastwater.co.uk/help/save-water/discounted-water-butts, https://www.graf.info/en/rainwaterharvesting/tanks-overground-design/nordic-water-tank.html
- Soil temperature for germination (Oregon State): https://extension.oregonstate.edu/gardening/soil-compost/soil-temperature-conditions-vegetable-seed-germination
- Met Office DataHub site-specific pricing: https://datahub.metoffice.gov.uk/pricing/site-specific
- Ground frost / grass minimum: https://en.wikipedia.org/wiki/Ground_frost
- Met Office on temperature measurement: https://www.metoffice.gov.uk/blog/2025/how-does-the-met-office-measure-temperature
