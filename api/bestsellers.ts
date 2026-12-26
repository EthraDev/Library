import type {
    VercelRequest,
    VercelResponse
} from "@vercel/node";

const API_URL =
    "https://rss.marketingtools.apple.com/api/v2/fr/books/top-paid/10/books.json";

export default async function handler(
    req: VercelRequest,
    res: VercelResponse
) {
    if (req.method !== "GET") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
        const response = await fetch(API_URL, {
            signal: controller.signal,
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            return res.status(502).json({
                error: "Apple Books API unavailable",
                status: response.status
            });
        }

        const data = await response.json();

        res.setHeader(
            "Cache-Control",
            "s-maxage=3600, stale-while-revalidate=86400"
        );

        return res.status(200).json(data);

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Unable to fetch bestsellers"
        });
    } finally {
        clearTimeout(timeout);
    }
}