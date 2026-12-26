import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { getBookLink } from "../services/bookSearch";
import {
  dateValue, fetchAuthorCatalog, fetchAuthorProfile, popularityScore,
} from "../services/authorService";
import type { AuthorBook, AuthorCatalog, AuthorProfile } from "../services/authorService";
import "../styles/AuthorDetails.css";

const ROW_SIZE = 5;
const PAGE_SIZE = 10;
type Sort = "relevance" | "newest" | "oldest" | "title";
type LoadState = { key: string; loading: boolean; catalog?: AuthorCatalog; error?: boolean };
type ProfileState = { key: string; loading: boolean; profile: AuthorProfile | null };

const GENRE_RULES: { name: string; regex: RegExp }[] = [
  { name: "Fantasy", regex: /fantasy|fantaisie|fantastique|magie/i },
  { name: "Science-fiction", regex: /science[ -]?fiction|dystopi|space opera/i },
  { name: "Romance", regex: /romance|romantique|sentimental/i },
  { name: "Thriller", regex: /thriller|mystery|polici|suspense|crime/i },
  { name: "Horreur", regex: /horror|horreur/i },
  { name: "Jeunesse", regex: /young adult|juvenile|jeunesse|children/i },
  { name: "Littérature", regex: /literary|littérature|classics|classique/i },
  { name: "Manga & BD", regex: /manga|comic|graphic novel|bande dessinée/i },
  { name: "Historique", regex: /historical|historique/i },
  { name: "Non-fiction", regex: /non.fiction|essay|essai|biography|biographie/i },
];

function genresOf(book: AuthorBook) {
  return GENRE_RULES.filter(rule => rule.regex.test(book.genre ?? "")).map(rule => rule.name);
}

function Star() {
  return <svg viewBox="0 0 34 34" fill="none" aria-hidden="true">
    <path d="M17 1Q18 15 33 17Q18 19 17 33Q16 19 1 17Q16 15 17 1Z" fill="currentColor" />
    <path d="M10 10L24 24M24 10L10 24" stroke="currentColor" strokeWidth=".65" />
  </svg>;
}

function Divider() {
  return <svg className="author-divider" viewBox="0 0 180 22" fill="none" aria-hidden="true">
    <path d="M21 11H159" stroke="currentColor" strokeWidth=".75" />
    <path d="M13 1Q14 10 23 11Q14 12 13 21Q12 12 3 11Q12 10 13 1Z M167 1Q168 10 177 11Q168 12 167 21Q166 12 157 11Q166 10 167 1Z" fill="currentColor" />
  </svg>;
}

function Title({ children, id }: { children: string; id: string }) {
  return <h2 className="author-section-title" id={id}><Star />{children}</h2>;
}

function Portrait({ name, profile, loading }: { name: string; profile: AuthorProfile | null; loading: boolean }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toUpperCase()).join("");
  return <div className={`author-portrait${loading ? " author-shimmer" : ""}`}>
    {!loading && profile?.portrait && !failed
      ? <img src={profile.portrait} alt={`Portrait de ${name}`} onError={() => setFailed(true)} />
      : !loading && <div className="author-monogram" aria-hidden="true">
        <Star /><span>{initials || "?"}</span><Star />
      </div>}
  </div>;
}

function Cover({ book }: { book: AuthorBook }) {
  const [index, setIndex] = useState(0);
  const src = book.covers[index];
  return <div className="author-book-cover">
    {src ? <img src={src} alt={`Couverture de ${book.title}`} loading="lazy"
      onError={() => setIndex(value => value + 1)} />
      : <div className="author-cover-fallback" aria-hidden="true"><Star /><span>{book.title}</span></div>}
  </div>;
}

function BookCard({ book, index }: { book: AuthorBook; index: number }) {
  const year = book.date?.match(/^\d{4}/)?.[0];
  return <Link className="author-book-card" {...getBookLink(book)}
    style={{ animationDelay: `${Math.min(index, 9) * 35}ms` }} title={book.title}>
    <Cover key={book.covers.join("|")} book={book} />
    <div className="author-book-info">
      <h3>{book.title}</h3>
      <p>{year || "Date non renseignée"}{!book.frenchConfirmed ? " · Langue à confirmer" : ""}</p>
    </div>
  </Link>;
}

function SkeletonCard() {
  return <div className="author-book-card author-skeleton" aria-hidden="true">
    <div className="author-book-cover author-shimmer" />
    <div className="author-book-info"><span className="author-shimmer author-line" /><span className="author-shimmer author-line short" /></div>
  </div>;
}

function BookGrid({ books, loading, count = ROW_SIZE }: { books: AuthorBook[]; loading: boolean; count?: number }) {
  return <div className="author-book-grid">
    {loading
      ? Array.from({ length: count }, (_, index) => <SkeletonCard key={index} />)
      : books.map((book, index) => <BookCard key={`${book.source}-${book.id}`} book={book} index={index} />)}
  </div>;
}

function BookRow({ id, title, books, loading, empty }: {
  id: string; title: string; books: AuthorBook[]; loading: boolean; empty: string;
}) {
  return <section className="author-panel author-book-row" aria-labelledby={id} aria-busy={loading}>
    <Title id={id}>{title}</Title>
    {loading || books.length
      ? <BookGrid books={books.slice(0, ROW_SIZE)} loading={loading} />
      : <div className="author-empty" role="status">{empty}</div>}
  </section>;
}

export default function AuthorDetails() {
  const { name: param } = useParams<{ name: string }>();
  const name = (param ?? "").trim();
  const valid = name.length >= 2 && name.length <= 150;
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<LoadState>({ key: "", loading: true });
  const [profileState, setProfileState] = useState<ProfileState>({ key: "", loading: true, profile: null });
  const [filters, setFilters] = useState<{ key: string; genre: string; sort: Sort; visible: number }>({
    key: "", genre: "Tous", sort: "relevance", visible: PAGE_SIZE,
  });
  const [expandedBio, setExpandedBio] = useState<{ key: string; expanded: boolean }>({ key: "", expanded: false });

  const current = load.key === name ? load : { key: name, loading: valid };
  const profile = profileState.key === name ? profileState.profile : null;
  const profileLoading = valid && (profileState.key !== name || profileState.loading);
  const { genre, sort, visible } = filters.key === name ? filters
    : { genre: "Tous", sort: "relevance" as Sort, visible: PAGE_SIZE };

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoad({ key: name, loading: true });
    setProfileState({ key: name, loading: true, profile: null });
    void fetchAuthorCatalog(name, signal).then(catalog => {
      if (!signal.aborted) setLoad({ key: name, loading: false, catalog });
    }).catch(() => {
      if (!signal.aborted) setLoad({ key: name, loading: false, error: true });
    });
    void fetchAuthorProfile(name, signal).then(data => {
      if (!signal.aborted) setProfileState({ key: name, profile: data, loading: false });
    }).catch(() => {
      if (!signal.aborted) setProfileState({ key: name, profile: null, loading: false });
    });
    return () => controller.abort();
  }, [name, valid, attempt]);

  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [name]);

  const books = current.catalog?.books ?? [];
  const genres = useMemo(() => [...new Set(books.flatMap(genresOf))].sort((a, b) => a.localeCompare(b, "fr")), [books]);
  const popular = useMemo(() => [...books].sort((a, b) => popularityScore(b) - popularityScore(a)
    || Number(b.covers.length > 0) - Number(a.covers.length > 0)), [books]);
  const hasPopularity = popular.some(book => popularityScore(book) > 0);
  const featured = hasPopularity ? popular.filter(book => popularityScore(book) > 0) : popular;
  const latest = useMemo(() => books.filter(book => dateValue(book.date) > 0 && dateValue(book.date) <= Date.now())
    .sort((a, b) => dateValue(b.date) - dateValue(a.date)), [books]);
  const selected = useMemo(() => {
    const list = (genre === "Tous" ? [...books] : books.filter(book => genresOf(book).includes(genre)));
    if (sort === "title") return list.sort((a, b) => a.title.localeCompare(b.title, "fr"));
    if (sort === "newest" || sort === "oldest") return list.sort((a, b) => {
      const first = dateValue(a.date), second = dateValue(b.date);
      if (!first || !second) return Number(second > 0) - Number(first > 0);
      return sort === "newest" ? second - first : first - second;
    });
    return list.sort((a, b) => popularityScore(b) - popularityScore(a));
  }, [books, genre, sort]);

  const error = current.error || current.catalog?.unavailable;
  const bioOpen = expandedBio.key === name && expandedBio.expanded;

  return <div className="author-page">
    <Header />
    <main className="author-main">
      <Link to="/discover" className="author-back">← Découvrir les livres</Link>
      {!valid ? <div className="author-empty" role="alert">Auteur non renseigné.</div> : <>
        <section className="author-hero" aria-labelledby="author-name">
          <Portrait key={`${name}:${profile?.portrait ?? ""}`} name={name} profile={profile} loading={profileLoading} />
          <div className="author-hero-info">
            <h1 id="author-name">{name}</h1>
            <Divider />
            {current.loading ? <div className="author-tags"><span className="author-shimmer author-tag-skeleton" /><span className="author-shimmer author-tag-skeleton" /></div>
              : genres.length > 0 && <div className="author-tags">{genres.slice(0, 4).map(tag => <button key={tag}
                type="button" className="author-tag" onClick={() => {
                  setFilters({ key: name, genre: tag, sort, visible: PAGE_SIZE });
                  document.getElementById("author-works")?.scrollIntoView({ behavior: "smooth" });
                }}>{tag}</button>)}</div>}
            {(profile?.birthDate || profile?.deathDate) && <p className="author-dates">
              {profile.birthDate && <>Naissance : {profile.birthDate}</>}
              {profile.birthDate && profile.deathDate && " · "}
              {profile.deathDate && <>Décès : {profile.deathDate}</>}
            </p>}
            {profileLoading ? <div className="author-bio-skeleton" aria-hidden="true">
              <span className="author-shimmer author-line" /><span className="author-shimmer author-line" /><span className="author-shimmer author-line short" />
            </div> : profile?.biography ? <>
              <p className={`author-biography${bioOpen ? " is-expanded" : ""}`}>{profile.biography}</p>
              {profile.biography.length > 280 && <button className="author-text-button" type="button" aria-expanded={bioOpen}
                onClick={() => setExpandedBio({ key: name, expanded: !bioOpen })}>{bioOpen ? "Lire moins" : "Lire la suite"}</button>}
            </> : !current.loading && <p className="author-overview">Retrouvez les ouvrages disponibles de {name}.</p>}
            {profile?.sourceUrl && <a className="author-profile-source" href={profile.sourceUrl} target="_blank" rel="noreferrer">Source du profil : Open Library (langue d’origine)</a>}
          </div>
        </section>

        {!current.loading && error ? <section className="author-panel author-empty" role="alert">
          <p>Les données de cet auteur sont temporairement indisponibles.</p>
          <button type="button" className="author-action" onClick={() => setAttempt(value => value + 1)}>Réessayer</button>
        </section> : <>
          <BookRow id="author-popular" title={current.loading || hasPopularity ? "Les incontournables" : "À découvrir"}
            books={featured} loading={current.loading} empty="Aucun ouvrage disponible pour le moment." />
          <BookRow id="author-recent" title="Les dernières parutions" books={latest} loading={current.loading}
            empty="Aucune date de parution disponible pour le moment." />

          <section className="author-panel author-works" id="author-works" aria-labelledby="author-works-title" aria-busy={current.loading}>
            <Title id="author-works-title">Toutes ses œuvres</Title>
            <div className="author-controls">
              <div className="author-filters" aria-label="Filtrer par genre">
                {["Tous", ...genres].map(option => <button key={option} type="button" className={`author-filter${genre === option ? " is-active" : ""}`}
                  aria-pressed={genre === option} disabled={current.loading}
                  onClick={() => setFilters({ key: name, genre: option, sort, visible: PAGE_SIZE })}>{option}</button>)}
              </div>
              <label className="author-sort">Trier par
                <select value={sort} disabled={current.loading} onChange={event => setFilters({ key: name, genre, sort: event.target.value as Sort, visible: PAGE_SIZE })}>
                  <option value="relevance">Popularité disponible</option>
                  <option value="newest">Plus récents</option>
                  <option value="oldest">Plus anciens</option>
                  <option value="title">Titre (A-Z)</option>
                </select>
              </label>
            </div>
            <p className="author-count" role="status">{current.loading ? "Chargement des œuvres…" : `${selected.length} ouvrage${selected.length === 1 ? "" : "s"} trouvé${selected.length === 1 ? "" : "s"}`}</p>
            {current.loading || selected.length > 0
              ? <BookGrid books={selected.slice(0, visible)} loading={current.loading} count={PAGE_SIZE} />
              : <div className="author-empty">Aucun ouvrage correspondant à ce filtre.</div>}
            {!current.loading && selected.length > visible && <div className="author-more">
              <button className="author-action" type="button" onClick={() => setFilters({ key: name, genre, sort, visible: visible + PAGE_SIZE })}>Afficher plus de livres</button>
            </div>}
            <p className="author-source">Google Books · Apple Books France{books.some(book => !book.frenchConfirmed) ? " · Certaines langues Apple ne sont pas confirmées" : ""}. Bibliographie selon les catalogues disponibles.{hasPopularity ? " Popularité selon les avis Google et le classement Apple disponible." : ""}</p>
          </section>
        </>}
      </>}
    </main>
    <Footer />
  </div>;
}
