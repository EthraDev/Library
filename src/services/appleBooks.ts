import type { AppleBook } from "../types/AppleBook";

const API_URL = "/api/bestsellers";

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

    const response = await fetch(API_URL);

    if (!response.ok) {
        throw new Error(
            "Impossible de récupérer les best-sellers"
        );
    }

    const data = await response.json();

    return data.feed.results
        .slice(0, limit)
        .map((book: AppleBookResult, index: number) => ({
            id: book.id,
            title: book.name,
            author: book.artistName,
            cover: book.artworkUrl100,
            rank: index + 1,
            releaseDate: book.releaseDate,
            genres: book.genres?.map(
                genre => genre.name
            ) ?? [],
            url: book.url
        }));
}