import { getBestSellers, searchAppleBooks } from "./appleBooks";
import type { SearchBook } from "./bookSearch";

export type AuthorBook = SearchBook & {
  ratingsCount?: number;
  chartRank?: number;
};

export type AuthorProfile = {
  name: string;
  biography?: string;
  portrait?: string;
  birthDate?: string;
  deathDate?: string;
  sourceUrl?: string;
};

export type AuthorCatalog = {
  books: AuthorBook[];
  unavailable: boolean;
};

const GOOGLE = "https://www.googleapis.com/books/v1/volumes";
const API_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;

type Volume = {
  id?: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    language?: string;
    categories?: string[];
    publishedDate?: string;
    description?: string;
    ratingsCount?: number;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { smallThumbnail?: string; thumbnail?: string; medium?: string; large?: string; extraLarge?: string };
  };
};

type AppleItem = {
  id?: string | number;
  title?: string;
  author?: string;
  genres?: string[];
  genre?: string;
  language?: string;
  releaseDate?: string;
  cover?: string;
  originalCover?: string;
  isbn?: string;
  description?: string;
  rank?: number;
};

export function normalizeAuthor(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]/g, "");
}

export function splitAuthors(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  const names = values.flatMap(name => name.split(/\s*(?:&|;|,|\bet\b|\band\b)\s*/i))
    .map(name => name.trim()).filter(Boolean);
  return names.filter((name, index) => names.findIndex(other => normalizeAuthor(other) === normalizeAuthor(name)) === index);
}

export function authorUrl(name: string) {
  return `/author/${encodeURIComponent(name.trim())}`;
}

export function belongsToAuthor(name: string, authors: string[]) {
  const expected = normalizeAuthor(name);
  return Boolean(expected && splitAuthors(authors).some(author => normalizeAuthor(author) === expected));
}

function workKey(title: string) {
  return normalizeAuthor(title.replace(/\s*\((?:enhanced edition|édition enrichie|edition numerique|édition numérique|e-?book)\)\s*$/i, ""));
}

function safeCovers(...urls: (string | undefined)[]) {
  return [...new Set(urls.filter((url): url is string => Boolean(url && /^https?:\/\//i.test(url)))
    .map(url => url.replace(/^http:/i, "https:")))];
}

function fromGoogle(volume: Volume, author: string): AuthorBook | null {
  const info = volume.volumeInfo;
  if (!volume.id || !info?.title || info.language !== "fr" || !belongsToAuthor(author, info.authors ?? [])) return null;
  const identifiers = info.industryIdentifiers ?? [];
  const image = info.imageLinks;
  return {
    id: volume.id,
    source: "google",
    title: info.title,
    authors: info.authors ?? [],
    covers: safeCovers(image?.extraLarge, image?.large, image?.medium, image?.thumbnail, image?.smallThumbnail),
    genre: info.categories?.join(" · "),
    date: info.publishedDate,
    description: info.description,
    ratingsCount: info.ratingsCount,
    isbn: identifiers.find(item => item.type === "ISBN_13")?.identifier
      ?? identifiers.find(item => item.type === "ISBN_10")?.identifier,
    isbnValues: identifiers.filter(item => /^ISBN_/.test(item.type)).map(item => item.identifier),
    frenchConfirmed: true,
  };
}

function fromApple(item: AppleItem, author: string, inChart = false): AuthorBook | null {
  if (item.id === undefined || !item.title || !item.author || !belongsToAuthor(author, [item.author])) return null;
  const language = item.language?.trim();
  const french = Boolean(language && /^(?:fr(?:[-_].*)?|fra|french|français)$/i.test(language));
  if (language && !french) return null;
  const original = item.cover || item.originalCover;
  const hd = original?.replace(/\/(\d+)x(\d+)(?:bb)?\.(jpe?g|png)$/i,
    (match, width, _height, ext) => Number(width) < 400 ? `/600x900bb.${ext}` : match);
  return {
    id: String(item.id),
    source: "apple",
    title: item.title,
    authors: splitAuthors(item.author),
    covers: safeCovers(hd, item.cover, item.originalCover),
    genre: item.genre || item.genres?.join(" · "),
    date: item.releaseDate,
    description: item.description,
    isbn: item.isbn,
    frenchConfirmed: french,
    chartRank: inChart && item.rank && item.rank > 0 ? item.rank : undefined,
  };
}

async function timed<T>(run: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, timeout = 6500): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  let onAbort: (() => void) | undefined;
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timer = setTimeout(abort, timeout);
  try {
    return await Promise.race([
      Promise.resolve().then(() => run(controller.signal)),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new DOMException("Chargement interrompu", "AbortError"));
        controller.signal.addEventListener("abort", onAbort, { once: true });
        if (controller.signal.aborted) onAbort();
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

async function googleList(name: string, query: string, order: "newest" | "relevance", signal: AbortSignal, start = 0) {
  return timed(async requestSignal => {
    const params = new URLSearchParams({
      q: query, langRestrict: "fr", printType: "books",
      orderBy: order, maxResults: "40", startIndex: String(start),
    });
    if (API_KEY) params.set("key", API_KEY);
    const res = await fetch(`${GOOGLE}?${params}`, { signal: requestSignal });
    if (!res.ok) throw new Error(`Google Books HTTP ${res.status}`);
    const data = await res.json() as { items?: Volume[]; totalItems?: number };
    const items = data.items ?? [];
    return {
      books: items.map(item => fromGoogle(item, name)).filter((item): item is AuthorBook => item !== null),
      hasMore: items.length === 40 && (data.totalItems ?? Infinity) > start + items.length,
    };
  }, signal);
}

export function dateValue(date?: string) {
  if (!date || !/^\d{4}(?:-\d{2})?(?:-\d{2})?/.test(date)) return 0;
  const value = Date.parse(date.length === 4 ? date + "-01-01" : date.length === 7 ? date + "-01" : date);
  return Number.isFinite(value) ? value : 0;
}

export function popularityScore(book: AuthorBook) {
  return (book.chartRank ? 1000 - Math.min(book.chartRank, 100) : 0)
    + Math.log10(1 + Math.max(0, book.ratingsCount ?? 0)) * 30;
}

function deduplicate(books: AuthorBook[]) {
  const works = new Map<string, AuthorBook>();
  for (const book of books) {
    const key = workKey(book.title);
    const previous = works.get(key);
    if (!previous) { works.set(key, book); continue; }
    // Garder le lien Google quand il existe, mais compléter ses informations
    // avec les autres éditions. Un rang Apple est conservé comme signal réel.
    const preferred = previous.frenchConfirmed !== book.frenchConfirmed
      ? (book.frenchConfirmed ? book : previous)
      : previous.source !== book.source
        ? (book.source === "google" ? book : previous)
        : ((book.covers.length > 0 ? 1 : 0) > (previous.covers.length > 0 ? 1 : 0) ? book : previous);
    const other = preferred === book ? previous : book;
    works.set(key, {
      ...preferred,
      covers: [...new Set([...preferred.covers, ...other.covers])],
      date: preferred.date || other.date,
      genre: preferred.genre || other.genre,
      ratingsCount: Math.max(previous.ratingsCount ?? 0, book.ratingsCount ?? 0),
      chartRank: previous.chartRank && book.chartRank ? Math.min(previous.chartRank, book.chartRank)
        : previous.chartRank ?? book.chartRank,
    });
  }
  return [...works.values()];
}

const catalogCache = new Map<string, { expires: number; data: AuthorCatalog }>();
const profileCache = new Map<string, { expires: number; data: AuthorProfile | null }>();

export async function fetchAuthorCatalog(name: string, signal: AbortSignal): Promise<AuthorCatalog> {
  const cacheKey = normalizeAuthor(name);
  if (!cacheKey || signal.aborted) throw new DOMException("Chargement interrompu", "AbortError");
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.data;

  const q = `inauthor:"${name.replace(/"/g, " ").trim()}"`;
  const [relevant, newest, apple, chart] = await Promise.allSettled([
    googleList(name, q, "relevance", signal),
    googleList(name, q, "newest", signal),
    timed(() => searchAppleBooks(name), signal, 5000),
    timed(() => getBestSellers(50), signal, 5000),
  ]);
  if (signal.aborted) throw new DOMException("Chargement interrompu", "AbortError");

  let google = [
    ...(relevant.status === "fulfilled" ? relevant.value.books : []),
    ...(newest.status === "fulfilled" ? newest.value.books : []),
  ];
  const googleAvailable = relevant.status === "fulfilled" || newest.status === "fulfilled";
  // Certains catalogues répondent mal à inauthor : faire une recherche libre,
  // puis vérifier le nom complet de l'auteur localement.
  if (!google.length && googleAvailable) {
    try {
      const fallback = await googleList(name, name, "relevance", signal);
      google = fallback.books;
    } catch { /* Apple peut toujours fournir des résultats. */ }
  } else if (relevant.status === "fulfilled" && relevant.value.hasMore) {
    try {
      const more = await googleList(name, q, "relevance", signal, 40);
      google.push(...more.books);
    } catch { /* La première page reste utilisable. */ }
  }
  if (signal.aborted) throw new DOMException("Chargement interrompu", "AbortError");

  const appleBooks = apple.status === "fulfilled"
    ? (apple.value as AppleItem[]).map(item => fromApple(item, name)).filter((item): item is AuthorBook => item !== null)
    : [];
  const ranked = chart.status === "fulfilled"
    ? (chart.value as AppleItem[]).map((item, index) => fromApple({ ...item, rank: item.rank ?? index + 1 }, name, true))
      .filter((item): item is AuthorBook => item !== null)
    : [];
  const books = deduplicate([...google, ...appleBooks, ...ranked]);
  const data = { books, unavailable: !books.length && !googleAvailable && apple.status === "rejected" };
  if (!data.unavailable) {
    if (catalogCache.size >= 24) catalogCache.delete(catalogCache.keys().next().value!);
    catalogCache.set(cacheKey, { data, expires: Date.now() + 180_000 });
  }
  return data;
}

export async function fetchAuthorProfile(name: string, signal: AbortSignal): Promise<AuthorProfile | null> {
  const key = normalizeAuthor(name);
  const cached = profileCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.data;
  try {
    const data = await timed(async requestSignal => {
      const res = await fetch(`/api/author-profile?name=${encodeURIComponent(name)}`, { signal: requestSignal });
      if (!res.ok) return null;
      const body = await res.json() as { profile?: AuthorProfile | null };
      const profile = body.profile;
      return profile && typeof profile.name === "string" && normalizeAuthor(profile.name) === key ? profile : null;
    }, signal, 8500);
    if (signal.aborted) throw new DOMException("Chargement interrompu", "AbortError");
    if (profileCache.size >= 24) profileCache.delete(profileCache.keys().next().value!);
    profileCache.set(key, { data, expires: Date.now() + 300_000 });
    return data;
  } catch (error) {
    if (signal.aborted) throw error;
    return null;
  }
}
