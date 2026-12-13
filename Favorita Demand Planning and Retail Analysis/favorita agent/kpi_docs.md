# Corporacion Favorita — Power BI KPI & DAX Documentation

## 1. Core Foundation & Reference Lists
- **Net Units**: `Net Units = SUM ( fact_sales[unit_sales] )`
  - Enterprise total: **1.07 billion (1.07bn)** physical units across **125.5M+** `fact_sales` rows (`Last Refreshed: 30 Aug 2017`).
  - Physical units only (no price, revenue, profit margin, cost, or inventory data exists in the dataset).
  - Returns are stored as negative `unit_sales` (`is_return = TRUE()`); `Net Units` is net of returns.
  - Covers `2013-01-01` to `2017-08-15` (1,688 calendar days; Dec 25 has no sales data every year).
- **Valid Product Families (33)**: `GROCERY I`, `BEVERAGES`, `CLEANING`, `PRODUCE`, `DAIRY`, `PERSONAL CARE`, `BREAD/BAKERY`, `HOME CARE`, `DELI`, `MEATS`, `HOME AND KITCHEN I`, `LIQUOR,WINE,BEER`, `FROZEN FOODS`, `POULTRY`, `HOME AND KITCHEN II`, `EGGS`, `CELEBRATION`, `LAWN AND GARDEN`, `PREPARED FOODS`, `LADIESWEAR`, `LINGERIE`, `AUTOMOTIVE`, `BEAUTY`, `PLAYERS AND ELECTRONICS`, `SCHOOL AND OFFICE SUPPLIES`, `GROCERY II`, `PET SUPPLIES`, `SEAFOOD`, `MAGAZINES`, `HARDWARE`, `BABY CARE`, `BOOKS`, `HOME APPLIANCES`.
- **Perishable Families (9 families, 986 items)**: `PRODUCE`, `DAIRY`, `BREAD/BAKERY`, `DELI`, `MEATS`, `POULTRY`, `EGGS`, `PREPARED FOODS`, `SEAFOOD`.
- **Valid States (16)**: `Pichincha` (19 stores), `Guayas` (11 stores), `Manabi`, `Santo Domingo de los Tsachilas`, `Azuay`, `Los Rios`, `Cotopaxi`, `Tungurahua`, `El Oro`, `Chimborazo`, `Loja`, `Esmeraldas`, `Santa Elena`, `Imbabura`, `Pastaza`, `Bolivar` (30 of 54 stores are in Pichincha and Guayas; 7 states operate only 1 store).
- **Store Types (54 stores)**: `A` (9 stores), `B` (8 stores), `C` (15 stores), `D` (18 stores), `E` (4 stores) — grouping codes, not revenue tiers.

---

## 2. Report Navigation & Cross-Page Sales Foundations
- **7-Page Report Architecture**:
  - **Page 00 — Cover & Navigation Hub**: Executive landing experience showing refresh timestamp (`LAST REFRESHED · 30 AUG 2017`), scope (`125M+` records from Jan 2013 to Aug 2017), `'Start exploring ->'` action button, persistent left navigation rail, and six numbered module cards summarizing Pages 01–06.
  - **Global & Page Slicers**: Persistent global slicers (`Year`, `Product Family`, `Store Type A–E`) apply across analytical pages; Page 03 (`Item Segmentation`) adds page-specific slicers (`Perishability` and `ABC Class`).
- **Active Items** (`Base measure`): `DISTINCTCOUNT ( fact_sales[item_nbr] )` — Counts distinct items with sales-fact rows in context (**4,036** active selling SKUs out of **4,100** catalog items).
- **Active Stores** (`Base measure`): `DISTINCTCOUNT ( fact_sales[store_nbr] )` — Counts distinct stores with sales-fact rows in context (up to **54** stores).
- **Perishable Share** (`Derived KPI`): `DIVIDE ( CALCULATE ( [Net Units], dim_item[perishable] = TRUE () ), [Net Units] )` — Share of Net Units from perishable families (**31.9%** overall).
- **Net Units YoY** (`Derived KPI`): `(Current Period Net Units / Prior Year Same-Dates Net Units) - 1` — Like-for-like year-over-year unit growth. Because 2017 ends on `2017-08-15`, 2017 YoY must compare `2017-01-01..2017-08-15` against `2016-01-01..2016-08-15` (never full-year 2016).
- **Returned Units** (`Supporting measure`): `-CALCULATE ( SUM ( fact_sales[unit_sales] ), fact_sales[is_return] = TRUE () )` — Converts negative return rows into a positive unit count (~143.6K units across ~7.8K rows).
- **Return Rate** (`Derived KPI`): `DIVIDE ( [Returned Units], CALCULATE ( SUM ( fact_sales[unit_sales] ), fact_sales[is_return] = FALSE () ) )` — Returned units divided by gross non-return units (~0.013% overall; granular breakdowns are mostly noise).
- **Avg Daily Units** (`Supporting measure`): `DIVIDE ( [Net Units], DISTINCTCOUNT ( fact_sales[date_key] ) )` — Average net units per observed sales date in context (**638K** overall daily throughput; excludes dates with no rows, such as Dec 25).

---

## 3. Page 01 — Overview (Executive Baseline)
- **KPI Cards**: **Net Units** (`1.07bn`), **WAPE** (`52.4%`), **Perishable Share** (`31.9%`), **Active Items** (`4,036`).
- **Monthly Net Units Trend (`Jan 2013` – `Jul 2017`)**:
  - **Partial August 2017 Cutoff (`RULE-03`)**: Monthly trend and seasonality charts enforce `date < 2017-08-01` because August 2017 ends on `2017-08-15`; including partial August creates a false `-50%` end-of-series collapse.
  - Multi-year expansion rises from `~10M` units/month in early 2013 to `>25M` units/month in 2016–2017 with pronounced December holiday peaks.
- **Format, Family & Geographic Concentration**:
  - **Store Format Concentration**: Store Type `A` (`353M`) and Type `D` (`351M`) together drive **65.8%** of enterprise unit demand, ahead of Type `C` (`164M`), Type `B` (`145M`), and Type `E` (`60M`).
  - **Category Dominance**: `GROCERY I` (`~345M` units) and `BEVERAGES` (`~215M` units) lead all 33 families.
  - **Geographic Concentration**: Concentrated in `Pichincha` (19 stores) and `Guayas` (11 stores) across 16 Ecuadorian states (7 states have only a single store).
- **Top-20% Concentration** (`Derived KPI` & static fallback): Ranks positive-selling items (`VALUES ( dim_item[item_nbr] )`) by `[Net Units]`, takes the top `ROUNDUP(COUNTROWS * 0.2, 0)` items via `TOPN`, and divides their units by total positive-item units. A static whole-period fallback uses `item_stats[total_units]` (ends `2017-08-14`; ignores date slicers).

---

## 4. Page 02 — Demand Analysis (Seasonality, Promotions & Shocks)
- **KPI Cards**: **Avg Daily Units** (`638K`), **Payday Index** (`1.014`), **Promo Share** (`7.52%`), **Earthquake Impact** (`+69.46%`).
- **Monthly Seasonality Index** (`Derived KPI`):
  - Formula: `DIVIDE ( [Avg Daily Units], CALCULATE ( [Avg Daily Units], ALLEXCEPT ( dim_date, dim_date[year] ) ) )` (1.00 = annual daily baseline).
  - Excludes partial August 2017 (`date < 2017-08-01`). Because 2017 covers `2017-01-01` to `2017-08-15` only, 2017 monthly indexes are not comparable with full years.
  - Benchmarks: Troughs in **February (`0.90`)** and **August (`0.90`)** vs **December surge (`1.26`**, `+26%` above annual daily baseline).
- **Weekday Demand Index** (`Derived KPI`):
  - Formula: `DIVIDE ( [Avg Daily Units on Weekday], [Overall Avg Daily Units] )`
  - Benchmarks: Weekend shopping peaks on **Sunday (`1.32`**, `+32%`) and **Saturday (`1.24`**, `+24%`) vs mid-week trough on **Thursday (`0.79`)**.
- **Payday Index** (`Derived KPI`):
  - Formula: `DIVIDE ( CALCULATE ( [Avg Daily Units], dim_date[is_payday] = TRUE () ), CALCULATE ( [Avg Daily Units], dim_date[is_payday] = FALSE () ) )`
  - Benchmark: **1.014** (`+1.4%` lift on public-sector paydays — 15th and last day of month; 111 days total). Descriptive, not causal.
- **Promo Share** (`Derived KPI`):
  - Formula: `DIVIDE ( CALCULATE ( COUNTROWS ( fact_sales ), fact_sales[onpromotion] = TRUE () ), CALCULATE ( COUNTROWS ( fact_sales ), NOT ISBLANK ( fact_sales[onpromotion] ) ) )`
  - Benchmark: **7.52%** of recorded sales **rows** (not units) on promotion, excluding the **21,657,651 `NULL` rows** prior to `2014-04-01` (`RULE-02`).
- **Promo Units** (`Base measure`): `SUM ( item_store_promo[promo_units] )` — Units sold on promotion days (recorded from `2014-04-01` onward).
- **Expected Promo Units** (`Base measure`): `SUM ( item_store_promo[expected_promo_units] )` — Counterfactual baseline `nonpromo_units / nonpromo_days * promo_days`.
- **Promo Uplift** (`Derived KPI with Guardrail`):
  - Formula: `DIVIDE ( [Promo Units], [Expected Promo Units] ) - 1`
  - **Guardrail (`BLANK()`)**: Deliberately returns `BLANK()` if any date filter finer than `dim_date[year]` (month, quarter, week, day) is active, because `item_store_promo` is aggregated at `ITEM x STORE x YEAR` grain (`2014-04-01` onward). Descriptive, not causal.
  - Benchmarks: Top family lifts include **SCHOOL AND OFFICE SUPPLIES (`+352.0%`)**, **LINGERIE (`89.8%`)**, and **CLEANING (`88.0%`)**.
- **Earthquake Impact** (`Derived KPI`):
  - Formula: Compares `[Avg Daily Units]` during the 28-day shock window (`2016-04-16` to `2016-05-13`, `dim_date[is_earthquake_window] = TRUE()`) against the exact same calendar dates 12 months earlier (`EDATE(..., -12)` / 2015 comparable window): `DIVIDE ( [2016 Shock Window Units] - [2015 Comparable Window Units], [2015 Comparable Window Units] )`.
  - Benchmark (`RULE-04`): **+69.46%** lift (`daily volume spiked past 1.3M units` immediately post-quake). Descriptive YoY comparison (includes normal ~19.8% annual growth; not a pure causal estimate).

---

## 5. Page 03 — Item Segmentation (ABC × XYZ Matrix)
- **KPI Cards & Backing Table (`item_stats`)**:
  - **Segment Items** (`Base measure`): `COUNTROWS ( item_stats )` — **4,036** active SKUs (requires visual-level filter `abc_class` is not blank).
  - **Segment Item Units** (`Base measure`): `SUM ( item_stats[total_units] )` — **1.07bn** whole-period units through `2017-08-14` (`762,662` units / `~0.07%` below `fact_sales` because partial week `2017-08-15` is excluded).
  - **Weekly CV (unit-weighted)** (`Derived KPI`): `DIVIDE ( SUMX ( FILTER ( item_stats, NOT ISBLANK ( item_stats[cv_weekly] ) ), item_stats[cv_weekly] * item_stats[total_units] ), SUMX ( FILTER ( item_stats, NOT ISBLANK ( item_stats[cv_weekly] ) ), item_stats[total_units] ) )` — **41.6%** overall unit-weighted weekly CV. (Store/item-store splits use `item_store_stats[cv_weekly]`.)
  - **Class A Items with Variable Demand**: **443 SKUs** (`404` `A×Y` + `39` `A×Z`).
- **Segment Item Unit Share & Item Share** (`Derived KPIs`): `[Segment Item Units]` and `[Segment Items]` divided by totals across all non-blank ABC/XYZ cells (`REMOVEFILTERS(abc_class, xyz_class)`).
- **ABC Pareto Concentration (4,036 items)**:
  - **Class A**: **38.7%** of items generate **80.0%** of units (`total_units >= ~203.8K` at item level).
  - **Class B**: **26.7%** of items generate **15.0%** of units (`96.7K–203.8K`).
  - **Class C**: **34.6%** of items generate **5.0%** of units (`< 96.7K`).
- **3×3 ABC × XYZ Matrix (3,988 multi-week SKUs)**:
  - **Single-Week Exclusion Guardrail**: Out of 4,036 active SKUs, **48 SKUs** recorded sales in only a single week (`n = 1`), making weekly standard deviation and CV mathematically undefined; they are excluded from the **3,988-item** ABC × XYZ matrix while remaining in total catalog counts (`4,036`).
  - **XYZ Cut-offs**: `X < 0.5` (stable), `Y: 0.5–1.0` (variable), `Z > 1.0` (erratic), `n/a < 8` active weeks.
  - **Key Matrix Counts**: **1,119** stable high-volume core items (`A×X`), **443** high-volume volatile watchlist items (`404` `A×Y` + `39` `A×Z`), and **167** slow-moving erratic tail items (`C×Z`).
  - **A Items — Priority Watchlist (Safety-Stock Prioritization)**: Led by `PRODUCE` item **1503844** (`6.26M` units, `CV 0.54`), `PRODUCE` item **1473474** (`4.99M` units, `CV 0.54`), and `BEVERAGES` item **1463992** (`4.40M` units, `CV 0.54`).
  - **Grain Note**: `item_stats` is whole-period at `ITEM` grain (ignores year, state, and store-type slicers). Store/state/store-type segmentation splits use `item_store_stats` (`174,641` rows; store-level cut-offs `A >= ~5,484`, `B: 1,853–5,484`, `C < 1,853`).

---

## 6. Page 04 — Forecast Analysis (Error & Bias Diagnostics)
- **Backing Table (`item_store_week_fc`)**: `17.97M` rows across `151,876` item-store pairs starting `2014-01-03` (`week_idx 52`).
  - **Forecast Horizon Guardrail (`RULE-01`)**: Seasonal naive baseline forecast equals actual units of the exact same item and store 52 weeks earlier (`0` if none; built for this project, not Corporacion Favorita's internal forecast). **2013 returns `BLANK()` by design** (no forecast horizon before 2014).
- **KPI Cards & Formulas**:
  - **Forecast Actual Units** (`Base measure`): `SUM ( item_store_week_fc[actual_units] )` — **769M** evaluated units in the backtest window (never reconcile to `fact_sales`).
  - **Baseline Forecast Units** (`Base measure`): `SUM ( item_store_week_fc[forecast_units] )`
  - **Abs Error Units** (`Supporting measure`): `SUM ( item_store_week_fc[abs_error] )` (`|forecast_units - actual_units|`)
  - **Signed Error Units** (`Supporting measure`): `SUM ( item_store_week_fc[signed_error] )` (`forecast_units - actual_units`)
  - **WAPE** (`Derived KPI`, Pages 01 & 04): `DIVIDE ( [Abs Error Units], [Forecast Actual Units] )` — **52.4%** overall (lower is better; undefined/blank when actual units = 0; never average child WAPEs).
  - **Forecast Bias / Bias** (`Derived KPI`): `DIVIDE ( [Signed Error Units], [Forecast Actual Units] )` — **-0.21%** aggregate net bias (`+` = over-forecast, `-` = under-forecast).
  - **Forecast Coverage %** (`Derived KPI`): `DIVIDE ( [Forecast Actual Units], CALCULATE ( [Net Units], dim_date[date] >= DATE ( 2013, 12, 31 ) && dim_date[date] <= DATE ( 2017, 8, 14 ) ) )` — **82.42%** (`769M` evaluated units out of `933M` window units; `~67%` in 2014 and `~88%` in 2015–2017 because the first 52 weeks of each item-store pair are excluded).
- **Diagnostic Findings & Guardrails**:
  - **Offset Bias Alert (`RULE-06`)**: Aggregate Net Bias (`-0.21%`) masks large offsetting directional errors across XYZ tiers: positive over-forecasting in **Class X (`+2.9%`)** offsets negative under-forecasting in **Class Y (`-2.6%`)** and **Class Z (`-5.9%`)**. Always decompose Bias by XYZ tier before concluding forecasts are unbiased.
  - **Jan–Mar 2015 Post-Holiday Carryover Anomaly**: Post-December holiday baseline carryover into lower-volume Q1 2015 weeks pushed **WAPE near `~90%`** and **Bias above `+50%`**.
  - **WAPE by Promo Status (`RULE-02`)**: Modest variance between `No promo` (**47.69%**) and `Promo` (**45.43%**), while pre-April 2014 `Unknown` promo records sit at **38.49%** (never merge `Unknown` with `No promo`).
  - **Family × Store Type Matrix & CV Scatter**: Matrix shows top 10 families (30%–110% peach gradient with unshaded blank cells). Scatter plots `WAPE` vs `Weekly CV` colored by `perishable` — **CV–WAPE Causality (`RULE-05`)**: positive correlation is structural because both metrics share the same underlying weekly demand series.
- **Visual-Only Forecast Measures**:
  - **WAPE YoY pp**: Percentage-point change vs prior year (`_cur - _prev`; negative `pp` = improvement; defaults to Latest YTD vs same period LY when full history is selected).
  - **WAPE Card Label**: Dynamic subtitle (`"Latest YTD vs same period LY"`, `"No prior year"`, or `"vs same period LY"`).
  - **Sparkline WAPE**: Generates normalized `x,y` coordinates (`120x36` canvas) of monthly WAPE values excluding the latest incomplete month.

---

## 7. Page 05 — Store Profile (Store-Level Benchmarking)
- **Backing Tables**: `store_profile` (`54` rows, whole-period; ignores date slicers — for a specific year compute from `fact_sales` and `fact_transactions`) and `fact_transactions` (`store × date` grain).
- **KPI Cards & Formulas**:
  - **Assortment Depth** (`Derived KPI`): `AVERAGEX ( dim_store, DISTINCTCOUNT ( fact_sales[item_nbr] ) )` / `AVERAGE ( store_profile[active_items] )` — **3,234** average distinct SKUs sold per store across 54 stores. (**Assortment Share**: `AVERAGE ( store_profile[assortment_share] )` = `active_items / 4036`.)
  - **Store Traffic** (`Derived KPI`): `DIVIDE ( [Transactions], COUNTROWS ( fact_transactions ) )` / `AVERAGE ( store_profile[avg_daily_tx] )` — **1,695** average daily customer transactions per store (`Transactions = SUM ( fact_transactions[transaction_count] )`).
  - **Units per Transaction** (`Derived KPI with Guardrail`):
    - Formula: `IF ( ISCROSSFILTERED ( dim_item ), BLANK (), DIVIDE ( [Net Units], [Transactions] ) )`
    - Benchmark: **7.6** units per transaction/basket.
    - **Guardrail (`BLANK()`)**: Deliberately returns `BLANK()` whenever `dim_item` is filtered or cross-filtered (by item, family, class, or perishable), because customer transactions are recorded at `store × day` grain only and cannot be attributed to individual products.
  - **Peak-to-Average (p95)** (`Base measure`): `AVERAGE ( store_profile[p95_to_avg] )` — **1.7** primary demand volatility ratio (`95th-percentile daily units / avg_daily_units`).
  - **Peak-to-Average (max day)** (`Base measure`): `AVERAGE ( store_profile[peak_to_avg] )` — Max-day ratio (`peak_daily_units / avg_daily_units`), skewed by **Store 35's `11.15x` single-day outlier**.
- **Store Benchmarking & Operational Caveats**:
  - **Assortment Leaders**: Led by Store Type `A` hypermarkets **Store 47 (`3,679` SKUs)** and **Store 45 (`3,675` SKUs)**.
  - **Selling-Days Guardrail**: Most mature stores have `1,679` selling days, whereas newer stores opened later — notably **Store 42 (`722` selling days)** and **Store 52 (`118` selling days)**. Always compare store volume using `avg_daily_units`, never `total_units`.
  - **Perishable Share by Store Type**: Type `B` (**36.99%**) and Type `A` (**34.99%**) lead fresh-food penetration compared to Type `C` (**21.70%**).

---

## 8. Page 06 — Network Coverage (Distribution & Reach Gaps)
- **Backing Tables**: `item_coverage_grid` (`8.06M` rows at `ITEM × OPEN STORE × MONTH` grain; `sold_flag = 1` when item sold >= 1 time in that open store and month) and `item_reach` (`4,036` items, whole-period `stores_ever_selling` and `reach_bin`; responds to `family` and `perishable` only).
- **KPI Cards & Formulas**:
  - **Numeric Distribution** (`Derived KPI`): `DIVIDE ( SUM ( item_coverage_grid[sold_flag] ), COUNTROWS ( item_coverage_grid ) )` — **72.1%** overall active item-store-month presence across 33 product families.
    - **Interpretation Guardrail**: Measures **selling coverage** (recorded sales presence), **not** shelf availability, inventory on-hand, or stockouts. Missing rows in `fact_sales` mean no recorded sale, not a measured zero or stockout.
  - **Segment Items**: **4,036** active SKUs (`DISTINCTCOUNT ( item_reach[item_nbr] )` grouped by `reach_bin`: `1-5`, `6-15`, `16-30`, `31-45`, `46-51`, `52-54` stores).
  - **Narrow-Reach Items (`<= 15 stores`)**: **107 SKUs** (`26` in `1-5` stores + `81` in `6-15` stores).
  - **Full-Network Items (`52–54 stores`)**: **2,098 SKUs** (remaining bins: `984` in `16-30`, `655` in `31-45`, `192` in `46-51` stores).
- **Format Coverage Gaps & Expansion Watchlist**:
  - **Family × Store Type Coverage Matrix**: Store Type `A` leads overall coverage at **86.1%** (Type `D`: **80.7%**) vs Type `C` (**55.4%**). Specialized format gaps include `BABY CARE` (`0.0%` in Type A vs `88.7%` in Type B) and `BOOKS` (`0.0%` in Types B, C, E vs `79.6%` in Type A).
  - **Narrow-Reach Items Watchlist (Expansion Candidates)**: High-velocity Class `A`/`X` SKUs restricted to `<= 15` stores:
    - `BREAD/BAKERY` **SKU 660312**: **508,595 units** across only **13 stores**.
    - `MEATS` **SKU 1084365**: **364,911 units** across only **2 stores**.

---

## 9. Consolidated Ontology Guardrails (`RULE-01` – `RULE-06`)
- **`RULE-01` Forecast Horizon**: Forecasts start `2014-01-01` (`week_idx 52`, mid-week `2014-01-03`); `Year = 2013` returns `BLANK()` by design. Never treat 2013 blanks as missing pipeline data.
- **`RULE-02` Promo Tracking**: `fact_sales[onpromotion]` before `2014-04-01` is `NULL` (21,657,651 rows) / `'Unknown'` (`38.49%` WAPE). Never contaminate `'No promo'` (`47.69%` WAPE) with pre-April 2014 records.
- **`RULE-03` Partial Month Cutoff**: August 2017 ends on `2017-08-15`; exclude partial Aug 2017 (`date < 2017-08-01`) from monthly trend and seasonality charts to avoid a false `-50%` drop.
- **`RULE-04` Shock Attribution**: `2016-04-16` to `2016-05-13` is tagged as the 28-day Earthquake Shock Window (`is_earthquake_window = TRUE()`); attribute the **+69.46%** surge to emergency/relief demand rather than organic baseline growth.
- **`RULE-05` CV–WAPE Causality**: Weekly CV and WAPE share the same underlying weekly demand series, so their positive scatter correlation is structural, not a novel discovery.
- **`RULE-06` Offset Bias Alert**: Aggregate Bias (**-0.21%**) is an aggregation artifact masking `+2.9%` over-forecasting in Class `X` vs `-2.6%` (Class `Y`) and `-5.9%` (Class `Z`) under-forecasting.
- **`BLANK()` Visual Guardrails**: `Promo Uplift` returns `BLANK()` below `year` grain (`item_store_promo` is `ITEM × STORE × YEAR`); `Units per Transaction` returns `BLANK()` when `dim_item` is filtered or cross-filtered (`fact_transactions` is `STORE × DAY`).

---

## 10. Additional Measures (Append New KPIs Below)
<!-- Paste newly completed DAX measures and visual notes here later, then restart uvicorn -->
