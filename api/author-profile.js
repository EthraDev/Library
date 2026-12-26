const ORIGIN = "https://openlibrary.org";

const normalise = value =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]/g, "");

async function json(url) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    3500
  );

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Runelia/1.0 (author metadata)",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Open Library HTTP ${response.status}`
      );
    }

    return await response.json();

  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      profile: null,
    });
  }

  const name =
    typeof req.query?.name === "string"
      ? req.query.name.trim()
      : "";

  if (name.length < 2 || name.length > 150) {
    return res.status(400).json({
      profile: null,
    });
  }

  try {
    // Recherche de l'auteur dans Open Library

    const search = await json(
      `${ORIGIN}/search/authors.json?q=${encodeURIComponent(name)}&limit=25`
    );

    const expected = normalise(name);

    const matches = (search.docs ?? []).filter(
      author =>
        normalise(author.name) === expected &&
        /^OL\d+A$/.test(author.key)
    );

    // Suppression des doublons

    const unique = [
      ...new Map(
        matches.map(author => [author.key, author])
      ).values(),
    ];

    // Éviter d'attribuer un profil au mauvais auteur
    // en cas d'homonymes

    if (unique.length !== 1) {
      res.setHeader(
        "Cache-Control",
        "public, s-maxage=1800"
      );

      return res.status(200).json({
        profile: null,
      });
    }

    const match = unique[0];

    // Récupération des informations détaillées

    const data = await json(
      `${ORIGIN}/authors/${match.key}.json`
    );

    if (normalise(data.name) !== expected) {
      return res.status(200).json({
        profile: null,
      });
    }

    const text = value =>
      typeof value === "string"
        ? value.trim()
        : undefined;

    // Récupération de la biographie

    const biography = text(
      typeof data.bio === "string"
        ? data.bio
        : data.bio?.value
    );

    // Récupération du portrait

    const photoId = Array.isArray(data.photos)
      ? data.photos.find(
          id => Number.isInteger(id) && id > 0
        )
      : undefined;

    // Mise en cache pour limiter les appels API

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=21600, stale-while-revalidate=86400"
    );

    return res.status(200).json({
      profile: {
        name: data.name,

        biography: biography?.slice(0, 10000),

        birthDate: text(data.birth_date),

        deathDate: text(data.death_date),

        portrait: photoId
          ? `https://covers.openlibrary.org/a/id/${photoId}-L.jpg?default=false`
          : undefined,

        sourceUrl: `${ORIGIN}/authors/${match.key}`,
      },
    });

  } catch {
    res.setHeader("Cache-Control", "no-store");

    return res.status(502).json({
      profile: null,
    });
  }
}