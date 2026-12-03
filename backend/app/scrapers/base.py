from abc import ABC, abstractmethod

from playwright.async_api import Browser

from app.models import BookOffer


class BookStoreScraper(ABC):
    name: str

    @staticmethod
    def _is_relevant(title: str, query: str) -> bool:
        if not title:
            return False
        title_lower = title.lower()
        query_words = query.lower().split()
        return all(word in title_lower for word in query_words)

    @abstractmethod
    async def search(self, query: str, browser: Browser) -> list[BookOffer]:
        pass
