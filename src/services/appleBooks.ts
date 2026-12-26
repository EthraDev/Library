import type {
    AppleBook,
    AppleBookFavorite
} from "../types/AppleBook";

const API_URL = "/api/bestsellers";
const SEARCH_API_URL = "/api/book-search";
const DIRECT_BESTSELLERS_URL =
    "https://rss.marketingtools.apple.com/api/v2/fr/books/top-paid/10/books.json";
const DIRECT_SEARCH_URL = "https://itunes.apple.com/search";

interface AppleBookSearchResult {
    trackId: number;
    trackName: string;
    artistName: string;
    artworkUrl100?: string;
    genres?: string[];
    description?: string;
    averageUserRating?: number;
}

interface AppleBookSearchResponse {
    results: AppleBookSearchResult[];
}

interface AppleBookResult {
    id: string;
    name: string;
    artistName: string;
    artworkUrl100: string;
    releaseDate: string;
    genres?: { name: string }[];
    url: string;
}

export async function getBestSellers(
    limit: number = 5
): Promise<AppleBook[]> {

    let data: { feed: { results: AppleBookResult[] } };

    try {
        const response = await fetch(API_URL);
        if (!response.ok) throw new Error("Proxy Apple indisponible");
        data = await response.json();
    } catch {
        const response = await fetch(DIRECT_BESTSELLERS_URL);
        if (!response.ok) {
            throw new Error("Impossible de récupérer les best-sellers");
        }
        data = await response.json();
    }

    return data.feed.results
        .slice(0, limit)
        .map((book: AppleBookResult, index: number) => ({
            id: book.id,
            title: book.name,
            author: book.artistName,
            originalCover: book.artworkUrl100,

            cover: book.artworkUrl100.replace(
                /\/\d+x\d+([a-z]*)\.(jpg|jpeg|png|webp)/i,
                "/600x900$1.$2"
            ),
            rank: index + 1,
            releaseDate: book.releaseDate,
            genres: book.genres?.map(
                genre => genre.name
            ) ?? [],
            url: book.url
        }));
}

export async function searchAppleBooks(
    term: string,
): Promise<AppleBookFavorite[]> {
    const params = new URLSearchParams({ term });
    let data: AppleBookSearchResponse;

    try {
        const response = await fetch(`${SEARCH_API_URL}?${params}`);
        if (!response.ok) throw new Error("Proxy Apple indisponible");
        data = await response.json() as AppleBookSearchResponse;
    } catch {
        const directParams = new URLSearchParams({
            term,
            entity: "ebook",
            country: "fr",
            limit: "10",
        });
        const response = await fetch(`${DIRECT_SEARCH_URL}?${directParams}`);
        if (!response.ok) {
            throw new Error("Impossible de rechercher les livres Apple Books");
        }
        data = await response.json() as AppleBookSearchResponse;
    }

    return data.results.map((book) => ({
        id: String(book.trackId),
        title: book.trackName,
        author: book.artistName,
        cover: book.artworkUrl100?.replace(
            /\/\d+x\d+([a-z]*)\.(jpg|jpeg|png|webp)/i,
            "/600x900$1.$2"
        ),
        genre: book.genres?.[0],
        description: book.description,
        rating: book.averageUserRating
    }));
}