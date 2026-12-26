import type { VercelRequest, VercelResponse } from "@vercel/node";

const SEARCH_URL = "https://itunes.apple.com/search";

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== "GET") {
        return res.status(405).json({ error: "Method not allowed" });
    }

    const genre = typeof req.query.genre === "string"
        ? req.query.genre.trim()
        : "";

    if (!genre) {
        return res.status(400).json({ error: "A genre is required" });
    }

    const params = new URLSearchParams({
        term: genre,
        entity: "ebook",
        country: "fr",
        limit: "50",
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
        const response = await fetch(`${SEARCH_URL}?${params}`, {
            signal: controller.signal,
            headers: { "Accept": "application/json" },
        });

        if (!response.ok) {
            return res.status(502).json({
                error: "Apple Books trends unavailable",
                status: response.status,
            });
        }

        const data = await response.json() as {
            results?: Array<{
                trackId: number;
                trackName: string;
                artistName: string;
                artworkUrl100?: string;
                genres?: string[];
                trackViewUrl?: string;
            }>;
        };

        const books = (data.results ?? []).map((book, index) => {
            const cover = book.artworkUrl100?.replace(
                /\/\d+x\d+([a-z]*)\.(jpg|jpeg|png|webp)/i,
                "/600x900$1.$2"
            );

            return {
                id: String(book.trackId),
                title: book.trackName,
                author: book.artistName,
                cover,
                originalCover: book.artworkUrl100,
                rank: index + 1,
                genres: book.genres ?? [],
                url: book.trackViewUrl,
                categoryChart: true,
            };
        });

        res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
        return res.status(200).json({ books });
    } catch (error) {
        console.error(error);
        return res.status(502).json({ error: "Unable to fetch book trends" });
    } finally {
        clearTimeout(timeout);
    }
}
