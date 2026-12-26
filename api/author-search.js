const ORIGIN = "https://openlibrary.org";

const normalise = value =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]/g, "");

const words = value =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

// Calcul de la pertinence

function score(query, name) {
  const q = normalise(query);
  const n = normalise(name);

  if (!q || !n) return -1;

  if (n === q) return 300;

  if (n.startsWith(q)) return 200;

  if (
    words(query).every(word =>
      words(name).some(other =>
        other.startsWith(word)
      )
    )
  ) {
    return 150;
  }

  return n.includes(q) ? 80 : -1;
}

// Appel à Open Library

async function lookup(path, query, signal, extra = {}) {

  const url = new URL(path, ORIGIN);

  url.searchParams.set("q", query);
  url.searchParams.set("limit", "40");

  for (const [key, value] of Object.entries(extra)) {
    url.searchParams.set(key, value);
  }

  const controller = new AbortController();
  const abort = () => controller.abort();

  signal.addEventListener("abort", abort, {
    once: true,
  });

  if (signal.aborted) abort();

  const timer = setTimeout(abort, 2200);

  try {

    const response = await fetch(url, {
      signal: controller.signal,

      headers: {
        Accept: "application/json",
        "User-Agent": "Runelia/1.0 (author search)",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Open Library HTTP ${response.status}`
      );
    }

    const data = await response.json();

    return Array.isArray(data.docs)
      ? data.docs
      : [];

  } finally {

    clearTimeout(timer);

    signal.removeEventListener(
      "abort",
      abort
    );
  }
}

// Filtrage et suppression des doublons

function matching(query, docs) {

  const unique = new Map();

  for (const doc of docs) {

    if (
      typeof doc?.name !== "string" ||
      score(query, doc.name) < 0
    ) {
      continue;
    }

    const author = {
      name: doc.name.trim(),

      workCount: Number.isFinite(doc.work_count)
        ? doc.work_count
        : undefined,
    };

    const key = normalise(author.name);
    const previous = unique.get(key);

    if (
      !previous ||
      (author.workCount ?? 0) >
      (previous.workCount ?? 0)
    ) {
      unique.set(key, author);
    }
  }

  return [...unique.values()]
    .sort(
      (a, b) =>
        score(query, b.name) -
        score(query, a.name) ||

        (b.workCount ?? 0) -
        (a.workCount ?? 0)
    )
    .slice(0, 24);
}

// Fonction Vercel

export default async function handler(req, res) {

  if (req.method !== "GET") {

    res.setHeader("Allow", "GET");

    return res.status(405).json({
      authors: [],
    });
  }

  const query =
    typeof req.query?.q === "string"
      ? req.query.q.trim()
      : "";

  if (
    query.length < 2 ||
    query.length > 150 ||
    !/\p{L}/u.test(query)
  ) {
    return res.status(400).json({
      authors: [],
    });
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    5200
  );

  const signal = controller.signal;

  try {

    const term = query
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
      .trim()
      .replace(/\s+/g, " ");

    const tokens = words(query);

    let docs = [];

    let available = false;

    // 1. Recherche classique

    try {

      docs = await lookup(
        "/search/authors.json",
        term,
        signal
      );

      available = true;

    } catch {
      // Les recherches de secours restent disponibles
    }

    let authors = matching(query, docs);

    if (
      authors.length < 4 &&
      tokens.length &&
      !signal.aborted
    ) {

      // 2. Recherche avec un nom incomplet
      // Exemple : Alain Da -> alain AND da*

      const prefix = tokens
        .map((token, index) =>
          index === tokens.length - 1 &&
          token.length >= 2
            ? token + "*"
            : token
        )
        .join(" AND ");

      // 3. Recherche complémentaire dans les livres

      const parts = await Promise.allSettled([

        lookup(
          "/search/authors.json",
          `name:(${prefix})`,
          signal
        ),

        lookup(
          "/search.json",
          `author:(${prefix})`,
          signal,
          {
            fields: "author_name",
            language: "fre",
          }
        ),
      ]);

      if (parts[0].status === "fulfilled") {

        available = true;

        docs.push(...parts[0].value);
      }

      if (parts[1].status === "fulfilled") {

        available = true;

        for (const work of parts[1].value) {

          if (!Array.isArray(work.author_name)) {
            continue;
          }

          for (const name of work.author_name) {
            docs.push({ name });
          }
        }
      }

      authors = matching(query, docs);
    }

    if (!available) {

      throw new Error(
        "Recherche Open Library indisponible"
      );
    }

    // Mise en cache des résultats

    res.setHeader(
      "Cache-Control",

      authors.length
        ? "public, s-maxage=300, stale-while-revalidate=900"
        : "public, s-maxage=20"
    );

    return res.status(200).json({
      authors,
    });

  } catch {

    res.setHeader(
      "Cache-Control",
      "no-store"
    );

    return res.status(502).json({
      authors: [],
    });

  } finally {

    clearTimeout(timer);
  }
}