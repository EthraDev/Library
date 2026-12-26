import { searchAppleBooks } from "./appleBooks";

export type SearchType = "all" | "title" | "author" | "isbn";
export type SearchBook = {
  id: string;
  source: "google" | "apple";
  title: string;
  authors: string[];
  covers: string[];
  genre?: string;
  date?: string;
  description?: string;
  isbn?: string;
  isbnValues?: string[];
  frenchConfirmed: boolean;
};

export type SearchResponse = {
  books: SearchBook[];
  source: "google" | "apple";
  hasNext: boolean;
};

type GoogleVolume = {
  id?: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    language?: string;
    categories?: string[];
    publishedDate?: string;
    description?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { smallThumbnail?: string; thumbnail?: string; medium?: string; large?: string; extraLarge?: string };
  };
};

type AppleResult = {
  id?: string | number;
  title?: string;
  author?: string;
  genre?: string;
  genres?: string[];
  cover?: string;
  originalCover?: string;
  description?: string;
  releaseDate?: string;
  isbn?: string;
  language?: string;
};

const API = "https://www.googleapis.com/books/v1/volumes";
const API_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;
export const SEARCH_PAGE_SIZE = 15;

export function parseSearchType(value?: string | null): SearchType {
  return value === "title" || value === "author" || value === "isbn" ? value : "all";
}

export function searchUrl(query: string, type: SearchType = "all", page = 1) {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (type !== "all") params.set("type", type);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/search?${search}` : "/search";
}

export function normalizedIsbn(value: string) {
  const isbn = value.replace(/^ISBN(?:-?1[03])?\s*:?\s*/i, "").replace(/[-\s]/g, "").toUpperCase();
  return /^(?:\d{13}|\d{9}[\dX])$/.test(isbn) ? isbn : "";
}

function equivalentIsbn(value: string) {
  const isbn = normalizedIsbn(value);
  if (isbn.length !== 10) return isbn;
  const prefix = "978" + isbn.slice(0, 9);
  const sum = [...prefix].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return prefix + ((10 - sum % 10) % 10);
}

export function searchValidation(query: string, type: SearchType): string | null {
  if (type === "isbn" && query.trim() && !normalizedIsbn(query)) return "Saisis un ISBN de 10 ou 13 caractères.";
  if (query.trim().length < 2) return "Saisis au moins deux caractères.";
  return null;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function safeCover(url?: string) {
  return url && /^https?:\/\//i.test(url) ? url.replace(/^http:/i, "https:") : undefined;
}

function covers(...urls: (string | undefined)[]) {
  return [...new Set(urls.map(safeCover).filter((value): value is string => Boolean(value)))];
}

function appleHD(url?: string) {
  const safe = safeCover(url);
  if (!safe || !/mzstatic\.com\//i.test(safe)) return safe;
  return safe.replace(/\/([0-9]+)x([0-9]+)(?:bb)?\.(jpe?g|png)$/i,
    (match, width, _height, extension) => Number(width) < 400 ? `/600x900bb.${extension}` : match);
}

function fromGoogle(volume: GoogleVolume): SearchBook | null {
  const info = volume.volumeInfo;
  if (!volume.id || !info?.title || info.language !== "fr") return null;
  const identifiers = info.industryIdentifiers ?? [];
  const isbn = identifiers.find(item => item.type === "ISBN_13")?.identifier
    || identifiers.find(item => item.type === "ISBN_10")?.identifier;
  const image = info.imageLinks;
  return {
    id: volume.id,
    source: "google",
    title: info.title,
    authors: info.authors ?? [],
    covers: covers(image?.extraLarge, image?.large, image?.medium, image?.thumbnail, image?.smallThumbnail),
    genre: info.categories?.join(" · "),
    date: info.publishedDate,
    description: info.description,
    isbn,
    isbnValues: identifiers.filter(item => item.type === "ISBN_10" || item.type === "ISBN_13").map(item => item.identifier),
    frenchConfirmed: true,
  };
}

function fromApple(item: AppleResult): SearchBook | null {
  if (item.id === undefined || !item.title || !item.author) return null;
  const language = item.language?.trim();
  const french = Boolean(language && /^(?:fr(?:[-_].*)?|fra|french|français)$/i.test(language));
  // Les langues explicitement étrangères sont exclues.
  if (language && !french) return null;
  return {
    id: String(item.id),
    source: "apple",
    title: item.title,
    authors: [item.author],
    covers: covers(appleHD(item.cover || item.originalCover), item.cover, item.originalCover),
    genre: item.genre || item.genres?.join(" · "),
    description: item.description,
    date: item.releaseDate,
    isbn: item.isbn,
    frenchConfirmed: french,
  };
}

export function getBookLink(book: SearchBook) {
  if (book.source === "google") {
    return { to: `/book/${encodeURIComponent(book.id)}` };
  }

  const author = book.authors.join(", ");
  const params = new URLSearchParams({ title: book.title, author });
  if (book.covers[0]) params.set("cover", book.covers[0]);
  if (book.genre) params.set("genre", book.genre);
  if (book.isbn) params.set("isbn", book.isbn);

  // Même route de secours que la Home et Découvrir : le livre reste
  // cliquable même si son identifiant n'existe pas dans Google Books.
  return {
    to: `/book/source-${encodeURIComponent(book.id)}?${params}`,
    state: {
      sourceBook: {
        id: book.id, title: book.title, author,
        cover: book.covers[0], originalCover: book.covers[1],
        genre: book.genre, description: book.description, isbn: book.isbn,
      },
    },
  };
}

const STOP_WORDS = new Set(["le", "la", "les", "de", "du", "des", "un", "une", "the", "of", "a", "l", "d"]);

function searchWords(value: string) {
  return normalize(value).split(" ").filter(Boolean);
}

// Les mots saisis peuvent être incomplets : "Si" correspond à "Siècle".
// La comparaison est insensible aux accents, à la casse et à la ponctuation.
function wordsMatch(value: string, query: string, ignoreStopWords = false) {
  const available = searchWords(value);
  const all = searchWords(query);
  const important = ignoreStopWords ? all.filter(word => !STOP_WORDS.has(word)) : all;
  const wanted = important.length ? important : all;
  return wanted.length > 0 && wanted.every(word =>
    available.some(candidate => candidate.startsWith(word))
  );
}

function matches(book: SearchBook, query: string, type: SearchType) {
  const isbn = normalizedIsbn(query);
  if (type === "isbn" || isbn) {
    const values = [...(book.isbnValues ?? []), ...(book.isbn ? [book.isbn] : [])];
    return Boolean(isbn && values.some(value => equivalentIsbn(value) === equivalentIsbn(isbn)));
  }

  const title = normalize(book.title);
  const author = normalize(book.authors.join(" "));
  const haystack = type === "title" ? title : type === "author" ? author : `${title} ${author}`;
  return wordsMatch(haystack, query, true);
}

// Essaie toutes les coupures entre titre et auteur, sans exiger leur nom complet.
// Exemple : "Plein Ciel Si" -> titre "Plein Ciel", auteur "Si".
function combinedScore(book: SearchBook, query: string) {
  const words = searchWords(query);
  const title = normalize(book.title);
  const author = normalize(book.authors.join(" "));
  let best = 0;

  for (let split = 1; split < words.length; split++) {
    const titlePart = words.slice(0, split).join(" ");
    const authorPart = words.slice(split).join(" ");
    if (wordsMatch(title, titlePart) && wordsMatch(author, authorPart)) {
      best = Math.max(best, (title === titlePart ? 250 : title.startsWith(titlePart) ? 205 : 145)
        + (author === authorPart ? 35 : author.startsWith(authorPart) ? 20 : 10));
    }
  }

  return best;
}

function relevance(book: SearchBook, query: string, type: SearchType) {
  const q = normalize(query);
  const title = normalize(book.title);
  const author = normalize(book.authors.join(" "));
  const titleScore = type === "author" ? 0
    : title === q ? 400 : title.startsWith(q) ? 180 : title.includes(q) ? 35 : 0;
  const authorScore = type === "title" ? 0
    : author === q ? 380 : author.startsWith(q) ? 175 : author.includes(q) ? 24 : 0;
  const mixedScore = type === "all" ? combinedScore(book, query) : 0;
  return Math.max(titleScore, authorScore, mixedScore)
    + (book.covers.length ? 6 : 0) + (book.frenchConfirmed ? 3 : 0);
}

function hasDirectMatch(books: SearchBook[], query: string, type: SearchType) {
  const q = normalize(query);
  return books.some(book => {
    const title = normalize(book.title);
    const author = normalize(book.authors.join(" "));
    return (type !== "author" && title.startsWith(q))
      || (type !== "title" && author.startsWith(q))
      || (type === "all" && combinedScore(book, query) >= 205);
  });
}

// Google et Apple peuvent ignorer une requête qui contient un nom d'auteur
// incomplet. On recherche alors le début (le titre présumé) et on filtre les
// réponses sur la saisie ENTIÈRE. Maximum trois requêtes supplémentaires.
function titlePrefixes(query: string, type: SearchType) {
  if (type !== "all" || normalizedIsbn(query)) return [];
  const words = query.replace(/"/g, " ").split(/\s+/).filter(word => normalize(word));
  const prefixes: string[] = [];
  for (let removed = 1; removed <= 3 && removed < words.length; removed++) {
    prefixes.push(words.slice(0, -removed).join(" "));
  }
  return prefixes;
}

function deduplicate(books: SearchBook[]) {
  const seen = new Set<string>();
  return books.filter(book => {
    const key = `${normalize(book.title)}:${normalize(book.authors.join(" "))}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function googleQuery(query: string, type: SearchType) {
  const isbn = normalizedIsbn(query);
  if (isbn) return `isbn:${isbn}`;
  const term = query.replace(/"/g, " ").trim();
  if (type === "title") return `intitle:"${term}"`;
  if (type === "author") return `inauthor:"${term}"`;
  return term;
}

async function timed<T>(run: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, timeout = 6500): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timer = window.setTimeout(abort, timeout);
  let onAbort: (() => void) | undefined;

  try {
    return await Promise.race([
      Promise.resolve().then(() => run(controller.signal)),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new DOMException("Recherche interrompue", "AbortError"));
        controller.signal.addEventListener("abort", onAbort, { once: true });
        if (controller.signal.aborted) onAbort();
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

const cache = new Map<string, { expires: number; result: SearchResponse }>();
const CACHE_MS = 90_000;

function saveCache(key: string, result: SearchResponse) {
  if (cache.size >= 45) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { expires: Date.now() + CACHE_MS, result });
}

async function fetchGoogle(query: string, start: number, limit: number, signal: AbortSignal) {
  return timed(async requestSignal => {
    const params = new URLSearchParams({
      q: query,
      langRestrict: "fr",
      printType: "books",
      orderBy: "relevance",
      startIndex: String(start),
      maxResults: String(limit),
    });
    if (API_KEY) params.set("key", API_KEY);
    const response = await fetch(`${API}?${params}`, { signal: requestSignal });
    if (!response.ok) throw new Error(`Google Books HTTP ${response.status}`);
    return await response.json() as { items?: GoogleVolume[]; totalItems?: number };
  }, signal);
}

function rankBooks(books: SearchBook[], query: string, type: SearchType) {
  const isbn = normalizedIsbn(query);
  return deduplicate(books.filter(book =>
    isbn && book.source === "google" && !book.isbn ? true : matches(book, query, type)
  ).sort((a, b) => relevance(b, query, type) - relevance(a, query, type)));
}

function googleBooks(items: GoogleVolume[]) {
  return items.map(fromGoogle).filter((book): book is SearchBook => book !== null);
}

function appleBooks(items: AppleResult[]) {
  return items.map(fromApple).filter((book): book is SearchBook => book !== null);
}

function pagedPool(pool: SearchResponse, start: number, limit: number): SearchResponse {
  return {
    books: pool.books.slice(start, start + limit),
    source: pool.source,
    hasNext: pool.books.length > start + limit,
  };
}

export async function searchBooks(
  rawQuery: string,
  { type = "all", page = 1, pageSize = SEARCH_PAGE_SIZE, signal }: {
    type?: SearchType;
    page?: number;
    pageSize?: number;
    signal: AbortSignal;
  }
): Promise<SearchResponse> {
  const query = rawQuery.trim();
  const validation = searchValidation(query, type);
  if (validation) throw new Error(validation);
  if (signal.aborted) throw new DOMException("Recherche interrompue", "AbortError");

  const limit = Math.max(1, Math.min(40, pageSize));
  const start = (Math.max(1, page) - 1) * limit;
  const key = JSON.stringify([normalize(query), type, page, limit]);
  const poolKey = JSON.stringify([normalize(query), type, "expanded"]);
  const pool = cache.get(poolKey);
  if (pool && pool.expires > Date.now()) return pagedPool(pool.result, start, limit);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.result;
  if (cached) cache.delete(key);

  const prefixes = titlePrefixes(query, type);
  const isbn = normalizedIsbn(query);
  let googleFailed = false;
  let googleResult: SearchResponse | undefined;

  const ensureActive = () => {
    if (signal.aborted) throw new DOMException("Recherche interrompue", "AbortError");
  };

  const returnPool = (books: SearchBook[], source: SearchResponse["source"]) => {
    const expanded: SearchResponse = { books, source, hasNext: false };
    saveCache(poolKey, expanded);
    return pagedPool(expanded, start, limit);
  };

  try {
    const data = await fetchGoogle(googleQuery(query, type), start, limit, signal);
    ensureActive();
    const raw = data.items ?? [];
    const books = rankBooks(googleBooks(raw), query, type);
    googleResult = {
      books,
      source: "google",
      // totalItems est parfois approximatif : ne pas annoncer un total exact.
      hasNext: raw.length === limit && (data.totalItems ?? Infinity) > start + raw.length,
    };

    // Le moteur a déjà identifié un titre/auteur : pas d'appel supplémentaire.
    if (isbn || type === "isbn" || (books.length && (!prefixes.length || hasDirectMatch(books, query, type)))) {
      saveCache(key, googleResult);
      return googleResult;
    }

    // Sur une recherche mixte, même si la requête entière ne trouve rien,
    // les titres peuvent exister dans le catalogue. Le filtrage local vérifie
    // ensuite TOUS les mots (titre et auteur), en français.
    if (prefixes.length && (page === 1 || !books.length)) {
      const responses = await Promise.allSettled(prefixes.map(prefix =>
        fetchGoogle(googleQuery(prefix, "title"), 0, 40, signal)
      ));
      ensureActive();
      const expanded = rankBooks([
        ...books,
        ...responses.flatMap(response => response.status === "fulfilled"
          ? googleBooks(response.value.items ?? []) : []),
      ], query, type);

      if (expanded.length > books.length || (expanded.length && hasDirectMatch(expanded, query, type))) {
        return returnPool(expanded, "google");
      }
    }

    if (books.length || page > 1) {
      saveCache(key, googleResult);
      return googleResult;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    googleFailed = true;
  }

  // Apple Books France est utilisé en secours. Pour une saisie titre + auteur,
  // on essaie également les titres présumés si la requête complète échoue.
  if (page === 1 && type !== "isbn" && !isbn) {
    try {
      const apple = await timed(() => searchAppleBooks(query), signal, 4500);
      ensureActive();
      let books = rankBooks(appleBooks(apple as AppleResult[]), query, type);

      if (prefixes.length && !hasDirectMatch(books, query, type)) {
        const responses = await Promise.allSettled(prefixes.map(prefix =>
          timed(() => searchAppleBooks(prefix), signal, 4500)
        ));
        ensureActive();
        books = rankBooks([
          ...books,
          ...responses.flatMap(response => response.status === "fulfilled"
            ? appleBooks(response.value as AppleResult[]) : []),
        ], query, type);
      }

      if (books.length) return returnPool(books, "apple");

      if (googleFailed) throw new Error("Recherche temporairement indisponible.");
    } catch (error) {
      if (signal.aborted || googleFailed) throw error;
    }
  }

  if (googleFailed) throw new Error("Recherche temporairement indisponible.");
  return googleResult ?? { books: [], source: "google", hasNext: false };
}
