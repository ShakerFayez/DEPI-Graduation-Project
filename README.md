# Data Analytics Capstone Projects

**Two end-to-end analytics platforms built on Microsoft Fabric and Power BI as internship capstones: from raw source data to decision-ready reports.**

|                         | [Favorita Demand Planning](./favorita-demand-planning/)                   | [MTA Subway Ridership](./mta-ridership-analytics/)                               |
| ----------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| **Domain**        | Retail and supply chain                                                  | Public transportation                                                           |
| **Core question** | How much stock should be on the shelf, per item, store and week?         | How has subway ridership changed, recovered and concentrated?                   |
| **Scale**         | ~125.5M sales rows                                                       | 224M+ hourly rows                                                               |
| **Period**        | Jan 2013 – Aug 2017                                                     | Jan 2017 – Oct 2026                                                            |
| **Model**         | Galaxy schema, Direct Lake                                               | Star schema, Direct Lake                                                        |
| **Highlights**    | Forecast backtest, ABC/XYZ segmentation, ontology, documentation copilot | Weekly incremental loads, 30+ automated quality checks, COVID recovery analysis |

---

## Shared Foundation

Both projects follow a medallion architecture, with KPIs defined once in a semantic model and delivered through Power BI.

```mermaid
flowchart LR
    S[Source data] --> B[Bronze<br/>raw] --> SI[Silver<br/>clean] --> G[Gold<br/>modeled] --> M[Direct Lake<br/>semantic model] --> R[Power BI report]
```

---

## 1. Favorita Retail Demand Planning & Supply Chain Analytics

A retail analytics platform for **Corporación Favorita**, an Ecuadorian grocery retailer, covering 54 stores, 33 product families and 4,036 selling items.

![Favorita overview](<./Favorita%20Demand%20Planning%20and%20Retail%20Analysis/imgs/0.jpeg>)

**What it delivers**

- A Power BI report covering supply chain health, demand, item segmentation, forecasting, stores and network coverage.
- A business ontology (RDF/OWL) with 12 classes and 19 relationships.
- A local copilot (FastAPI + Google Gemini) that explains metrics and data limits.

**Key findings**

- Demand is seasonal: the December index is 1.26 and the Sunday index is 1.32.
- 1,119 items are stable and high-volume (A-X), while 443 (A-Y and A-Z) need watching.
- The seasonal naive baseline has a 52.4% WAPE and −0.21% bias, where the low bias reflects offsetting errors.

[**Explore the project →**](./favorita-demand-planning/)

---

## 2. MTA Subway Ridership Analytics

A refreshable analytics product on New York City subway entries, covering 428 station complexes and 12.2 billion entries.

![MTA overview](<./MTA%20Ridership%20Analysis/imgs/main_menu.png>)

**What it delivers**

- Automated ingestion with a historical load and weekly watermark-based appends.
- Layer-to-layer reconciliation and rerun-safe processing.
- A four-page report: Overview, COVID Impact, Seasonal Trends and Geographic Analysis.

**Key findings**

- Average daily ridership fell 58.8% during COVID, from a 4.67M baseline to 1.93M.
- Recovery stands at 70.32% of the pre-COVID baseline.
- The top 20 stations generate about 27% of all ridership.

*Figures as of the 14 October 2026 refresh.*

[**Explore the project →**](./mta-ridership-analytics/)

---

## Tech Stack

| Area                       | Tools                                                   |
| -------------------------- | ------------------------------------------------------- |
| Platform                   | Microsoft Fabric (Lakehouse, Data Pipelines, Notebooks) |
| Data engineering           | PySpark, Spark SQL, T-SQL, Python, Delta Lake           |
| Modeling and BI            | Direct Lake, DAX, Power BI                              |
| Applications and semantics | FastAPI, Google Gemini, TypeScript, WebGL, RDF/OWL      |
| Version control            | Git                                                     |

## Repository Structure

```text
.
├── favorita-demand-planning/
│   └── README.md
├── mta-ridership-analytics/
│   └── README.md
└── README.md
```

## Team

| Name          | Role                                            |
| ------------- | ----------------------------------------------- |
| Mohamed Ahmed | Team Leader, Analytics Lead                     |
| Shaker Fayez  | Data Engineer, ETL & Warehouse                  |
| Yasmin Gamal  | BI Developer                                    |
| Sarah Mohamed | Statistical Analyst, Forecasting / BI Developer |
| Esraa Mohamed | BI Developer                                    |

Supervised by **Eng. Eman Ghanem** under the Professional Data Analyst track (ITC and Digital Egypt Pioneers Initiative).

*MTA data is published by the Metropolitan Transportation Authority on [NY Open Data](https://data.ny.gov). This independent analysis is not affiliated with or endorsed by the MTA.*
