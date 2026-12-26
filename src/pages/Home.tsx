import AuthorLinks from "../components/AuthorLinks";
import { useEffect, useState } from "react";
import "../styles/Home.css";
import "../styles/HomeLoading.css";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { getBestSellers, searchAppleBooks } from "../services/appleBooks";
import type { AppleBook, AppleBookFavorite } from "../types/AppleBook";
import { Link } from "react-router-dom";

const favoriteFallbacks: AppleBookFavorite[] = [
  {
    id: "les-furtifs",
    title: "Les Furtifs",
    author: "Alain Damasio",
    genre: "Science-fiction · Dystopie",
    cover:
      "https://is1-ssl.mzstatic.com/image/thumb/Publication113/v4/d9/a2/14/d9a214e1-1542-f6c0-ef7a-5794102747a6/9782370490735.jpg/600x900bb.jpg",
    description:
      "Un univers singulier qui questionne notre rapport à la liberté.",
    rating: 4.5,
  },
  {
    id: "la-dynastie-des-emotions",
    title: "La Dynastie des Émotions",
    author: "Bastien Dallenne",
    genre: "Fantastique · Émotions",
    cover: "https://covers.openlibrary.org/b/id/15153737-L.jpg",
    description:
      "Un roman fascinant où les émotions deviennent une véritable monnaie.",
    rating: 5,
  },
  {
    id: "plein-ciel",
    title: "Plein Ciel",
    author: "Siècle Vaëlban",
    genre: "Dystopie · Fantasy",
    cover:
      "https://is1-ssl.mzstatic.com/image/thumb/Publication211/v4/b8/26/6f/b8266f2f-05d9-9327-629e-9c20bfe788ee/9782362316159-001-x.jpeg/600x900bb.jpg",
    description:
      "Un roman dystopique et poétique sur la liberté, la mémoire et le pouvoir des émotions.",
    rating: 5,
  },
  {
    id: "nous-deviendrons-louragan",
    title: "Nous deviendrons l'ouragan",
    author: "Margot Dessenne",
    genre: "Science-fiction",
    cover:
      "https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/b5/de/8d/b5de8d64-a9d7-fd0c-07eb-3eaff5e83491/dj.ksbcyhlq.jpeg/600x900bb.jpg",
  },
];

const genres = [
  {
    title: "Fantasy",
    className: "fantasy",
    image: "/fantasy.png",
    link: "/discover?genre=fantasy",
  },
  {
    title: "Romance",
    className: "romance",
    image: "/romance.png",
    link: "/discover?genre=romance",
  },
  {
    title: "Tous les genres",
    className: "all-genres",
    image: "/tout-genre.png",
    link: "/discover",
  },
  {
    title: "Science-fiction",
    className: "science-fiction",
    image: "/science-fiction.png",
    link: "/discover?genre=science-fiction",
  },
  {
    title: "Thriller",
    className: "thriller",
    image: "/thriller.png",
    link: "/discover?genre=thriller",
  },
];

interface SectionTitleProps {
  title: string;
  decoration?: string;
  subtitle?: string;
}

function SectionTitle({
  title,
  decoration,
  subtitle,
}: SectionTitleProps) {
  return (
    <div className="home-section-heading">

      <div className="home-section-title">
        {decoration && (
          <img
            src={decoration}
            className="title-decoration"
            alt=""
          />
        )}

        <h2>{title}</h2>

        {decoration && (
          <img
            src={decoration}
            className="title-decoration decoration-reversed"
            alt=""
          />
        )}
      </div>

      {subtitle && (
        <p className="home-section-subtitle">
          {subtitle}
        </p>
      )}

    </div>
  );
}

function normalizeBookTitle(title?: string): string {
  if (!title) return "";

  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getPlainDescription(description?: string): string {
  if (!description) return "Description indisponible.";

  return new DOMParser()
    .parseFromString(description, "text/html")
    .body.textContent?.replace(/\s+/g, " ")
    .trim() || "Description indisponible.";
}

// Une URL interne stable, même si Google Books ne possède pas ce livre.
// Les informations essentielles restent dans l'URL pour les rechargements
// et les liens ouverts dans un nouvel onglet. Le résumé reste dans l'état.
type SourceBook = {
  id: string | number;
  title: string;
  author: string;
  cover?: string;
  originalCover?: string;
  genre?: string;
  genres?: string[];
  description?: string;
  isbn?: string;
};

function bookRoute(book: SourceBook) {
  const params = new URLSearchParams({
    title: book.title,
    author: book.author,
  });
  const cover = book.cover || book.originalCover;
  const genre = book.genre || book.genres?.join(" · ");
  if (cover) params.set("cover", cover);
  if (genre) params.set("genre", genre);
  if (book.isbn) params.set("isbn", book.isbn);

  return {
    to: `/book/source-${encodeURIComponent(String(book.id))}?${params.toString()}`,
    state: { sourceBook: { ...book, id: String(book.id), cover, genre } },
  };
}

function SkeletonLines({ count = 1 }: { count?: number }) {
  return (
    <span className="home-skeleton-lines" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className="home-skeleton-line" />
      ))}
    </span>
  );
}

function FavoriteSkeleton() {
  return (
    <article className="favorite-card home-skeleton-card" aria-hidden="true">
      <div className="favorite-cover home-skeleton-surface" />
      <div className="favorite-content">
        <span className="favorite-genre"><SkeletonLines /></span>
        <h3><SkeletonLines count={2} /></h3>
        <span className="favorite-genre"><SkeletonLines /></span>
        <p><SkeletonLines count={4} /></p>
        <div className="favorite-rating-slot">
          <span className="home-skeleton-rating home-skeleton-surface" />
        </div>
      </div>
    </article>
  );
}

function BestsellerSkeleton({ inactive = false }: { inactive?: boolean }) {
  return (
    <article
      className={`bestseller-card home-skeleton-card${inactive ? " home-skeleton-inactive" : ""}`}
      aria-hidden="true"
    >
      <div className="bestseller-book-wrapper">
        <div className="bestseller-book home-skeleton-surface" />
      </div>
      <div className="bestseller-info">
        <h3><SkeletonLines count={3} /></h3>
        <p><SkeletonLines count={2} /></p>
      </div>
    </article>
  );
}

export default function Home() {
  const [favoriteIndex, setFavoriteIndex] = useState(0);
  const [favorites, setFavorites] = useState<AppleBookFavorite[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(true);
  const [favoritesApiError, setFavoritesApiError] = useState(false);
  const [bestSellers, setBestSellers] = useState<AppleBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled(
      favoriteFallbacks.map((book) =>
        searchAppleBooks(`${book.title} ${book.author}`),
      ),
    )
      .then((results) => {
        if (cancelled) return;

        const books = results.map((result, index) => {
          if (result.status !== "fulfilled") return favoriteFallbacks[index];

          const fallback = favoriteFallbacks[index];
          const expectedTitle = normalizeBookTitle(fallback.title);
          const expectedAuthor = normalizeBookTitle(
            fallback.author,
          );
          const matchesExpectedAuthor = (book: AppleBookFavorite) =>
            normalizeBookTitle(book.author).includes(expectedAuthor);
          const matchingBook = result.value.find(
            (book) => normalizeBookTitle(book.title) === expectedTitle &&
              matchesExpectedAuthor(book),
          ) ?? result.value.find(
            (book) => normalizeBookTitle(book.title).startsWith(`${expectedTitle} `) &&
              matchesExpectedAuthor(book),
          );

          return matchingBook
            ? {
                ...fallback,
                ...matchingBook,
                title: fallback.title,
                author: fallback.author,
                cover: matchingBook.cover ?? fallback.cover,
                genre: matchingBook.genre ?? fallback.genre,
                description: matchingBook.description ?? fallback.description,
                rating: matchingBook.rating ?? fallback.rating,
              }
            : fallback;
        });

        setFavorites(books);
        setFavoritesApiError(
          results.some((result) => result.status === "rejected"),
        );
      })
      .finally(() => {
        if (!cancelled) setFavoritesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    getBestSellers(5)
      .then((books) => {
        if (!cancelled) setBestSellers(books);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleFavorites = favorites.length === 0 ? [] :
    Array.from({ length: Math.min(2, favorites.length) }, (_, offset) =>
      favorites[(favoriteIndex + offset) % favorites.length]
    );
  const featuredBook = favoriteFallbacks.find(book => book.id === "plein-ciel")!;
  const featured = favorites.find(book =>
    normalizeBookTitle(book.title) === normalizeBookTitle(featuredBook.title)
  ) ?? featuredBook;

  const nextFavorite = () => {
    if (favorites.length === 0) return;

    setFavoriteIndex(
      (previous) => (previous + 1) % favorites.length
    );
  };

  return (
    <main className="home">
        <Header />


      {/* ==================== HERO ==================== */}

      <section className="home-hero">

        <div className="hero-content">

          <span className="hero-label">
            À LA UNE <span>✦</span>
          </span>

          <h1>Plein Ciel</h1>

          <img
            className="hero-decoration"
            src="/title-star.svg"
            alt=""
          />

          <p>
            Un roman dystopique et poétique
            <br />
            sur la liberté, la mémoire
            <br />
            et le pouvoir des émotions.
          </p>

          <Link {...bookRoute(featured)} className="hero-button">
            Découvrir le livre <span>→</span>
          </Link>

        </div>

      </section>

      {/* ==================== COUPS DE CŒUR ==================== */}

      <section className="home-favorites home-section">

        <SectionTitle
          title="Mes coups de cœur"
          decoration="/flowers.svg"
          subtitle="Ces histoires qui restent, même après la dernière page."
        />

        <span className="home-loading-status" role="status" aria-live="polite">
          {favoritesLoading
            ? "Chargement des coups de cœur…"
            : favoritesApiError
              ? "Certains livres utilisent les informations enregistrées."
              : ""}
        </span>

        <div className="favorites-carousel">
          <div className="favorites-grid" key={favoriteIndex} aria-busy={favoritesLoading}>

            {favoritesLoading
              ? Array.from({ length: 2 }, (_, index) => <FavoriteSkeleton key={index} />)
              : visibleFavorites.map((book) => (
              <article
                className="favorite-card"
                key={book.id}
              >

                <div className="favorite-cover">
                  <Link {...bookRoute(book)} className="favorite-cover-link" aria-label={`Découvrir ${book.title}`}>
                  {book.cover && (
                    <img
                      src={book.cover}
                      alt={book.title}
                      loading="lazy"
                    />
                  )}
                  </Link>
                </div>

                <div className="favorite-content">

                  <span className="favorite-genre">
                    {book.genre ?? "Genre indisponible"}
                  </span>

                  <h3><Link {...bookRoute(book)} title={book.title}>{book.title}</Link></h3>

                  <span className="favorite-genre">
                    <AuthorLinks authors={book.author} />
                  </span>

                  <p title={getPlainDescription(book.description)}>{getPlainDescription(book.description)}</p>

                  <div className="favorite-rating-slot">
                  {book.rating !== undefined && (
                    <div
                      className="favorite-rating"
                      aria-label={`${book.rating.toFixed(1)} sur 5`}
                    >
                      <span className="rating-value">
                        {book.rating.toFixed(1)}
                      </span>

                      <div className="rating-stars">
                        <span className="rating-empty">
                          ★★★★★
                        </span>

                        <span
                          className="rating-filled"
                          style={{
                            width: `${book.rating / 5 * 100}%`,
                          }}
                        >
                          ★★★★★
                        </span>
                      </div>

                    </div>
                  )}
                  </div>

                </div>

              </article>
            ))}

          </div>

          <button
            type="button"
            className="favorites-next"
            onClick={nextFavorite}
            disabled={favoritesLoading || favorites.length <= 1}
            aria-label="Coups de cœur suivants"
          >
            →
          </button>

        </div>

      </section>

      {/* ==================== BEST SELLERS ==================== */}

      <section className="bestsellers-section">

    <SectionTitle title="Best-sellers actuels" />

      <span className="home-loading-status" role="status" aria-live="polite">
        {loading ? "Chargement des meilleures ventes…" : ""}
      </span>

      <div className="home-bestsellers-stage">
        <div className="bestsellers-grid" aria-busy={loading}>
          {loading
            ? Array.from({ length: 5 }, (_, index) => <BestsellerSkeleton key={index} />)
            : error || bestSellers.length === 0
              ? Array.from({ length: 5 }, (_, index) => <BestsellerSkeleton key={index} inactive />)
              : bestSellers.map((book) => (
                  <article
                    key={book.id}
                    className="bestseller-card runelia-author-card"
                    title={book.title}
                  >
                    <div className="bestseller-book-wrapper">
                      <div className="bestseller-book">
                        <img
                          src={book.cover || book.originalCover}
                          alt={book.title}
                          loading="lazy"
                          onError={(event) => {
                            const image = event.currentTarget;
                            if (!image.dataset.fallback && book.originalCover) {
                              image.dataset.fallback = "true";
                              image.src = book.originalCover;
                            }
                          }}
                        />
                      </div>
                    </div>
                    <div className="bestseller-info">
                      <h3><Link {...bookRoute(book)} className="runelia-book-stretched">{book.title}</Link></h3>
                      <p title={book.author}><AuthorLinks authors={book.author} /></p>
                    </div>
                  </article>
                ))}
        </div>
        {!loading && (error || bestSellers.length === 0) && (
          <p className="home-bestsellers-empty" role="status">
            Le classement est temporairement indisponible.
          </p>
        )}
      </div>

    <p className="bestsellers-source">
        Source : Apple Books France
    </p>

</section>

      {/* ==================== GENRES ==================== */}

      <section className="home-genres home-section">

        <SectionTitle
          title="Explorez de nouveaux univers"
          decoration="/sparkles.svg"
        />

        <div className="genres-grid">

          {genres.map((genre) => (
            <Link
              key={genre.className}
              to={genre.link}
              className={`genre-card ${genre.className}`}
              style={{
                backgroundImage: `url("${genre.image}")`,
              }}
            >

              <h3>
                {genre.title}
                <span>→</span>
              </h3>

            </Link>
          ))}

        </div>

      </section>

       <Footer />

    </main>
  );
}