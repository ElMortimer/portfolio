import asyncio
import os
import time
import traceback
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware

from app.search import SCRAPERS, search_all_stores

app = FastAPI(title="Book Finder")

# ALLOWED_ORIGINS: lista separata prin virgula, ex. "https://domeniu.ro,https://www.domeniu.ro".
# Implicit "*" (util in dezvoltare); in productie seteaz-o la domeniul frontend-ului.
_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

# --- cache: aceeasi cautare nu mai loveste magazinele CACHE_TTL secunde ---
CACHE_TTL = 600
CACHE_TTL_PARTIAL = 60   # rezultate la care lipseste cel putin un magazin
CACHE_MAX = 200
_cache: dict[str, tuple[float, list]] = {}

# --- rate limit per IP, doar pentru cautarile care nu sunt in cache ---
RATE_LIMIT = 6        # cereri
RATE_WINDOW = 60      # secunde
_hits: dict[str, deque] = defaultdict(deque)

# o singura cautare la un moment dat: un singur Chromium, trafic mic spre magazine
_search_slot = asyncio.Semaphore(1)


def _client_ip(request: Request) -> str:
    # in spatele tunelului Cloudflare, IP-ul real al vizitatorului e in acest header
    return request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )


def _rate_ok(ip: str) -> bool:
    now = time.monotonic()
    hits = _hits[ip]
    while hits and now - hits[0] > RATE_WINDOW:
        hits.popleft()
    if len(hits) >= RATE_LIMIT:
        return False
    hits.append(now)
    if len(_hits) > 1000:
        for key in [k for k, v in _hits.items() if not v]:
            del _hits[key]
    return True


def _cache_get(key: str):
    entry = _cache.get(key)
    if entry and time.monotonic() < entry[0]:
        return entry[1]
    _cache.pop(key, None)
    return None


def _cache_put(key: str, results: list, ttl: int) -> None:
    if len(_cache) >= CACHE_MAX:
        _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
    _cache[key] = (time.monotonic() + ttl, results)


@app.get("/")
async def root():
    return {"message": "Book Finder API is running!"}


@app.get("/api/search")
async def search_books(request: Request, q: str = Query(..., min_length=2)):
    key = q.strip().lower()

    cached = _cache_get(key)
    if cached is not None:
        return {"query": q, "count": len(cached), "results": cached, "cached": True}

    if not _rate_ok(_client_ip(request)):
        raise HTTPException(status_code=429, detail="Prea multe cautari, incearca peste un minut.")

    async with _search_slot:
        # alta cerere identica a putut termina cat am asteptat la coada
        cached = _cache_get(key)
        if cached is not None:
            return {"query": q, "count": len(cached), "results": cached, "cached": True}

        try:
            results = await search_all_stores(q)
        except Exception:
            print(f"[EROARE CRITICĂ LA CĂUTARE pentru '{q}']")
            traceback.print_exc()
            return {"query": q, "count": 0, "results": []}

    # nu punem in cache rezultatele goale: pot veni dintr-un blocaj trecator al unui magazin
    if results:
        # daca lipseste un magazin (lent sau blocat temporar), pastram rezultatul doar scurt
        all_stores_present = {r.store for r in results} >= {s.name for s in SCRAPERS}
        _cache_put(key, results, CACHE_TTL if all_stores_present else CACHE_TTL_PARTIAL)

    return {"query": q, "count": len(results), "results": results}
