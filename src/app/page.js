"use client";

import React, { useRef, useState } from "react";
import { Search, Book, ExternalLink, Loader2, Library, Info } from "lucide-react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://api.cana-alexandru-valentin.me";

const STORES = { elefant: "Elefant", carturesti: "Cărturești" };
const SUGGESTIONS = ["Dune", "Atomic Habits", "Harry Potter", "Copacii"];

// fără diacritice, litere mici, doar litere/cifre: pentru a compara titluri între librării
const normalize = (s) =>
  (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// cea mai ieftină ofertă în stoc pentru ACEEAȘI carte (titlul primului rezultat),
// doar dacă există cel puțin două oferte de comparat
function findBestIndex(results) {
  if (results.length < 2) return -1;
  const ref = normalize(results[0].title);
  const sameBook = results.filter((b) => normalize(b.title) === ref);
  if (sameBook.length < 2) return -1;

  let best = -1;
  results.forEach((b, i) => {
    if (normalize(b.title) !== ref || !b.available || b.price == null) return;
    if (best === -1 || b.price < results[best].price) best = i;
  });
  return best;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedTerm, setSearchedTerm] = useState("");
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const runSearch = async (raw) => {
    const term = raw.trim();
    if (!term) return;

    // o căutare nouă anulează cea în curs, ca un răspuns întârziat să nu o suprascrie
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setQuery(term);
    setSearchedTerm(term);
    setIsLoading(true);
    setHasSearched(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/search?q=${encodeURIComponent(term)}`,
        { signal: controller.signal }
      );

      if (response.status === 429) throw new Error("rate-limit");
      if (!response.ok) throw new Error("server");

      const data = await response.json();
      setResults(data.results ?? []);
    } catch (err) {
      if (err.name === "AbortError") return;
      setResults([]);
      setError(
        err.message === "rate-limit"
          ? "Prea multe căutări într-un timp scurt. Încearcă din nou peste un minut."
          : "Nu am putut căuta cărțile. Verifică conexiunea sau încearcă mai târziu."
      );
      console.error(err);
    } finally {
      if (abortRef.current === controller) setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  // click pe logo: înapoi la ecranul de start, fără nicio căutare
  const goHome = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setQuery("");
    setSearchedTerm("");
    setResults([]);
    setError(null);
    setHasSearched(false);
    setIsLoading(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const bestIndex = findBestIndex(results);
  const presentStores = new Set(results.map((r) => r.store));
  const missingStores = Object.keys(STORES).filter((s) => !presentStores.has(s));

  return (
    <div className="app-bg min-h-screen flex flex-col text-[#F4F0E6] font-sans selection:bg-[#D4AF37] selection:text-[#1A1816]">
      {/* Header */}
      <header className="border-b border-[#F4F0E6]/10 px-4 sm:px-8 py-5 flex items-center justify-between sticky top-0 bg-[#1A1816]/90 backdrop-blur z-10">
        <h1 className="m-0">
          <button
            type="button"
            onClick={goHome}
            aria-label="Librarium, înapoi la început"
            className="group flex items-center gap-3 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4AF37]"
          >
            <Library className="w-6 h-6 text-[#D4AF37] transition-transform duration-300 group-hover:-rotate-12" />
            <span className="text-xl font-bold tracking-[0.25em] uppercase transition-colors group-hover:text-[#D4AF37]">
              Librarium
            </span>
          </button>
        </h1>
        <div className="text-xs font-medium tracking-[0.25em] text-[#F4F0E6]/50 uppercase hidden sm:block">
          Agregator de prețuri
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-16 md:pt-16 flex flex-col gap-10">
        {/* Search Section */}
        <section
          className={`flex flex-col items-center text-center transition-[padding] duration-700 ease-in-out ${
            hasSearched ? "pt-0" : "pt-[6vh]"
          }`}
        >
          {!hasSearched && (
            <div className="mb-10 space-y-6 animate-fade-up">
              <div className="flex items-center justify-center gap-4 text-[#D4AF37]/70">
                <span className="h-px w-14 bg-gradient-to-r from-transparent to-[#D4AF37]/60" />
                <Library className="w-5 h-5" />
                <span className="h-px w-14 bg-gradient-to-l from-transparent to-[#D4AF37]/60" />
              </div>
              <h2 className="font-serif text-4xl sm:text-5xl md:text-7xl leading-[1.08] text-gold-gradient">
                Găsește următoarea lectură
              </h2>
              <p className="text-[#F4F0E6]/65 max-w-xl mx-auto text-base sm:text-lg leading-relaxed">
                Compară prețurile și stocul aceleiași cărți la mai multe librării
                și află unde o iei cel mai ieftin.
              </p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="w-full max-w-2xl relative group shadow-[0_10px_40px_-18px_rgba(0,0,0,0.8)]"
          >
            <label htmlFor="q" className="sr-only">
              Caută o carte
            </label>
            <input
              id="q"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Titlul sau autorul cărții..."
              autoComplete="off"
              enterKeyHint="search"
              className="w-full bg-[#2A2623] text-[#F4F0E6] border border-[#F4F0E6]/15 rounded-none pl-14 pr-32 sm:pr-36 py-5 text-base sm:text-lg focus:outline-none focus:border-[#D4AF37]/60 focus:shadow-[0_0_0_4px_rgba(212,175,55,0.08)] transition-all placeholder:text-[#F4F0E6]/30"
            />
            <Search className="w-6 h-6 text-[#F4F0E6]/30 absolute left-5 top-1/2 -translate-y-1/2 group-focus-within:text-[#D4AF37] transition-colors pointer-events-none" />
            <button
              type="submit"
              disabled={isLoading || !query.trim()}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-[#D4AF37] text-[#1A1816] px-5 sm:px-6 py-2 font-bold tracking-widest uppercase text-sm hover:bg-[#F4F0E6] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#D4AF37]"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Caută"}
            </button>
          </form>

          {!hasSearched && (
            <div
              className="mt-6 flex flex-wrap items-center justify-center gap-2 animate-fade-up"
              style={{ animationDelay: "120ms" }}
            >
              <span className="text-xs tracking-widest uppercase text-[#F4F0E6]/35 mr-1">
                Încearcă
              </span>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => runSearch(s)}
                  className="px-3 py-1.5 text-sm border border-[#F4F0E6]/15 text-[#F4F0E6]/70 hover:border-[#D4AF37]/60 hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Results Section */}
        {error && (
          <div
            role="alert"
            className="text-red-300 text-center bg-red-400/10 border border-red-400/20 py-4 px-6 rounded-sm animate-fade-up"
          >
            {error}
          </div>
        )}

        {isLoading && (
          <div className="flex flex-col gap-3" aria-live="polite">
            <div className="flex items-center gap-3 text-sm text-[#F4F0E6]/55">
              <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
              Căutăm în librării… prima căutare poate dura până la 30 de secunde.
            </div>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="animate-pulse bg-[#2A2623]/50 border border-[#F4F0E6]/10 h-[92px]"
                style={{ animationDelay: `${i * 150}ms` }}
              />
            ))}
          </div>
        )}

        {hasSearched && !isLoading && !error && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1 animate-fade-up">
              <div className="text-sm font-medium tracking-widest text-[#F4F0E6]/50 uppercase">
                {results.length} {results.length === 1 ? "ofertă găsită" : "oferte găsite"}
                {searchedTerm && (
                  <span className="normal-case tracking-normal text-[#F4F0E6]/35">
                    {" "}pentru „{searchedTerm}”
                  </span>
                )}
              </div>
            </div>

            {results.length > 0 && missingStores.length > 0 && (
              <div className="flex items-start gap-3 text-sm text-[#F4F0E6]/60 bg-[#2A2623]/50 border border-[#F4F0E6]/10 px-4 py-3 animate-fade-up">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#D4AF37]/80" />
                <span>
                  Nu am primit oferte de la{" "}
                  {missingStores.map((s) => STORES[s]).join(" și ")}. Fie nu au
                  cartea, fie nu au răspuns la timp. Poți încerca din nou peste un minut.
                </span>
              </div>
            )}

            {results.length === 0 ? (
              <div className="text-center py-14 px-6 text-[#F4F0E6]/50 border border-[#F4F0E6]/10 border-dashed animate-fade-up">
                <p>Nu am găsit niciun exemplar în arhivă.</p>
                <p className="text-sm text-[#F4F0E6]/35 mt-2">
                  Încearcă titlul exact sau doar numele autorului.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {results.map((book, idx) => {
                  const isBest = idx === bestIndex;
                  return (
                    <div
                      key={`${book.store}-${book.url}-${idx}`}
                      style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
                      className={`animate-fade-up group relative bg-[#2A2623]/50 border hover:bg-[#2A2623] transition-colors flex flex-col sm:flex-row sm:items-center justify-between p-5 gap-4
                        ${
                          isBest
                            ? "border-[#D4AF37]/60 shadow-[0_0_24px_rgba(212,175,55,0.12)]"
                            : "border-[#F4F0E6]/10 hover:border-[#F4F0E6]/30"
                        }
                        ${!book.available ? "opacity-60 grayscale" : ""}`}
                    >
                      {isBest && (
                        <span className="absolute -top-2.5 left-5 bg-[#D4AF37] text-[#1A1816] text-[10px] font-bold tracking-widest uppercase px-2 py-0.5">
                          Cel mai bun preț
                        </span>
                      )}

                      {/* Book Info */}
                      <div className="flex gap-4 items-start sm:items-center flex-1 min-w-0">
                        <div className="hidden sm:flex w-10 h-14 bg-[#1A1816] border border-[#F4F0E6]/10 items-center justify-center shrink-0">
                          <Book className="w-5 h-5 text-[#F4F0E6]/30" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <h3 className="text-lg font-serif leading-snug text-[#F4F0E6] line-clamp-2">
                            {book.title}
                          </h3>
                          <div className="text-sm text-[#F4F0E6]/60 truncate mt-1">
                            {book.author || "Autor necunoscut"}
                          </div>
                        </div>
                      </div>

                      {/* Store & Price */}
                      <div className="flex items-center justify-between sm:justify-end gap-6 shrink-0 pt-4 sm:pt-0 border-t border-[#F4F0E6]/10 sm:border-0">
                        <div className="flex flex-col gap-1.5 sm:items-end">
                          <span className="text-[11px] tracking-widest uppercase text-[#F4F0E6]/55 border border-[#F4F0E6]/15 px-2 py-0.5">
                            {STORES[book.store] || book.store}
                          </span>
                          {book.available ? (
                            <span className="text-xs text-green-400/90 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-green-400/90"></span>
                              În stoc
                            </span>
                          ) : (
                            <span className="text-xs text-red-400/90 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-400/90"></span>
                              Indisponibil
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right min-w-[5.5rem]">
                            {book.price != null ? (
                              <div
                                className={`text-2xl font-serif leading-none ${
                                  isBest ? "text-[#D4AF37]" : "text-[#F4F0E6]"
                                }`}
                              >
                                {book.price.toFixed(2)}{" "}
                                <span className="text-sm font-sans text-[#F4F0E6]/50">
                                  {book.currency === "RON" ? "lei" : book.currency}
                                </span>
                              </div>
                            ) : (
                              <div className="text-sm text-[#F4F0E6]/50">Preț indisponibil</div>
                            )}
                          </div>

                          <a
                            href={book.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 px-3 py-2 text-sm border border-[#F4F0E6]/20 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors group-hover:bg-[#1A1816]"
                            title={`Vezi pe ${STORES[book.store] || book.store}`}
                          >
                            <span className="hidden md:inline">Vezi oferta</span>
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#F4F0E6]/10 px-4 sm:px-8 py-6 text-center text-xs text-[#F4F0E6]/35 leading-relaxed">
        Prețurile și stocurile sunt preluate automat de pe site-urile librăriilor și pot
        diferi. Verifică oferta pe site înainte de a cumpăra.
      </footer>
    </div>
  );
}
