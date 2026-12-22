# Favorita Retail Demand Planning & Supply Chain Analytics

An end-to-end retail analytics platform for **Corporación Favorita**, an Ecuadorian grocery retailer: a medallion pipeline in Microsoft Fabric, a Direct Lake semantic model, a Power BI report, a business ontology and a local documentation copilot.

The project supports one operational question: **how much stock should be on the shelf, for each item, in each store, each week?**

## Contents

- [At a Glance](#at-a-glance)
- [Architecture](#architecture)
- [Semantic Model](#semantic-model)
- [Business Ontology](#business-ontology)
- [Core KPIs](#core-kpis)
- [Report Pages](#report-pages)
- [Key Findings](#key-findings)
- [Business Rules and Caveats](#business-rules-and-caveats)
- [Local Copilot](#local-copilot)
- [Tech Stack](#tech-stack)
- [Roadmap](#roadmap)
- [Team](#team)

## At a Glance

| Scope | Value |
|---|---|
| Sales rows | ~125.5M |
| Period | 1 Jan 2013 – 15 Aug 2017 (1,688 days) |
| Net units | 1.07B |
| Stores | 54, across 16 states |
| Items | 4,100 in the catalog, 4,036 with sales |
| Product families | 33 |

## Architecture

```mermaid
flowchart LR
    S[Source data] --> B[Bronze] --> SI[Silver] --> G[Gold]
    G --> M[sm_favorita<br/>Direct Lake] --> R[Power BI report]
    O[Ontology + KPI docs] --> A[FastAPI + Gemini] --> V[Copilot visual]
    V -.embedded in.-> R
```

- **Bronze:** data as received, with schema enforcement and audit timestamps.
- **Silver:** standardized types, return handling and tagged date cutoffs.
- **Gold:** dimensions, facts and derived analysis tables.
- **Semantic model:** one shared definition for each KPI.

## Semantic Model

A galaxy schema with 3 dimensions, 2 core facts and 7 analysis tables. Only key and representative columns are shown.

```mermaid
erDiagram
    dim_date ||--o{ fact_sales : date_key
    dim_item ||--o{ fact_sales : item_nbr
    dim_store ||--o{ fact_sales : store_nbr

    dim_date ||--o{ fact_transactions : date_key
    dim_store ||--o{ fact_transactions : store_nbr

    dim_date ||--o{ item_store_week_fc : week_mid_date_key
    dim_item ||--o{ item_store_week_fc : item_nbr
    dim_store ||--o{ item_store_week_fc : store_nbr

    dim_date ||--o{ item_store_promo : year_start_date_key
    dim_item ||--o{ item_store_promo : item_nbr
    dim_store ||--o{ item_store_promo : store_nbr

    dim_date ||--o{ item_coverage_grid : month_start_date_key
    dim_item ||--o{ item_coverage_grid : item_nbr
    dim_store ||--o{ item_coverage_grid : store_nbr

    dim_item ||--o{ item_store_stats : item_nbr
    dim_store ||--o{ item_store_stats : store_nbr

    dim_item ||--|| item_stats : item_nbr
    dim_item ||--o{ item_reach : item_nbr
    dim_store ||--|| store_profile : store_nbr

    dim_date {
        int date_key PK
        datetime date
        boolean is_payday
        boolean is_earthquake_window
        float oil_price
    }
    dim_item {
        int item_nbr PK
        string family
        int class
        boolean perishable
    }
    dim_store {
        int store_nbr PK
        string city
        string state
        string store_type
        int store_cluster
    }
    fact_sales {
        int date_key FK
        int item_nbr FK
        int store_nbr FK
        float unit_sales
        boolean onpromotion
        boolean is_return
    }
    fact_transactions {
        int date_key FK
        int store_nbr FK
        int transaction_count
    }
    item_store_week_fc {
        float actual_units
        float forecast_units
        float abs_error
        float signed_error
        string promo_status
    }
```

The `_Measures` table holds the DAX measures and has no relationships.

| Table | Grain | Used for |
|---|---|---|
| `fact_sales` | Store × item × day with a sale | Units, returns, promotion flag |
| `fact_transactions` | Store × day | Traffic, units per transaction |
| `item_store_week_fc` | Item × store × week | Forecast backtest |
| `item_store_promo` | Item × store × year | Promotional uplift |
| `item_coverage_grid` | Item × open store × month | Numeric distribution |
| `item_store_stats` | Item × store | ABC/XYZ by store |
| `item_stats` | Item | Network-level ABC/XYZ |
| `item_reach` | Item | Number of stores selling each item |
| `store_profile` | Store | Traffic, assortment and peaks |

## Business Ontology

`ont_Favorita_Demand_Planning` (RDF/OWL) describes **12 classes, 19 relationships and 96 data properties**, with business definitions and synonyms.

```mermaid
flowchart TB
    subgraph DIM[Business dimensions]
        D["Calendar<br/>dim_date"]
        I["Product / SKU<br/>dim_item"]
        S["Store / Branch<br/>dim_store"]
    end

    subgraph FACT[Business events]
        FS["Sales / Demand<br/>fact_sales"]
        FT["Traffic / Footfall<br/>fact_transactions"]
    end

    subgraph AN[Analytical concepts]
        FC["Forecast accuracy<br/>item_store_week_fc"]
        PR["Promo uplift<br/>item_store_promo"]
        CG["Numeric distribution<br/>item_coverage_grid"]
        ISS["Item-store segmentation<br/>item_store_stats"]
        IS["Item segmentation<br/>item_stats"]
        IR["Item reach<br/>item_reach"]
        SP["Store KPIs<br/>store_profile"]
    end

    FS --> D & I & S
    FT --> D & S
    FC --> D & I & S
    PR --> D & I & S
    CG --> D & I & S
    ISS --> I & S
    IS --> I
    IR --> I
    SP --> S
```

## Core KPIs

| # | Area | KPI | Definition |
|---|---|---|---|
| 1 | Demand | Net Units, with YoY | Units net of returns; YoY is like for like, since 2017 ends on 15 Aug |
| 2 | Demand | Seasonality Index | Period's average daily units ÷ that year's average |
| 3 | Demand | Active Items and Active Stores | Items and stores with sales |
| 4 | Planning | Demand CV | Weekly standard deviation ÷ weekly mean, per item and item-store |
| 5 | Planning | ABC / XYZ Class | Volume class and variability class, with items and units per segment |
| 6 | Planning | Forecast WAPE and Bias | Error of the seasonal naive baseline |
| 7 | Network | Numeric Distribution | Share of item × open store × month rows with a sale |
| 8 | Network | Assortment Depth | Active items per store and share of the catalog |
| 9 | Network | Store Traffic | Average daily transactions, with Units per Transaction |
| 10 | Risk | Perishable Share | Share of units from perishable items, with perishable CV |
| 11 | Risk | Peak-to-Average Ratio | Peak daily demand relative to average, by store |
| 12 | Risk | Top-20% Concentration | Share of units from the top 20% of items |
| 13 | Risk | Return Rate and Returned Units | By family and store |
| 14 | Drivers | Promo Share and Promo Uplift | Share of units on promotion and lift over the expected baseline |

## Report Pages

The report opens with a cover page for navigation.

### 1. Overview: Supply Chain Health
**Decision:** where is the network strong or weak, and where should planners look first?
![Overview page](imgs/1.jpeg)

- Is demand growing, and how predictable is it?
- How concentrated is volume?
- Which families and states carry the most volume and variability?

**KPIs:** Net Units, YoY, WAPE, Top-20% Concentration, Perishable Share, Return Rate

### 2. Demand Analysis
**Decision:** when to build stock and schedule replenishment.

![Demand Analysis](imgs/2.jpeg)

- Which months, weekdays, holidays and paydays peak?
- How much do promotions and the April 2016 earthquake shift demand?
- Does the pattern differ by family?

**KPIs:** Seasonality Index, Promo Uplift, Peak-to-Average Ratio

### 3. Item Segmentation
**Decision:** which service level, forecasting method and safety stock policy each item class gets.
![Item Segmentation](imgs/3.jpeg)

- How concentrated is volume?
- Which high-volume items are stable, and which are erratic?
- How many items add complexity for little volume?

**KPIs:** ABC, XYZ, CV, Top-20% Concentration, Active Items

### 4. Forecast Analysis
**Decision:** where to invest in better forecasting, and where the baseline is biased.
![Forecast Analysis](imgs/4.jpeg)

- Which families, stores and segments have the worst WAPE?
- Does error rise during promotions or holidays?
- Does the baseline over- or under-forecast?

**KPIs:** WAPE, Bias, CV, Promo Share, Perishable CV

### 5. Store Profile
**Decision:** where to rebalance assortment, and which stores need different replenishment patterns.
![Store Profile](imgs/5.jpeg)

- Which stores have the most volatile or peaky demand?
- Where are returns and perishable exposure concentrated?

**KPIs:** Numeric Distribution, Assortment Depth, Store Traffic

### 5. Network Coverage
**Decision:** where to rebalance assortment, and which stores need different replenishment patterns.
![Network Coverage](imgs/6.jpeg)

- Which stores have the most volatile or peaky demand?
- Where are returns and perishable exposure concentrated?

**KPIs:** Units per Transaction, Peak-to-Average Ratio, Return Rate, Perishable Share

## Key Findings

- **Seasonality:** December demand index is 1.26; the Sunday index is 1.32.
- **Segmentation:** 1,119 items are stable high-volume (A-X), and 443 (A-Y and A-Z) are on the watchlist.
- **Coverage:** 107 items sell in 15 stores or fewer.
- **Forecast:** the baseline has a WAPE of 52.4% and a bias of −0.21%. The low bias reflects offsetting errors, not accuracy.

## Business Rules and Caveats

| Concept | Definition |
|---|---|
| Missing sales row | No recorded sale, not a measured zero or a stockout |
| Return | Negative `unit_sales` |
| Payday | 15th and last day of each month |
| Earthquake window | 16 April – 13 May 2016 |
| ABC (item level) | A ≥ ~203.8K units, B 96.7K–203.8K, C < 96.7K |
| ABC (item-store level) | A ≥ ~5,484 units, B 1,853–5,484, C < 1,853 |
| XYZ (weekly CV) | X < 0.5, Y 0.5–1, Z > 1, n/a under 8 active weeks |
| Forecast | Units sold by the same item and store 52 weeks earlier |

- All measures are in units, with no revenue or cost.
- WAPE and Bias measure the project's baseline, not the company's own forecast.
- Forecasts start in January 2014, and each item-store pair needs 52 weeks of history.
- Forecast actuals cover about 82% of net units, so don't reconcile them to `fact_sales`.
- Promotion status is not recorded before 1 April 2014. Slice promotion analysis by year only.
- `item_stats`, `item_reach` and `store_profile` ignore date filters.
- 2017 is a partial year, and 25 December is missing every year.
- Units per Transaction is valid only at store level.
- The data cannot support availability, stockout or lost-sales figures.

## Local Copilot

A custom Power BI visual (`favoritaChatVisual`) that explains metrics and data limits. A local FastAPI service sends each question to Google Gemini together with `ontology.rdf` and `kpi_docs.md`.

It does not query the semantic model, so it cannot report live or filtered values.

### Setup

1. Copy `.env.example` to `.env` in the agent folder, then set `GEMINI_API_KEY` and `LOCAL_API_KEY`.
2. Copy `secrets.example.ts` to `favoritaChatVisual/src/secrets.ts` and set the same local key.
3. Start the API from the agent folder:
   ```bash
   py -m uvicorn server:app --host 127.0.0.1 --port 8000
   ```
4. Package the visual from its project folder:
   ```bash
   pbiviz package
   ```
5. Import the `.pbiviz` file into Power BI Desktop.
6. Assign the agent measure to the Trigger Field.

Keep `.env`, `secrets.ts`, `dist/`, `*.pbiviz`, `node_modules/` and `.venv/` out of Git.

> **Security:** the packaged visual contains the local API key. Do not distribute it without adding key management.

## Tech Stack

Microsoft Fabric · Delta Parquet · T-SQL · Direct Lake · Power BI · DAX · Python · FastAPI · Google Gemini · TypeScript · WebGL · RDF/OWL · Git

## Roadmap

- [x] Medallion pipeline, semantic model, report, ontology and copilot
- [ ] ML demand forecasting with LightGBM or CatBoost (target: 15–25% WAPE reduction)
- [ ] Live DAX queries and Data Activator alerts

## Team

| Name | Role |
|---|---|
| Mohamed Ahmed | Team Leader, Analytics Lead |
| Shaker Fayez | Data Engineer, ETL & Warehouse |
| Yasmin Gamal | BI Developer |
| Sarah Mohamed | Statistical Analyst, Forecasting / BI Developer |
| Esraa Mohamed | BI Developer |

**Supervisor:** Eng. Eman Ghanem

Developed under the Professional Data Analyst track (ITC and Digital Egypt Pioneers Initiative).