const CHART_PATHS = Object.freeze({
  speculative: "/fr/charts/sf-et-fantasy/9020/top-paid",
  mystery: "/fr/charts/policier-et-suspense/9032/top-paid",
  romance: "/fr/charts/romance/9003/top-paid",
  literary: "/fr/charts/romans-et-litt%C3%A9rature/9031/top-paid",
  "young-adult": "/fr/charts/jeunes-adultes/11165/top-paid",
});

const APPLE_ORIGIN = "https://books.apple.com";

// Extraction des identifiants des livres du classement.
export function extractChartIds(html) {
  const ids = new Set();

  for (
    const match of html.matchAll(
      /\bhref\s*=\s*["']([^"']+)["']/gi
    )
  ) {
    try {
      const url = new URL(
        match[1].replace(/&amp;/g, "&"),
        APPLE_ORIGIN
      );

      if (url.origin !== APPLE_ORIGIN) continue;

      const id = url.pathname.match(
        /^\/fr\/book\/(?:[^/]+\/)?id(\d+)\/?$/i
      )?.[1];

      if (id) ids.add(id);

    } catch {
      // Ignore les liens invalides.
    }

    if (ids.size >= 50) break;
  }

  return [...ids];
}

// Requête avec délai maximal.
async function fetchWithTimeout(
  url,
  options = {},
  timeout = 5000
) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout
  );

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Apple Books : HTTP ${response.status}`
      );
    }

    return response;

  } finally {
    clearTimeout(timer);
  }
}

// Route API Vercel.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      books: [],
    });
  }

  const genre = String(req.query?.genre || "");

  if (!Object.hasOwn(CHART_PATHS, genre)) {
    return res.status(400).json({
      books: [],
    });
  }

  try {
    // ==============================
    // CLASSEMENT APPLE BOOKS
    // ==============================

    const chart = await fetchWithTimeout(
      APPLE_ORIGIN + CHART_PATHS[genre],
      {
        headers: {
          Accept: "text/html",
          "Accept-Language": "fr-FR,fr;q=0.9",
        },
      }
    );

    const ids = extractChartIds(
      await chart.text()
    );

    if (!ids.length) {
      throw new Error(
        "Classement Apple : aucun identifiant trouvé"
      );
    }

    // ==============================
    // RÉCUPÉRATION DES MÉTADONNÉES
    // ==============================

    const lookupUrl = new URL(
      "https://itunes.apple.com/lookup"
    );

    lookupUrl.searchParams.set(
      "id",
      ids.join(",")
    );

    lookupUrl.searchParams.set(
      "country",
      "fr"
    );

    lookupUrl.searchParams.set(
      "entity",
      "ebook"
    );

    const lookup = await fetchWithTimeout(
      lookupUrl,
      {
        headers: {
          Accept: "application/json",
        },
      }
    );

    const data = await lookup.json();

    const byId = new Map(
      (data.results ?? []).map((book) => [
        String(
          book.trackId ??
          book.collectionId ??
          ""
        ),
        book,
      ])
    );

    // ==============================
    // FORMATAGE DES LIVRES
    // ==============================

    const books = ids.flatMap((id, index) => {
      const book = byId.get(id);

      const title =
        book?.trackName ??
        book?.collectionName;

      const author = book?.artistName;

      if (!title || !author) return [];

      return [
        {
          id,

          title,

          author,

          cover:
            book.artworkUrl100 ??
            book.artworkUrl60 ??
            "",

          // Noms des genres.
          genres: [
            ...new Set([
              ...(
                Array.isArray(book.genres)
                  ? book.genres.filter(
                      (value) =>
                        typeof value === "string"
                    )
                  : []
              ),

              ...(
                typeof book.primaryGenreName ===
                "string"
                  ? [book.primaryGenreName]
                  : []
              ),
            ]),
          ],

          // Identifiants précis des genres.
          genreIds: [
            ...new Set(
              [
                ...(
                  Array.isArray(book.genreIds)
                    ? book.genreIds
                    : []
                ),

                book.primaryGenreId,
              ]
                .filter(
                  (value) =>
                    value !== undefined &&
                    value !== null
                )
                .map(String)
            ),
          ],

          // Description utile pour les sous-genres.
          description:
            typeof book.description === "string"
              ? book.description
              : undefined,

          // Langue, lorsqu'elle est renseignée.
          language:
            typeof book.language === "string"
              ? book.language
              : undefined,

          releaseDate:
            book.releaseDate ?? "",

          // Conservation du véritable classement.
          rank: index + 1,
        },
      ];
    });

    if (!books.length) {
      throw new Error(
        "Métadonnées Apple Books indisponibles"
      );
    }

    // ==============================
    // CACHE
    // ==============================

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=900, stale-while-revalidate=3600"
    );

    return res.status(200).json({
      books,
    });

  } catch (error) {
    console.warn(
      "Classement par genre :",
      error
    );

    res.setHeader(
      "Cache-Control",
      "no-store"
    );

    return res.status(502).json({
      books: [],
    });
  }
}