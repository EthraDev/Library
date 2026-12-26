import AuthorLinks from "../components/AuthorLinks";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { AuthorAvatar, SearchCover, SearchIcon } from "../components/BookSearch";
import { authorUrl } from "../services/authorService";
import { canSearchAuthors, mergeAuthorSuggestions, searchAuthors } from "../services/authorSearch";
import type { AuthorSuggestion } from "../services/authorSearch";
import { getBookLink, parseSearchType, searchBooks, searchUrl, searchValidation, SEARCH_PAGE_SIZE } from "../services/bookSearch";
import type { SearchBook, SearchResponse, SearchType } from "../services/bookSearch";
import "../styles/BookSearch.css";

const TYPES: { value: SearchType; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "title", label: "Titres" },
  { value: "author", label: "Auteurs" },
  { value: "isbn", label: "ISBN" },
];

type ResultState = { key: string; loading: boolean; result?: SearchResponse; error?: string };
type AuthorState = { key: string; loading: boolean; authors: AuthorSuggestion[]; error: boolean };

function focusSearchInput(input: HTMLInputElement | null) {
  if (!input) return;
  input.focus({ preventScroll: true });
  const end = input.value.length;
  input.setSelectionRange(end, end);
}

function ResultsForm({ query, type, focusRequest }: { query: string; type: SearchType; focusRequest: unknown }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(query);
  const placeholders: Record<SearchType, string> = {
    all: "Un titre, un auteur ou un ISBN…",
    title: "Rechercher par titre…",
    author: "Rechercher un auteur…",
    isbn: "Rechercher un ISBN…",
  };

  useEffect(() => { setDraft(query); }, [query]);

  // En arrivant depuis l'icône du header, le champ de la PAGE reçoit le focus.
  // Le composant reste monté pendant une recherche : le curseur n'est pas perdu.
  useEffect(() => { focusSearchInput(inputRef.current); }, []);
  useEffect(() => {
    if (focusRequest) focusSearchInput(inputRef.current);
  }, [focusRequest]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim().length >= 2) {
      focusSearchInput(inputRef.current);
      navigate(searchUrl(draft, type));
    }
  }

  return <>
    <form className="search-page-form" role="search" onSubmit={submit}>
      <SearchIcon size={22} />
      <input ref={inputRef} type="search" value={draft} aria-label="Rechercher un livre ou un auteur"
        placeholder={placeholders[type]} autoComplete="off" autoFocus
        onChange={event => setDraft(event.target.value)} />
      {draft && <button className="search-page-clear" type="button" aria-label="Effacer" onClick={() => {
        setDraft("");
        focusSearchInput(inputRef.current);
      }}>×</button>}
      <button className="search-page-submit" type="submit" disabled={draft.trim().length < 2}>Rechercher</button>
    </form>
    <nav className="search-page-filters" aria-label="Type de recherche">
      {TYPES.map(item => <Link key={item.value} to={searchUrl(draft, item.value)}
        className={`search-page-pill${item.value === type ? " is-active" : ""}`}
        aria-current={item.value === type ? "page" : undefined}>{item.label}</Link>)}
    </nav>
  </>;
}

function ResultCard({ book, index }: { book: SearchBook; index: number }) {
  return <article className="search-result-card runelia-author-card"
    style={{ animationDelay: `${Math.min(index, 7) * 40}ms` }}>
    <SearchCover key={book.covers.join("|")} book={book} />
    <div className="search-result-info">
      <h2><Link {...getBookLink(book)} className="runelia-book-stretched">{book.title}</Link></h2>
      <p><AuthorLinks authors={book.authors} /></p>
      {!book.frenchConfirmed
        ? <span className="search-result-language">Apple Books France · langue à confirmer</span>
        : book.date && <span className="search-result-year">{book.date.slice(0, 4)}</span>}
    </div>
  </article>;
}

function SkeletonCard() {
  return <div className="search-result-card search-result-skeleton" aria-hidden="true">
    <div className="book-search-cover search-result-shimmer" />
    <div className="search-result-info">
      <span className="search-result-shimmer search-result-line" />
      <span className="search-result-shimmer search-result-line is-short" />
      <span className="search-result-shimmer search-result-line is-small" />
    </div>
  </div>;
}

function AuthorCard({ author }: { author: AuthorSuggestion }) {
  return <Link className="search-author-result" to={authorUrl(author.name)}>
    <AuthorAvatar name={author.name} />
    <span className="search-author-result-info">
      <strong>{author.name}</strong>
      <span>Découvrir l’auteur</span>
    </span>
    <span className="search-author-result-arrow" aria-hidden="true">›</span>
  </Link>;
}

function AuthorSkeleton() {
  return <div className="search-author-result search-author-skeleton" aria-hidden="true">
    <span className="book-search-author-avatar search-result-shimmer" />
    <span className="search-author-result-info">
      <span className="search-result-shimmer search-result-line" />
      <span className="search-result-shimmer search-result-line is-short" />
    </span>
  </div>;
}

function AuthorsPanel({ authors, loading, error, query, onlyAuthors, retry }: {
  authors: AuthorSuggestion[]; loading: boolean; error: boolean; query: string; onlyAuthors: boolean; retry: () => void;
}) {
  const shown = onlyAuthors ? authors : authors.slice(0, 4);
  return <section className="search-page-results search-authors-panel" aria-labelledby="author-results-title" aria-busy={loading}>
    <div className="search-results-heading">
      <h2 id="author-results-title">{onlyAuthors ? `Auteurs pour « ${query} »` : "Auteurs"}</h2>
      <p role="status">{loading ? "Recherche en cours…" : `${authors.length} auteur${authors.length === 1 ? "" : "s"} trouvé${authors.length === 1 ? "" : "s"}`}</p>
    </div>
    {shown.length || loading ? <div className="search-author-grid">
      {shown.length ? shown.map(author => <AuthorCard key={author.name} author={author} />)
        : Array.from({ length: 4 }, (_, index) => <AuthorSkeleton key={index} />)}
    </div> : <div className="search-page-empty" role="status">
      <SearchIcon size={34} />
      <strong>{error ? "Recherche indisponible" : "Aucun auteur trouvé"}</strong>
      <p>{error ? "Réessaie dans un instant." : "Essaie son nom complet ou une partie de son nom."}</p>
      {error && <button type="button" onClick={retry}>Réessayer</button>}
    </div>}
    {!onlyAuthors && authors.length > shown.length && <Link className="search-author-more" to={searchUrl(query, "author")}>Voir tous les auteurs →</Link>}
  </section>;
}

export default function SearchResults() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const query = (params.get("q") ?? "").trim();
  const type = parseSearchType(params.get("type"));
  const rawPage = Number(params.get("page") ?? "1");
  const page = type === "author" ? 1 : Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 1000) : 1;
  const validation = query ? searchValidation(query, type) : null;
  const valid = Boolean(query && !validation);
  const key = JSON.stringify([query, type, page]);
  const authorEligible = valid && (type === "all" || type === "author") && page === 1 && canSearchAuthors(query);
  // Même recherche de titres et auteurs qu'auparavant pour identifier les
  // auteurs du catalogue francophone, même si Open Library ne les connaît pas.
  const bookSearchType = type === "author" ? "all" : type;
  const navigationState = location.state as { focusSearch?: boolean } | null;

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ResultState>({ key: "", loading: true });
  const [authorState, setAuthorState] = useState<AuthorState>({ key: "", loading: true, authors: [], error: false });
  const current: ResultState = state.key === key ? state : { key, loading: valid };
  const authorCurrent: AuthorState = authorState.key === key ? authorState
    : { key, loading: authorEligible, authors: [], error: false };

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const { signal } = controller;

    setState({ key, loading: true });
    void searchBooks(query, { type: bookSearchType, page, pageSize: SEARCH_PAGE_SIZE, signal })
      .then(result => {
        if (!signal.aborted) setState({ key, loading: false, result });
      })
      .catch(() => {
        if (!signal.aborted) setState({ key, loading: false, error: "La recherche est temporairement indisponible. Réessaie dans un instant." });
      });

    if (authorEligible) {
      setAuthorState({ key, loading: true, authors: [], error: false });
      void searchAuthors(query, signal)
        .then(authors => {
          if (!signal.aborted) setAuthorState({ key, loading: false, authors, error: false });
        })
        .catch(() => {
          if (!signal.aborted) setAuthorState({ key, loading: false, authors: [], error: true });
        });
    } else {
      setAuthorState({ key, loading: false, authors: [], error: false });
    }
    return () => controller.abort();
  }, [query, bookSearchType, page, key, attempt, valid, authorEligible]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [query, type, page]);

  const books = current.result?.books ?? [];
  const authors = authorEligible ? mergeAuthorSuggestions(query, books, authorCurrent.authors) : [];
  const authorLoading = authorEligible && (authorCurrent.loading || current.loading);

  return <div className="search-page">
    <Header />
    <main className="search-page-main">
      <div className="search-page-heading">
        <h1>Rechercher un livre ou un auteur</h1>
        <svg className="search-page-divider" viewBox="0 0 152 22" width="145" height="22" fill="none" aria-hidden="true">
          <path d="M23 11H129" stroke="currentColor" strokeWidth=".8" />
          <path d="M15 3 Q16 10 23 11 Q16 12 15 19 Q14 12 7 11 Q14 10 15 3Z M137 3 Q138 10 145 11 Q138 12 137 19 Q136 12 129 11 Q136 10 137 3Z" fill="currentColor" />
        </svg>
      </div>

      <ResultsForm query={query} type={type} focusRequest={navigationState?.focusSearch ? navigationState : null} />

      {!query || validation ? <div className="search-page-empty" role="status">
        <SearchIcon size={38} />
        <p>{validation || "Saisis le titre, le nom d’un auteur ou l’ISBN d’un livre."}</p>
      </div> : <>
        {(type === "author" || authors.length > 0) && <AuthorsPanel authors={authors} loading={authorLoading}
          error={Boolean(authorCurrent.error && current.error)} query={query} onlyAuthors={type === "author"} retry={() => setAttempt(value => value + 1)} />}

        {type !== "author" && <section className="search-page-results" aria-busy={current.loading} aria-labelledby="search-results-title">
          <div className="search-results-heading">
            <h2 id="search-results-title">Livres pour « {query} »</h2>
            <p role="status" aria-live="polite">
              {current.loading ? "Recherche en cours…" : current.error ? "Recherche indisponible"
                : `${books.length} livre${books.length > 1 ? "s" : ""} affiché${books.length > 1 ? "s" : ""}`}
            </p>
          </div>

          {current.error ? <div className="search-page-empty">
            <p role="alert">{current.error}</p>
            <button type="button" onClick={() => setAttempt(value => value + 1)}>Réessayer</button>
          </div>
            : current.loading ? <div className="search-results-grid">
              {Array.from({ length: SEARCH_PAGE_SIZE }, (_, index) => <SkeletonCard key={index} />)}
            </div>
            : books.length ? <div className="search-results-grid">
              {books.map((book, index) => <ResultCard key={`${book.source}-${book.id}`} book={book} index={index} />)}
            </div>
            : <div className="search-page-empty" role="status">
              <SearchIcon size={36} />
              <strong>Aucun livre trouvé</strong>
              <p>{authors.length ? "Tu peux ouvrir la fiche auteur ci-dessus." : "Essaie un titre plus court, le nom de l’auteur ou l’ISBN."}</p>
              {type !== "all" && <Link to={searchUrl(query)}>Chercher dans tous les résultats</Link>}
            </div>}

          {!current.loading && !current.error && current.result && <>
            <p className="search-results-source">
              {current.result.source === "apple"
                ? "Source : Apple Books France · certaines langues ne sont pas confirmées"
                : "Source : Google Books · éditions françaises"}
            </p>
            {(page > 1 || current.result.hasNext) && <nav className="search-page-pagination" aria-label="Pagination">
              {page > 1
                ? <Link to={searchUrl(query, type, page - 1)}>← Précédent</Link>
                : <span aria-disabled="true">← Précédent</span>}
              <span className="search-page-number">Page {page}</span>
              {current.result.hasNext
                ? <Link to={searchUrl(query, type, page + 1)}>Suivant →</Link>
                : <span aria-disabled="true">Suivant →</span>}
            </nav>}
          </>}
        </section>}
      </>}
    </main>
    <Footer />
  </div>;
}
