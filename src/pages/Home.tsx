import { useEffect, useState } from "react";
import "../styles/Home.css";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { getBestSellers } from "../services/appleBooks";
import type { AppleBook } from "../types/AppleBook";

const favorites = [
  {
    id: 1,
    title: "Les Furtifs",
    author: "Alain Damasio",
    genre: "Science-fiction · Dystopie",
    description:
      "Un univers singulier qui questionne notre rapport à la liberté.",
    image: "",
    rating: 4.5,
  },
  {
    id: 2,
    author: "Runelia",
    title: "La Dynastie des marchands d'émotions",
    genre: "Fantastique · Émotions",
    description:
      "Un roman fascinant où les émotions deviennent une véritable monnaie.",
    image: "",
    rating: 5,
  },
  {
    id: 3,
    title: "Plein Ciel",
    author: "Runelia",
    genre: "Dystopie · Fantasy",
    description:
      "Un roman dystopique et poétique sur la liberté, la mémoire et le pouvoir des émotions.",
    image: "",
    rating: 5,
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
  decoration: string;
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
        <img
          src={decoration}
          className="title-decoration"
          alt=""
        />

        <h2>{title}</h2>

        <img
          src={decoration}
          className="title-decoration decoration-reversed"
          alt=""
        />
      </div>

      {subtitle && (
        <p className="home-section-subtitle">
          {subtitle}
        </p>
      )}

    </div>
  );
}

export default function Home() {
  const [favoriteIndex, setFavoriteIndex] = useState(0);
  const [bestSellers, setBestSellers] = useState<AppleBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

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
    favorites[favoriteIndex],
    favorites[(favoriteIndex + 1) % favorites.length],
  ];

  const nextFavorite = () => {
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

        <div className="favorites-carousel">

          <div className="favorites-grid">

            {visibleFavorites.map((book) => (
              <article
                className="favorite-card"
                key={book.id}
              >

                <div className="favorite-cover">
                  {book.image && (
                    <img
                      src={book.image}
                      alt={book.title}
                      loading="lazy"
                    />
                  )}
                </div>

                <div className="favorite-content">

                  <span className="favorite-genre">
                    {book.genre}
                  </span>

                  <h3>{book.title}</h3>

                  <span className="favorite-genre">
                    {book.author}
                  </span>

                  <p>{book.description}</p>

                  <div
                    className="favorite-rating"
                    aria-label={`${book.rating} sur 5`}
                  >
                    <span className="rating-value">
                      {book.rating}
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

                </div>

              </article>
            ))}

          </div>

          <button
            className="favorites-next"
            onClick={nextFavorite}
            aria-label="Coups de cœur suivants"
          >
            →
          </button>

        </div>

      </section>

      {/* ==================== BEST SELLERS ==================== */}

      <section className="home-bestsellers home-section">

        <p className="bestsellers-intro">
          Vos futures lectures...
        </p>

        <SectionTitle
          title="BEST SELLER ACTUELS"
          decoration="/title-star.svg"
        />

        {loading && <p>Chargement des livres...</p>}

        {error && <p>Le classement est indisponible.</p>}

        <div className="bestsellers-grid">
          {bestSellers.map((book) => (
            <a
              key={book.id}
              href={book.url}
              target="_blank"
              rel="noopener noreferrer"
              className="bestseller-card"
            >
              <div className="bestseller-cover">
                <img
                  src={book.cover}
                  alt={`Couverture de ${book.title}`}
                  loading="lazy"
                />
              </div>
              <h3>{book.title}</h3>
              <p>{book.author}</p>
            </a>
          ))}
        </div>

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