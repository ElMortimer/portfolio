from urllib.parse import quote

from playwright.async_api import Browser

from app.models import BookOffer
from app.scrapers.base import BookStoreScraper

EXTRACT_JS = """
() => {
  const cards = document.querySelectorAll('prod-list-box, prod-grid-box');

  return Array.from(cards).map(card => {
    const titleEl = card.querySelector('h5.md-title');
    const authorEl = card.querySelector('div.subtitlu-produs a[href*="/autor/"]');
    const priceEl = card.querySelector('span.suma');
    const stockEl = card.querySelector('.productStock');
    const linkEl = card.querySelector('a.select-item-event');

    let stockStatus = 'unknown';
    if (stockEl) {
      const cls = [...stockEl.classList];
      stockStatus = cls.find(c => ['in-stoc', 'limitat', 'indisponibil'].includes(c)) || 'unknown';
    }

    return {
      title: titleEl?.innerText.trim() || null,
      author: authorEl?.innerText.trim() || null,
      price: priceEl ? parseFloat(priceEl.getAttribute('content')) : null,
      stock_status: stockStatus,
      url: linkEl?.href || null
    };
  });
}
"""


class CarturestiScraper(BookStoreScraper):
    name = "carturesti"

    async def search(self, query: str, browser: Browser) -> list[BookOffer]:
        offers: list[BookOffer] = []

        page = await browser.new_page(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        )
        # diagnostic: ce cereri de date face pagina si care esueaza
        api_calls: list[str] = []
        problems: list[str] = []
        console_errors: list[str] = []

        def _on_response(r):
            line = f"{r.status} {r.url[:110]}"
            if r.request.resource_type in ("xhr", "fetch") and len(api_calls) < 15:
                api_calls.append(line)
            if r.status >= 400 and len(problems) < 10:
                problems.append(f"{r.request.resource_type} {line}")

        page.on("response", _on_response)
        page.on("requestfailed", lambda r: problems.append(f"FAILED {r.failure} {r.url[:110]}") if len(problems) < 10 else None)
        page.on("console", lambda m: console_errors.append(m.text[:160]) if m.type == "error" and len(console_errors) < 5 else None)

        try:
            url = f"https://carturesti.ro/product/search/{quote(query)}"
            await page.goto(url, wait_until="networkidle")

            try:
                # state="attached": primul h5.md-title din pagina poate fi intr-un element
                # ascuns (slider, meniu), iar asteptarea "visible" ar expira degeaba.
                # Tintim titlurile din cardurile de produs, cele din care extragem date.
                await page.wait_for_selector(
                    "prod-list-box h5.md-title, prod-grid-box h5.md-title",
                    state="attached",
                    timeout=20000,
                )
            except Exception:
                title = await page.title()
                try:
                    boxes = await page.locator("prod-list-box, prod-grid-box").count()
                    body = " ".join((await page.inner_text("body")).split())
                except Exception:
                    boxes, body = -1, ""
                print(f"[carturesti] niciun rezultat. URL={page.url} TITLE={title!r} carduri={boxes}")
                print(f"[carturesti] TEXT[:400]={body[:400]!r}")
                print(f"[carturesti] XHR/fetch: {api_calls}")
                print(f"[carturesti] probleme (>=400/esuate): {problems}")
                print(f"[carturesti] erori consola: {console_errors}")
                return offers

            raw_items = await page.evaluate(EXTRACT_JS)
        finally:
            await page.close()

        for item in raw_items:
            if not item.get("title"):
                continue
            if not self._is_relevant(item["title"], query):
                continue
            if item.get("url") and "/carte/" not in item["url"]:
                continue

            offers.append(BookOffer(
                store=self.name,
                title=item["title"],
                author=item.get("author"),
                price=item.get("price"),
                currency="RON",
                available=item.get("stock_status") in ("in-stoc", "limitat"),
                url=item.get("url"),
            ))

        offers.sort(key=lambda o: (o.price is None, o.price))
        return offers
