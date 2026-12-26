import AuthorLinks from "../components/AuthorLinks";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import "../styles/BookDetails.css";
import { REVIEWS } from "../data/reviews";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { getBestSellers, searchAppleBooks } from "../services/appleBooks";

interface Book {
    id: string;
    source?: "home" | "google";
    volumeInfo: {
        title: string;
        subtitle?: string;
        authors?: string[];
        description?: string;
        publisher?: string;
        publishedDate?: string;
        pageCount?: number;
        averageRating?: number;
        ratingsCount?: number;
        categories?: string[];
        language?: string;
        imageLinks?: {
            thumbnail?: string;
            smallThumbnail?: string;
            medium?: string;
            large?: string;
            extraLarge?: string;
        };
        industryIdentifiers?: {
            type: string;
            identifier: string;
        }[];
    };
}

const API_URL = "https://www.googleapis.com/books/v1/volumes";

const API_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;

interface SourceBook {
    id: string;
    title: string;
    author: string;
    cover?: string;
    originalCover?: string;
    genre?: string;
    description?: string;
    isbn?: string;
}

function safeCover(url?: string | null): string | undefined {
    if (!url) return undefined;
    try {
        const parsed = new URL(url, window.location.origin);
        return parsed.protocol === "https:" || parsed.protocol === "http:"
            ? parsed.href : undefined;
    } catch {
        return undefined;
    }
}

function readSource(id: string, search: string, state: unknown): SourceBook | null {
    if (!id.startsWith("source-")) return null;
    const sourceId = id.slice("source-".length);
    const params = new URLSearchParams(search);
    const remembered = (state as { sourceBook?: SourceBook } | null)?.sourceBook;
    const saved = remembered && String(remembered.id) === sourceId ? remembered : undefined;
    const title = params.get("title")?.trim() || saved?.title;
    if (!title) return null;
    const isbn = (params.get("isbn") || saved?.isbn || "").replace(/[-\s]/g, "");
    return {
        id: sourceId,
        title,
        author: params.get("author") || saved?.author || "",
        cover: safeCover(params.get("cover") || saved?.cover),
        originalCover: safeCover(saved?.originalCover),
        genre: params.get("genre") || saved?.genre,
        description: saved?.description,
        isbn: /^(?:\d{13}|\d{9}[\dXx])$/.test(isbn) ? isbn : undefined,
    };
}

// Les libellés commerciaux Apple ne font pas partie du titre littéraire.
function cleanTitle(value?: string): string {
    if (!value) return "";

    return value.replace(
        /\s*\((?:enhanced edition|extended edition|digital edition|e-?book|édition enrichie|edition enrichie|édition numérique|edition numerique)\)\s*$/i,
        ""
    ).trim();
}

function normalize(value?: string): string {
    if (!value) return "";

    return value.normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function authorNames(value?: string): string[] {
    if (!value) return [];

    return value.split(/\s*(?:&|;|\bet\b|\band\b)\s*/i)
        .map(name => name.trim()).filter(Boolean);
}

function normalizedAuthor(value?: string): string {
    // J.K. Rowling et J. K. Rowling deviennent identiques.
    return normalize(value).replace(/\s+/g, "");
}

function sameTitle(left?: string, right?: string): boolean {
    return normalize(cleanTitle(left)) === normalize(cleanTitle(right));
}

function sameAuthor(primary: string, candidates: string[]): boolean {
    if (!primary) return true;
    const expected = normalizedAuthor(primary);
    return candidates.flatMap(authorNames).some(name =>
        normalizedAuthor(name) === expected
    );
}

function sourceAsBook(source: SourceBook): Book {
    const isbn = source.isbn;
    return {
        id: `source-${source.id}`,
        source: "home",
        volumeInfo: {
            title: source.title,
            authors: authorNames(source.author),
            description: source.description,
            categories: source.genre?.split(/\s*·\s*/).filter(Boolean),
            imageLinks: {
                large: source.cover,
                thumbnail: source.originalCover || source.cover,
            },
            industryIdentifiers: isbn ? [
                { type: isbn.length === 13 ? "ISBN_13" : "ISBN_10", identifier: isbn },
            ] : undefined,
        },
    };
}

class GoogleBooksError extends Error {
    readonly status: number;

    constructor(status: number) {
        super(`Google Books : HTTP ${status}`);
        this.status = status;
    }
}

// Les requêtes sont annulées quand on change de livre et ne peuvent
// pas bloquer indéfiniment la fiche de secours.
async function googleRequest(path: string, params: URLSearchParams, signal: AbortSignal) {
    if (API_KEY) params.set("key", API_KEY);
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    const timer = window.setTimeout(abort, 6500);
    try {
        const response = await fetch(`${API_URL}${path}?${params}`, { signal: request.signal });
        if (!response.ok) throw new GoogleBooksError(response.status);
        return await response.json();
    } finally {
        window.clearTimeout(timer);
        signal.removeEventListener("abort", abort);
    }
}

function exactFrenchMatch(book: Book, source: SourceBook): boolean {
    if (!book.id || !book.volumeInfo?.title || book.volumeInfo.language !== "fr") return false;
    const isbnMatch = source.isbn && book.volumeInfo.industryIdentifiers?.some(
        item => item.identifier === source.isbn
    );
    if (isbnMatch) return true;
    const primary = authorNames(source.author)[0] || "";
    return sameTitle(book.volumeInfo.title, source.title)
        && sameAuthor(primary, book.volumeInfo.authors ?? []);
}

async function findFrenchEdition(source: SourceBook, signal: AbortSignal): Promise<Book | null> {
    const title = cleanTitle(source.title).replace(/"/g, " ");
    const primary = (authorNames(source.author)[0] || "").replace(/"/g, " ");
    const queries = [...new Set([
        ...(source.isbn ? [`isbn:${source.isbn}`] : []),
        ...(primary ? [`intitle:"${title}" inauthor:"${primary}"`] : []),
        `intitle:"${title}"`,
        `${title} ${primary}`.trim(),
    ])];
    for (const query of queries) {
        if (signal.aborted) return null;
        try {
            const payload = await googleRequest("", new URLSearchParams({
                q: query,
                langRestrict: "fr",
                printType: "books",
                maxResults: "40",
                orderBy: "relevance",
            }), signal);
            const matches = ((payload.items ?? []) as Book[])
                .filter(item => exactFrenchMatch(item, source))
                .sort((a, b) => {
                    const score = (item: Book) =>
                        (source.isbn && item.volumeInfo.industryIdentifiers?.some(
                            identifier => identifier.identifier === source.isbn
                        ) ? 2 : 0) + Number(Boolean(item.volumeInfo.description));
                    return score(b) - score(a);
                });
            const match = matches[0];
            if (!match) continue;

            // Une recherche renvoie parfois moins de détails que la fiche.
            try {
                const details: Book = await googleRequest(
                    `/${encodeURIComponent(match.id)}`, new URLSearchParams(), signal
                );
                if (exactFrenchMatch(details, source)) return { ...details, source: "google" };
            } catch (error) {
                if (signal.aborted) return null;
                console.warn("Détails Google Books :", error);
            }
            return { ...match, source: "google" };
        } catch (error) {
            if (signal.aborted) return null;
            console.warn("Recherche de l’édition française :", error);
            if (error instanceof GoogleBooksError && [403, 429].includes(error.status)) break;
        }
    }
    return null;
}

// Réutilise le service Apple Books déjà installé dans Runelia.
// Une correspondance exacte par titre et auteur est obligatoire
// pour ne pas afficher le résumé d'un autre livre.
async function enrichFromApple(source: SourceBook, signal: AbortSignal): Promise<SourceBook> {
    const primary = authorNames(source.author)[0] || "";
    let timer: number | undefined;
    try {
        const books = await Promise.race([
            searchAppleBooks(`${cleanTitle(source.title)} ${primary}`),
            new Promise<never>((_, reject) => {
                timer = window.setTimeout(() => reject(new Error("Délai Apple Books dépassé")), 6500);
            }),
        ]);
        if (signal.aborted) return source;
        const matching = books.filter(book =>
            sameTitle(book.title, source.title)
            && sameAuthor(primary, [book.author])
        );
        const match = matching.find(book => String(book.id) === source.id) ?? matching[0];
        if (!match) return source;
        return {
            ...source,
            cover: source.cover || safeCover(match.cover),
            description: match.description || source.description,
            genre: source.genre || match.genre,
        };
    } catch (error) {
        if (!signal.aborted) console.warn("Détails Apple Books :", error);
        return source;
    } finally {
        if (timer !== undefined) window.clearTimeout(timer);
    }
}

function getCover(book: Book): string {
    const images = book.volumeInfo.imageLinks;

    const url =
        images?.extraLarge ||
        images?.large ||
        images?.medium ||
        images?.thumbnail ||
        images?.smallThumbnail;

    return url?.replace(/^http:/, "https:") ?? "";
}

// Les catégories de Google Books et d'Apple Books n'ont pas toujours
// les mêmes noms. Les termes français permettent d'élargir la recherche.
const GENRE_RULES = [
    { key: "fantasy", query: "Fantasy", keyword: "roman fantasy", chart: "speculative", pattern: /\b(fantasy|fantastique|fantastic|romantasy|merveilleux|heroic fantasy)\b/ },
    { key: "science-fiction", query: "Science Fiction", keyword: "roman science-fiction", chart: "speculative", pattern: /\b(science fiction|sf|sci fi|dystopie|dystopia|dystopian|cyberpunk|space opera|anticipation|post apocalyptique|post apocalyptic)\b/ },
    { key: "romance", query: "Romance", keyword: "roman romance", chart: "romance", pattern: /\b(romance|romantasy|romantique|romantic|love stories|roman d amour)\b/ },
    { key: "thriller", query: "Thrillers", keyword: "roman thriller", chart: "mystery", pattern: /\b(thriller|thrillers|suspense|psychological thriller|thriller psychologique)\b/ },
    { key: "mystery", query: "Mystery & Detective", keyword: "roman policier", chart: "mystery", pattern: /\b(mystery|mysteries|detective|policier|policiers|police|crime|polar|polars|enquete|enquetes)\b/ },
    { key: "horror", query: "Horror", keyword: "roman horreur", chart: undefined, pattern: /\b(horror|horreur|epouvante)\b/ },
    { key: "historical", query: "Historical Fiction", keyword: "roman historique", chart: undefined, pattern: /\b(historical fiction|historical|historique|historiques)\b/ },
    { key: "adventure", query: "Action & Adventure", keyword: "roman aventure", chart: undefined, pattern: /\b(adventure|aventure|aventures)\b/ },
    { key: "literary", query: "Literary Fiction", keyword: "roman contemporain", chart: "literary", pattern: /\b(literary fiction|litterature contemporaine|roman contemporain|contemporary fiction|litterature generale|literary)\b/ },
    { key: "young-adult", query: "Young Adult Fiction", keyword: "roman young adult", chart: "young-adult", pattern: /\b(young adult|adolescent|adolescents|jeunesse|juvenile fiction|jeunes adultes)\b/ },
] as const;

type GenreKey = typeof GENRE_RULES[number]["key"];

function getGenres(labels: string[]): GenreKey[] {
    const text = normalize(labels.join(" "));
    return GENRE_RULES.filter(rule => rule.pattern.test(text)).map(rule => rule.key);
}

function hasCommonGenre(left: GenreKey[], right: GenreKey[]): boolean {
    return left.some(genre => right.includes(genre));
}

function relatedGenres(labels: string[]): GenreKey[] {
    const genres = getGenres(labels);
    const specific = genres.filter(genre => genre !== "young-adult");
    return specific.length ? specific : genres;
}

function publicationYear(book: Book): number {
    const year = Number(book.volumeInfo.publishedDate?.match(/^\d{4}/)?.[0]);
    return Number.isFinite(year) && year > 0 && year <= new Date().getFullYear()
        ? year : 0;
}

interface ChartBook {
    id: string | number;
    title: string;
    author: string;
    genres?: string[];
    cover?: string;
    rank?: number;
    releaseDate?: string;
    categoryChart?: boolean;
}

// Prend également en compte les titres dont Google sépare le sous-titre.
function matchingChartTitle(book: Book, title: string): boolean {
    const { title: bookTitle, subtitle } = book.volumeInfo;
    return sameTitle(bookTitle, title)
        || Boolean(subtitle && sameTitle(`${bookTitle} ${subtitle}`, title));
}

function matchesChartBook(book: Book, entry: ChartBook): boolean {
    return matchingChartTitle(book, entry.title)
        && authorNames(entry.author).some(name => sameAuthor(name, book.volumeInfo.authors ?? []));
}

function chartRank(book: Book, chart: ChartBook[]): number {
    const index = chart.findIndex(entry => matchesChartBook(book, entry));
    return index < 0 ? 0 : index + 1;
}

// La date, le nombre d'avis et les ventes sont des bonus, et non des
// conditions obligatoires : Google Books laisse souvent ces champs vides.
function recommendationScore(
    book: Book, current: Book, chart: ChartBook[], genres: GenreKey[], relevance: number
): number {
    const info = book.volumeInfo;
    const rank = chartRank(book, chart);
    const year = publicationYear(book);
    const age = year ? Math.max(0, new Date().getFullYear() - year) : 0;
    const recency = year ? Math.max(0, 40 - age * 5) : 0;
    const popularity = Math.min(60, Math.log10(Math.max(0, info.ratingsCount ?? 0) + 1) * 18);
    const appreciation = (info.ratingsCount ?? 0) >= 5 ? (info.averageRating ?? 0) * 2 : 0;
    const sameWriter = (current.volumeInfo.authors ?? []).some(author => sameAuthor(author, info.authors ?? []));
    const foundGenres = relatedGenres(info.categories ?? []);
    const genreBonus = hasCommonGenre(genres, foundGenres) ? 20 : 0;
    const oldPenalty = year && age > 30 ? 18 : 0;

    return (rank ? 240 - Math.min(rank, 90) : 0)
        + genreBonus + recency + popularity + appreciation + relevance
        + (getCover(book) ? 8 : -45)
        - oldPenalty - (sameWriter ? 22 : 0);
}

function bookIdentity(book: Book): string {
    return normalize(cleanTitle(book.volumeInfo.title));
}

function sameWork(left: Book, right: Book): boolean {
    if (left.id === right.id || bookIdentity(left) === bookIdentity(right)) return true;
    const leftISBNs = left.volumeInfo.industryIdentifiers ?? [];
    const rightISBNs = right.volumeInfo.industryIdentifiers ?? [];
    return leftISBNs.some(item =>
        /^ISBN_/.test(item.type) && rightISBNs.some(other =>
            /^ISBN_/.test(other.type) && item.identifier === other.identifier
        )
    );
}

async function genreChart(genre: string, signal: AbortSignal): Promise<ChartBook[]> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    const timer = window.setTimeout(abort, 8500);
    try {
        const response = await fetch(`/api/book-trends?genre=${encodeURIComponent(genre)}`, { signal: controller.signal });
        if (!response.ok) return [];
        const payload = await response.json();
        if (!Array.isArray(payload.books)) return [];
        return (payload.books as ChartBook[])
            .filter(entry => entry.title && entry.author && entry.id)
            .map(entry => ({ ...entry, categoryChart: true }));
    } catch {
        // Si cette route n'est pas encore déployée ou si Apple
        // change son classement, les autres recherches restent actives.
        return [];
    } finally {
        window.clearTimeout(timer);
        signal.removeEventListener("abort", abort);
    }
}

async function currentBookChart(genres: GenreKey[], signal: AbortSignal): Promise<ChartBook[]> {
    if (signal.aborted) return [];
    // Le même classement SF & fantasy est partagé par deux genres.
    const chartKeys = [...new Set(GENRE_RULES.filter(rule => genres.includes(rule.key))
        .map(rule => rule.chart).filter((key): key is NonNullable<typeof key> => Boolean(key)))].slice(0, 2);

    let timer: number | undefined;
    let onAbort: (() => void) | undefined;
    const generalChart = Promise.race<ChartBook[]>([
        Promise.resolve().then(() => getBestSellers(50)).catch(() => []),
        new Promise<ChartBook[]>(resolve => {
            onAbort = () => resolve([]);
            signal.addEventListener("abort", onAbort, { once: true });
            timer = window.setTimeout(onAbort, 4500);
            if (signal.aborted) onAbort();
        }),
    ]).finally(() => {
        if (timer !== undefined) window.clearTimeout(timer);
        if (onAbort) signal.removeEventListener("abort", onAbort);
    });

    const [general, ...specific] = await Promise.all([
        generalChart, ...chartKeys.map(key => genreChart(key, signal)),
    ]);
    const results = [...specific.flat(), ...general];
    const seen = new Set<string>();
    return results.filter(entry => {
        if (!entry?.title || !entry?.author) return false;
        const id = String(entry.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
}

interface RecommendationQuery {
    q: string;
    orderBy: "newest" | "relevance";
    chartBook?: ChartBook;
    startIndex?: number;
}

async function loadRecommendations(
    current: Book, themes: string[], sourceGenre: string | undefined, signal: AbortSignal
): Promise<Book[]> {
    if (signal.aborted) return [];
    const info = current.volumeInfo;
    const labels = [...(info.categories ?? []), ...themes, ...(sourceGenre ? [sourceGenre] : [])];
    let genres = relatedGenres(labels);
    // Certaines fiches n'ont que "Fiction". Reconnaître les indications
    // explicites du résumé lorsqu'aucun genre précis n'est renseigné.
    if (!genres.length && info.description) {
        genres = relatedGenres([info.description]);
    }

    const generic = new Set(["fiction", "books", "livres", "general", "roman", "romans",
        "literature", "litterature", "arts entertainment", "nonfiction", "non fiction"]);
    const specificLabels = labels.flatMap(label => label.split(/\s*(?:\/|·)\s*/))
        .map(label => label.trim()).filter(label => label && !generic.has(normalize(label)));
    const rules = GENRE_RULES.filter(rule => genres.includes(rule.key)).slice(0, 2);
    const fallbackSubject = labels.flatMap(label => label.split(/\s*(?:\/|·)\s*/))
        .map(label => label.trim()).find(label => /^(fiction|nonfiction|non fiction|litterature|romans?)$/.test(normalize(label)));

    const subjects = rules.length
        ? rules.map(rule => rule.query)
        : [...new Set(specificLabels)].slice(0, 1);
    if (!subjects.length && fallbackSubject) subjects.push(fallbackSubject);

    const queries: RecommendationQuery[] = subjects.flatMap(subject => {
        const q = `subject:"${subject.replace(/"/g, " ")}"`;
        return [{ q, orderBy: "relevance" }, { q, orderBy: "newest" }];
    });
    // Les résultats français ne sont pas tous indexés avec les catégories
    // anglaises de Google. On ajoute donc une recherche en français.
    if (rules.length) {
        for (const rule of rules) {
            queries.push({
                q: rule.key === "science-fiction" && /\bdystopi/.test(normalize(labels.join(" ")))
                    ? "roman dystopie science-fiction" : rule.keyword,
                orderBy: "relevance",
            });
        }
    }

    const candidates = new Map<string, { book: Book; relevance: number }>();
    let quotaReached = false;
    async function search(query: RecommendationQuery) {
        if (signal.aborted || quotaReached) return;
        try {
            const payload = await googleRequest("", new URLSearchParams({
                q: query.q,
                langRestrict: "fr",
                printType: "books",
                maxResults: query.chartBook ? "15" : "40",
                orderBy: query.orderBy,
                ...(query.startIndex ? { startIndex: String(query.startIndex) } : {}),
            }), signal);
            if (signal.aborted) return;
            for (const [index, raw] of ((payload.items ?? []) as Book[]).entries()) {
                const details = raw.volumeInfo;
                if (!raw.id || !details?.title || details.language !== "fr"
                    || !details.authors?.length || sameWork(current, raw)) continue;
                if (query.chartBook && !matchesChartBook(raw, query.chartBook)) continue;

                const foundGenres = relatedGenres(details.categories ?? []);
                if (genres.length && foundGenres.length && !hasCommonGenre(genres, foundGenres)) continue;

                // Le classement fournit une couverture de secours.
                const image = query.chartBook?.cover;
                const item = !getCover(raw) && image
                    ? { ...raw, volumeInfo: { ...details, imageLinks: { thumbnail: image } } }
                    : raw;
                const relevance = query.orderBy === "relevance" ? Math.max(0, 18 - index / 2) : 4;
                const previous = candidates.get(item.id);
                if (!previous || relevance > previous.relevance || (!getCover(previous.book) && getCover(item))) {
                    candidates.set(item.id, { book: item, relevance: Math.max(relevance, previous?.relevance ?? 0) });
                }
            }
        } catch (error) {
            if (signal.aborted) return;
            if (error instanceof GoogleBooksError && [403, 429].includes(error.status)) quotaReached = true;
            console.warn("Recommandations Google Books :", error);
        }
    }

    // Classement et recherches Google indépendants pour garder un chargement
    // raisonnable. On ne lance que trois requêtes Google simultanément.
    async function runQueries(items: RecommendationQuery[]) {
        for (let i = 0; i < items.length && !signal.aborted && !quotaReached; i += 3) {
            await Promise.all(items.slice(i, i + 3).map(search));
        }
    }
    const [chart] = await Promise.all([
        currentBookChart(genres, signal),
        runQueries(queries),
    ]);
    if (signal.aborted) return [];

    // Recherche ciblée des meilleures ventes du genre quand elles ne sont
    // pas déjà présentes dans la recherche française de Google Books.
    // Le classement SF/fantasy est commun : les catégories Google permettent
    // de ne pas proposer une romance ou une fantasy à la place d'un roman SF.
    const matchingChart = chart.filter(entry => {
        if (sameTitle(entry.title, info.title)) return false;
        const entryGenres = relatedGenres(entry.genres ?? []);
        return genres.length
            ? (entry.categoryChart && !entryGenres.length) || hasCommonGenre(genres, entryGenres)
            : false;
    });
    const chartQueries: RecommendationQuery[] = matchingChart
        .filter(entry => ![...candidates.values()].some(({ book }) => matchesChartBook(book, entry)))
        .slice(0, 6)
        .map(entry => ({
            q: `intitle:"${cleanTitle(entry.title).replace(/"/g, " ")}" inauthor:"${(authorNames(entry.author)[0] || "").replace(/"/g, " ")}"`,
            orderBy: "relevance",
            chartBook: entry,
        }));
    await runQueries(chartQueries);
    if (signal.aborted) return [];

    // Aucune limite d'année ni seuil minimum d'avis : ils servaient à
    // exclure de bons romans dont les métadonnées sont incomplètes.
    function selectBooks() {
        const ranked = [...candidates.values()].sort((a, b) =>
            recommendationScore(b.book, current, chart, genres, b.relevance)
            - recommendationScore(a.book, current, chart, genres, a.relevance)
        );
        const selected: Book[] = [];
        const counts = new Map<string, number>();
        const currentAuthors = (info.authors ?? []).flatMap(authorNames).map(normalizedAuthor);
        // Première passe : diversité des auteurs et couvertures.
        // Seconde passe : autoriser un deuxième livre d'un auteur.
        // Dernière passe : compléter avec les autres titres du même genre.
        for (const limit of [1, 2, Infinity]) {
            for (const { book: item } of ranked) {
                if (selected.length >= 5) break;
                if (selected.some(other => sameWork(other, item))) continue;
                if (limit !== Infinity && !getCover(item)) continue;
                const authors = (item.volumeInfo.authors ?? []).flatMap(authorNames).map(normalizedAuthor).filter(Boolean);
                if (authors.some(author => (counts.get(author) ?? 0) >= (currentAuthors.includes(author) && limit !== Infinity ? 1 : limit))) continue;
                selected.push(item);
                authors.forEach(author => counts.set(author, (counts.get(author) ?? 0) + 1));
            }
            if (selected.length >= 5) break;
        }
        // La diversité sert à la sélection, mais les titres tendance
        // sélectionnés restent affichés en premier.
        return selected.sort((a, b) => {
            return recommendationScore(b, current, chart, genres, candidates.get(b.id)?.relevance ?? 0)
                - recommendationScore(a, current, chart, genres, candidates.get(a.id)?.relevance ?? 0);
        });
    }

    let selected = selectBooks();
    if (selected.length < 5 && !quotaReached) {
        // Une page supplémentaire du même genre, et non d'un genre aléatoire.
        await runQueries(queries.filter(query => query.orderBy === "relevance")
            .slice(0, 2).map(query => ({ ...query, startIndex: 40 })));
        selected = selectBooks();
    }
    return signal.aborted ? [] : selected;
}

function getDescription(description?: string): string {
    if (!description) {
        return "Aucun résumé disponible pour ce livre.";
    }

    const document = new DOMParser().parseFromString(
        description
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/p>/gi, "\n\n"),
        "text/html"
    );

    return document.body.textContent || "";
}

function getISBN(book: Book): string {
    const identifiers =
        book.volumeInfo.industryIdentifiers ?? [];

    return (
        identifiers.find(item => item.type === "ISBN_13")
            ?.identifier ||
        identifiers.find(item => item.type === "ISBN_10")
            ?.identifier ||
        "Non renseigné"
    );
}

function BookCover({ book }: { book: Book }) {
    const images = book.volumeInfo.imageLinks;
    const covers = [...new Set([
        images?.extraLarge, images?.large, images?.medium,
        images?.thumbnail, images?.smallThumbnail,
    ].filter((url): url is string => Boolean(url))
        .map(url => url.replace(/^http:/, "https:")))];
    const coverKey = covers.join("|");
    const [failedUrls, setFailedUrls] = useState<string[]>([]);

    useEffect(() => {
        setFailedUrls([]);
    }, [coverKey]);

    const cover = covers.find(url => !failedUrls.includes(url));

    if (!cover) {
        return (
            <div className="book-cover-placeholder">
                <span>✦</span>
                <p>{book.volumeInfo.title}</p>
            </div>
        );
    }

    return (
        <img
            src={cover}
            alt={`Couverture de ${book.volumeInfo.title}`}
            onError={() => setFailedUrls(previous => [...previous, cover])}
        />
    );
}

export default function BookDetails() {
    const { id } = useParams<{ id: string }>();
    const location = useLocation();

    const [book, setBook] = useState<Book | null>(null);
    const [similarBooks, setSimilarBooks] = useState<Book[]>([]);
    const [loading, setLoading] = useState(true);
    const [enriching, setEnriching] = useState(false);
    const [similarLoading, setSimilarLoading] = useState(false);
    const [error, setError] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const signal = controller.signal;

        async function fetchBook() {
            setLoading(true);
            setEnriching(false);
            setError(false);
            setBook(null);
            setSimilarBooks([]);
            setSimilarLoading(false);

            if (!id) {
                setError(true);
                setLoading(false);
                return;
            }

            window.scrollTo({ top: 0, behavior: "instant" });

            try {
                let data: Book;
                if (id.startsWith("source-")) {
                    const source = readSource(id, location.search, location.state);
                    if (!source) throw new Error("Informations du livre manquantes");

                    // La fiche est utilisable dès son ouverture, sans attendre Google.
                    data = sourceAsBook(source);
                    setBook(data);
                    setLoading(false);
                    setEnriching(true);
                    setSimilarLoading(true);

                    // Apple et Google sont indépendants : une erreur de recherche
                    // ne bloque plus l'accès aux informations déjà disponibles.
                    const [google, apple] = await Promise.all([
                        findFrenchEdition(source, signal),
                        source.description && source.genre
                            ? Promise.resolve(source)
                            : enrichFromApple(source, signal),
                    ]);
                    if (signal.aborted) return;

                    if (google) {
                        // Les données propres à l'édition (ISBN, éditeur, pages...)
                        // restent celles de Google. Seuls le résumé et les catégories
                        // du même ouvrage peuvent compléter les champs manquants.
                        data = {
                            ...google,
                            volumeInfo: {
                                ...google.volumeInfo,
                                description: google.volumeInfo.description || apple.description,
                                categories: google.volumeInfo.categories?.length
                                    ? google.volumeInfo.categories
                                    : apple.genre?.split(/\s*·\s*/).filter(Boolean),
                                imageLinks: getCover(google)
                                    ? google.volumeInfo.imageLinks
                                    : { large: apple.cover, thumbnail: apple.originalCover },
                            },
                        };
                    } else {
                        data = sourceAsBook(apple);
                    }
                } else {
                    // Les liens Google Books déjà existants restent compatibles.
                    const response: Book = await googleRequest(
                        `/${encodeURIComponent(id)}`, new URLSearchParams(), signal
                    );
                    if (response.volumeInfo?.language !== "fr") {
                        throw new Error("Édition française indisponible");
                    }
                    data = { ...response, source: "google" };
                }

                if (signal.aborted) return;
                setBook(data);
                setLoading(false);
                setEnriching(false);
                setSimilarLoading(true);

                // Les recommandations ne bloquent pas la fiche du livre.
                try {
                    const source = readSource(id, location.search, location.state);
                    const recommendations = await loadRecommendations(
                        data,
                        REVIEWS[data.id]?.themes ?? [],
                        source?.genre,
                        signal
                    );
                    if (!signal.aborted) setSimilarBooks(recommendations);
                } catch (error) {
                    if (!signal.aborted) console.warn("Chargement des recommandations :", error);
                } finally {
                    if (!signal.aborted) setSimilarLoading(false);
                }
            } catch (error) {
                if (!signal.aborted) {
                    console.error("Chargement de la fiche :", error);
                    // Une fiche de secours déjà affichée ne disparaît pas.
                    const source = readSource(id, location.search, location.state);
                    if (source) setBook(sourceAsBook(source));
                    else setError(true);
                    setLoading(false);
                    setEnriching(false);
                    setSimilarLoading(false);
                }
            }
        }

        void fetchBook();
        return () => controller.abort();
    }, [id, location.search, location.state]);

    if (loading) {
        return (
            <main className="book-details">
                <Header />
                <div className="book-loading">
                    <div className="book-loader" />
                    <p>Un nouvel univers se dévoile...</p>
                </div>
                <Footer />
            </main>
        );
    }

    if (error || !book) {
        return (
            <main className="book-details">
                <Header />
                <div className="book-loading">
                    <h2>Ce livre ou son édition française est indisponible</h2>

                    <Link to="/discover">
                        Découvrir d'autres univers
                    </Link>
                </div>
                <Footer />
            </main>
        );
    }

    const info = book.volumeInfo;
    const review = REVIEWS[book.id];

    const categories = [
        ...new Set([
            ...(info.categories ?? []),
            ...(review?.themes ?? [])
        ])
    ];

    return (
        <main className="book-details" key={id}>
            <Header />

            {/* PRÉSENTATION DU LIVRE */}

            <section className="book-hero">

                <div className="book-hero-inner">

                    <div className="book-hero-cover">
                        <div className="book-main-cover">
                            <BookCover book={book} />
                        </div>
                    </div>

                    <div className="book-hero-content">

                        <p className="book-author">
                            <AuthorLinks authors={info.authors} fallback="Auteur inconnu" />
                        </p>

                        <h1>{info.title}</h1>

                        <p className="book-subtitle">
                            {info.subtitle ||
                                "Un univers à découvrir"}
                        </p>

                        <img
                            src="/book-divider.svg"
                            className="book-divider"
                            alt=""
                            aria-hidden="true"
                        />

                        <div className="book-tags">
                            {categories.map(category => (
                                <span
                                    key={category}
                                    className="book-tag"
                                >
                                    {category}
                                </span>
                            ))}
                        </div>

                    </div>

                </div>

            </section>

            <div className="book-details-content">

                {(enriching || book.source === "home") && (
                    <p role="status" aria-live="polite" style={{
                        textAlign: "center",
                        color: "#765c82",
                        margin: "0 0 20px",
                        fontSize: "13px",
                    }}>
                        {enriching
                            ? "Recherche des informations complémentaires…"
                            : "Fiche partielle : données disponibles sur Runelia / Apple Books France. L’édition française n’a pas pu être confirmée sur Google Books."}
                    </p>
                )}

                {/* RÉSUMÉ ET INFORMATIONS */}

                <section className="book-overview">

                    <article className="book-description">

                        <h2>Entre les pages</h2>

                        <p>
                            {getDescription(info.description)}
                        </p>

                    </article>

                    <aside className="book-information">

                        <h2>Le livre en bref</h2>

                        <dl>
                            <div>
                                <dt>Éditeur :</dt>
                                <dd>
                                    {info.publisher ||
                                        "Non renseigné"}
                                </dd>
                            </div>

                            <div>
                                <dt>Parution :</dt>
                                <dd>
                                    {info.publishedDate ||
                                        "Non renseignée"}
                                </dd>
                            </div>

                            <div>
                                <dt>Nombre de pages :</dt>
                                <dd>
                                    {info.pageCount ||
                                        "Non renseigné"}
                                </dd>

                            </div>

                            <div>
                                <dt>ISBN :</dt>
                                <dd>{getISBN(book)}</dd>
                            </div>
                        </dl>

                    </aside>

                </section>

                {/* CHRONIQUE PERSONNELLE */}

                {review && (
                    <section className="book-review">

                        <h2>Quelques mots de Runelia</h2>

                        <img
                            src="/double-star-divider.svg"
                            className="book-review-divider"
                            alt=""
                            aria-hidden="true"
                        />

                        <p>{review.text}</p>

                    </section>
                )}

                {/* RECOMMANDATIONS */}

                
                    <section className="book-recommendations">

                        <div className="book-section-title">

                            <img
                                src="/title-star.svg"
                                alt=""
                                aria-hidden="true"
                            />

                            <h2>Découvrez également</h2>

                            <img
                                src="/title-star.svg"
                                alt=""
                                aria-hidden="true"
                            />

                        </div>

                        {!similarLoading && similarBooks.length === 0 && (
                            <p role="status" style={{ textAlign: "center" }}>
                                Aucune recommandation française disponible pour le moment.
                            </p>
                        )}
                        <div className="book-recommendations-grid">

                            {similarLoading
                                ? Array.from({ length: 5 }).map(
                                    (_, index) => (
                                        <div
                                            className="book-skeleton"
                                            key={index}
                                        />
                                    )
                                )
                                : similarBooks.map((similar, index) => (
                                    <article
                                        key={similar.id}
                                        className="related-book runelia-author-card"
                                        style={{
                                            animationDelay:
                                                `${index * 100}ms`
                                        }}
                                    >

                                        <div className="related-book-cover">
                                            <BookCover book={similar} />
                                        </div>

                                        <h3>
                                            <Link to={`/book/${similar.id}`} className="runelia-book-stretched">{similar.volumeInfo.title}</Link>
                                        </h3>

                                        <p>
                                            <AuthorLinks authors={similar.volumeInfo.authors} />
                                        </p>

                                    </article>
                                ))
                            }

                        </div>

                    </section>

            </div>

            <Footer />

        </main>
    );
}