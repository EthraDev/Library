import { useEffect, useState } from "react";
import "../styles/Home.css";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { getBestSellers, searchAppleBooks } from "../services/appleBooks";
import type { AppleBook, AppleBookFavorite } from "../types/AppleBook";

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

function normalizeBookTitle(title: string): string {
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

  const visibleFavorites = [
    favorites[favoriteIndex % favorites.length],
    favorites[(favoriteIndex + 1) % favorites.length],
  ].filter((book): book is AppleBookFavorite => book !== undefined);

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

          <a
            href="/books/plein-ciel"
            className="hero-button"
          >
            Découvrir le livre <span>→</span>
          </a>

        </div>

      </section>

      {/* ==================== COUPS DE CŒUR ==================== */}

      <section className="home-favorites home-section">

        <SectionTitle
          title="Mes coups de cœur"
          decoration="/flowers.svg"
          subtitle="Ces histoires qui restent, même après la dernière page."
        />

        {favoritesLoading && (
          <p className="bestsellers-message">
            Chargement des coups de cœur...
          </p>
        )}

        {favoritesApiError && (
          <p className="bestsellers-message" role="status">
            Les données Apple Books sont indisponibles pour certains titres ;
            les informations enregistrées sont affichées.
          </p>
        )}

        <div className="favorites-carousel">
          <div className="favorites-grid" key={favoriteIndex}>

            {visibleFavorites.map((book) => (
              <article
                className="favorite-card"
                key={book.id}
              >

                <div className="favorite-cover">
                  {book.cover && (
                    <img
                      src={book.cover}
                      alt={book.title}
                      loading="lazy"
                    />
                  )}
                </div>

                <div className="favorite-content">

                  <span className="favorite-genre">
                    {book.genre ?? "Genre indisponible"}
                  </span>

                  <h3>{book.title}</h3>

                  <span className="favorite-genre">
                    {book.author}
                  </span>

                  <p>{getPlainDescription(book.description)}</p>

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

              </article>
            ))}

          </div>

          {favorites.length > 1 && (
            <button
              className="favorites-next"
              onClick={nextFavorite}
              aria-label="Coups de cœur suivants"
            >
              →
            </button>
          )}

        </div>

      </section>

      {/* ==================== BEST SELLERS ==================== */}

      <section className="bestsellers-section">

    <SectionTitle title="Best-sellers actuels" />

      {loading && (
          <p className="bestsellers-message">
              Chargement des livres...
          </p>
      )}

      {error && (
          <p className="bestsellers-message">
              Le classement est indisponible.
          </p>
      )}

      <div className="bestsellers-grid">

          {bestSellers.map((book) => (
              <a
                  key={book.id}
                  href={book.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bestseller-card"
              >
                  <div className="bestseller-book-wrapper">

                      <div className="bestseller-book">
                          <img
                              src={book.cover}
                              alt={book.title}
                              loading="lazy"
                              onError={(event) => {
                                  const image = event.currentTarget;

                                  if (!image.dataset.fallback) {
                                      image.dataset.fallback = "true";
                                      image.src = book.originalCover;
                                  }
                              }}
                          />
                      </div>

                  </div>

                  <div className="bestseller-info">
                      <h3>{book.title}</h3>
                      <p>{book.author}</p>
                  </div>

              </a>
          ))}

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
            <a
              key={genre.className}
              href={genre.link}
              className={`genre-card ${genre.className}`}
              style={{
                backgroundImage: `url("${genre.image}")`,
              }}
            >

              <h3>
                {genre.title}
                <span>→</span>
              </h3>

            </a>
          ))}

        </div>

      </section>

       <Footer />

    </main>
  );
}