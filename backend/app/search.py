import asyncio
import re
import sys
import time
import unicodedata

from playwright.async_api import async_playwright

from app.models import BookOffer
from app.scrapers.carturesti import CarturestiScraper
from app.scrapers.elefant import ElefantScraper


def _print_warn(message: str) -> None:
    text = str(message)
    try:
        print(text)
    except UnicodeEncodeError:
        sys.stdout.buffer.write((text + "\n").encode("utf-8", errors="replace"))


SCRAPERS = [
    CarturestiScraper(),
    ElefantScraper(),
]


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text)
    text = text.encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"[^a-z0-9\s]", "", text.lower())
    return re.sub(r"\s+", " ", text).strip()


def _sort_key(offer: BookOffer, query: str):
    exact_match = _normalize(offer.title) == _normalize(query)
    return (
        not exact_match,
        offer.price is None,
        offer.price,
    )


def _dedupe(offers: list[BookOffer]) -> list[BookOffer]:
    seen: dict[tuple[str, str], BookOffer] = {}
    for offer in offers:
        key = (offer.store, offer.url)
        seen[key] = offer
    return list(seen.values())


async def _run_scraper(scraper, query: str, browser) -> list[BookOffer]:
    """Ruleaza un scraper, cu o reincercare doar daca a aruncat exceptie
    (timeout de retea etc.), si logheaza rezultatul si durata."""
    started = time.monotonic()
    for attempt in (1, 2):
        try:
            offers = await scraper.search(query, browser)
            _print_warn(
                f"[search] {scraper.name}: {len(offers)} rezultate "
                f"in {time.monotonic() - started:.1f}s (incercarea {attempt})"
            )
            return offers
        except Exception as e:
            _print_warn(f"[search] {scraper.name}: incercarea {attempt} a esuat: {e!r}")
            if attempt == 2:
                raise


async def search_all_stores(query: str) -> list[BookOffer]:
    all_offers: list[BookOffer] = []

    # un singur browser Chromium, partajat între toate scraperele —
    # important pe hosting cu memorie limitată (ex. Render free tier),
    # unde mai multe instanțe Chromium simultan pot epuiza RAM-ul.
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            # --no-sandbox: necesar în containere restrictive (Render, Heroku,
            # GitHub Actions etc.) unde Chromium nu are capabilitățile de
            # kernel (user namespaces) pentru propriul sandbox și refuză să
            # pornească deloc fără acest flag.
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        try:
            results_per_store = await asyncio.gather(
                *[_run_scraper(scraper, query, browser) for scraper in SCRAPERS],
                return_exceptions=True,
            )
        finally:
            await browser.close()

    for store_result in results_per_store:
        if isinstance(store_result, Exception):
            _print_warn(f"[WARN] A scraper failed: {store_result}")
            continue
        all_offers.extend(store_result)

    all_offers = _dedupe(all_offers)
    all_offers.sort(key=lambda o: _sort_key(o, query))
    return all_offers
