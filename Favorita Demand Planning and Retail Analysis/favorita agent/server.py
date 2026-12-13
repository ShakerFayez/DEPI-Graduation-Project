import hmac
import logging
import os
import threading
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _require_env(var_name: str) -> str:
    value = (os.getenv(var_name) or "").strip()
    if not value:
        raise RuntimeError(
            f"Missing or blank '{var_name}'. Set {var_name} in '{BASE_DIR / '.env'}' before starting the server."
        )
    return value


GEMINI_API_KEY = _require_env("GEMINI_API_KEY")
LOCAL_API_KEY = _require_env("LOCAL_API_KEY")

from agent import KPI_DOCS_TEXT, SCHEMA_TEXT, ask_agent

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("favorita_copilot")

DAILY_REQUEST_LIMIT = int(os.getenv("DAILY_REQUEST_LIMIT", "250"))

quota_lock = threading.Lock()
quota_state: dict = {
    "date": date.today(),
    "count": 0,
}


def check_and_increment_quota() -> None:
    with quota_lock:
        today = date.today()
        if quota_state["date"] != today:
            quota_state["date"] = today
            quota_state["count"] = 0
        if quota_state["count"] >= DAILY_REQUEST_LIMIT:
            raise HTTPException(status_code=429, detail="Daily local request limit reached.")
        quota_state["count"] += 1


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(
        "Loaded ontology.rdf (%d chars) and kpi_docs.md (%d chars).",
        len(SCHEMA_TEXT),
        len(KPI_DOCS_TEXT),
    )
    logger.info("Favorita Ontology & KPI Copilot ready at http://127.0.0.1:8000")
    yield


app = FastAPI(title="Corporacion Favorita Ontology & KPI Copilot", lifespan=lifespan)

# Required for sandboxed Power BI custom visuals sending 'Origin: null'
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class QuestionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)


@app.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "mode": "ontology_kpi_copilot",
        "requests_today": quota_state["count"],
        "daily_limit": DAILY_REQUEST_LIMIT,
    }


@app.post("/ask")
def ask_endpoint(payload: QuestionRequest, x_api_key: str | None = Header(default=None)) -> dict:
    if not x_api_key or not hmac.compare_digest(x_api_key, LOCAL_API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header.")

    check_and_increment_quota()
    try:
        result = ask_agent(payload.question.strip())
        return {
            "answer": result["answer"],
            "model": result["model"],
        }
    except Exception:
        logger.exception("Unhandled error while processing /ask request")
        raise HTTPException(status_code=500, detail="Internal error while generating explanation.")