import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getBookLink, searchBooks, searchUrl } from "../services/bookSearch";
import type { SearchBook } from "../services/bookSearch";
import { authorUrl, normalizeAuthor } from "../services/authorService";
import { authorInitials, canSearchAuthors, mergeAuthorSuggestions, searchAuthors } from "../services/authorSearch";
import type { AuthorSuggestion } from "../services/authorSearch";
import "../styles/BookSearch.css";

export function SearchIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" />
    <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>;
}

export function SearchCover({ book }: { book: SearchBook }) {
  const [index, setIndex] = useState(0);
  const cover = book.covers[index];

  return <div className="book-search-cover">
    {cover ? <img src={cover} alt="" loading="lazy"
      onError={() => setIndex(value => value + 1)} />
      : <div className="book-search-cover-fallback" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
          <path d="M16 1 Q17 14 31 16 Q17 18 16 31 Q15 18 1 16 Q15 14 16 1Z" fill="currentColor" />
        </svg>
        <span>{book.title}</span>
      </div>}
  </div>;
}

type Suggestions = {
  query: string;
  books: SearchBook[];
  authors: AuthorSuggestion[];
  booksLoading: boolean;
  authorsLoading: boolean;
  bookError: boolean;
  authorError: boolean;
};

type SuggestionOption =
  | { kind: "author"; id: string; author: AuthorSuggestion }
  | { kind: "book"; id: string; book: SearchBook };

const EMPTY: Suggestions = {
  query: "", books: [], authors: [], booksLoading: false, authorsLoading: false,
  bookError: false, authorError: false,
};

export function AuthorAvatar({ name }: { name: string }) {
  return <span className="book-search-author-avatar" aria-hidden="true">
    {authorInitials(name)}
  </span>;
}

export default function BookSearch() {
  const navigate = useNavigate();
  const location = useLocation();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [result, setResult] = useState<Suggestions>(EMPTY);
  const term = query.trim();
  const canSearch = term.length >= 2;
  const authorEligible = canSearchAuthors(term);
  const current = result.query === term ? result : {
    ...EMPTY, query: term, booksLoading: canSearch, authorsLoading: authorEligible,
  };
  const dropdownOpen = open && canSearch;
  const authors = mergeAuthorSuggestions(term, current.books, current.authors).slice(0, 4);
  const options: SuggestionOption[] = dropdownOpen ? [
    ...authors.map(author => ({ kind: "author" as const, id: `author:${normalizeAuthor(author.name)}`, author })),
    ...current.books.slice(0, 5).map(book => ({ kind: "book" as const, id: `book:${book.source}:${book.id}`, book })),
  ] : [];
  const activeIndex = options.findIndex(option => option.id === active);
  const loading = current.booksLoading || current.authorsLoading;

  useEffect(() => {
    setOpen(false);
    setActive(null);
    setQuery(location.pathname === "/search" ? new URLSearchParams(location.search).get("q") || "" : "");
  }, [location.pathname, location.search]);

  // Une seule recherche de livres et une recherche d'auteurs, indépendantes.
  // Une panne de l'un des catalogues ne bloque pas l'autre.
  useEffect(() => {
    if (!dropdownOpen) return;

    const controller = new AbortController();
    const { signal } = controller;

    setResult({ ...EMPTY, query: term, booksLoading: true, authorsLoading: authorEligible });
    setActive(null);

    const debounce = window.setTimeout(() => {
      const update = (patch: Partial<Suggestions>) => {
        if (!signal.aborted) setResult(previous => previous.query === term ? { ...previous, ...patch } : previous);
      };
      void searchBooks(term, { pageSize: 10, signal })
        .then(response => update({ books: response.books, booksLoading: false }))
        .catch(() => update({ booksLoading: false, bookError: true }));

      if (authorEligible) {
        void searchAuthors(term, signal)
          .then(items => update({ authors: items, authorsLoading: false }))
          .catch(() => update({ authorsLoading: false, authorError: true }));
      }
    }, 350);

    return () => {
      window.clearTimeout(debounce);
      controller.abort();
    };
  }, [term, dropdownOpen, authorEligible]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  function close() {
    setOpen(false);
    setActive(null);
  }

  function openResults() {
    close();
    navigate(searchUrl(term), { state: { focusSearch: true } });
  }

  function optionLink(option: SuggestionOption) {
    return option.kind === "author" ? { to: authorUrl(option.author.name) } : getBookLink(option.book);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dropdownOpen && activeIndex >= 0) {
      const link = optionLink(options[activeIndex]);
      close();
      navigate(link.to, { state: "state" in link ? link.state : undefined });
    } else {
      openResults();
    }
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      close();
      return;
    }
    if (!canSearch) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!options.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = activeIndex < 0 && direction < 0
        ? options.length - 1
        : (activeIndex + direction + options.length) % options.length;
      setActive(options[next].id);
    }
  }

  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, id]);

  const status = options.length === 0
    ? loading ? "Recherche en cours…" : current.bookError && (!authorEligible || current.authorError)
      ? "Suggestions temporairement indisponibles." : "Aucun livre ni auteur correspondant."
    : loading ? "Recherche en cours…" : "";

  const renderOption = (option: SuggestionOption, index: number) => (
    <Link
      key={option.id}
      {...optionLink(option)}
      className={`book-search-suggestion${option.kind === "author" ? " book-search-author-option" : ""}${activeIndex === index ? " is-active" : ""}`}
      id={`${id}-option-${index}`}
      role="option"
      tabIndex={-1}
      aria-selected={activeIndex === index}
      onMouseEnter={() => setActive(option.id)}
      onClick={close}
    >
      {option.kind === "author" ? <>
        <AuthorAvatar name={option.author.name} />
        <span className="book-search-suggestion-info">
          <strong>{option.author.name}</strong>
          <span>Fiche auteur</span>
        </span>
      </> : <>
        <SearchCover key={option.book.covers.join("|")} book={option.book} />
        <span className="book-search-suggestion-info">
          <strong>{option.book.title}</strong>
          <span>{option.book.authors.join(", ") || "Auteur non renseigné"}</span>
          {!option.book.frenchConfirmed && <small>Apple Books France · langue à confirmer</small>}
        </span>
      </>}
      <span className="book-search-suggestion-arrow" aria-hidden="true">›</span>
    </Link>
  );

  return (
    <div ref={root} className="book-search-widget" onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) close();
    }}>
      <form className="book-search-form" role="search" aria-label="Rechercher un livre ou un auteur" onSubmit={submit}>
        <input
          ref={inputRef}
          className="book-search-input"
          type="search"
          placeholder="Un livre, un auteur…"
          aria-label="Titre, auteur ou ISBN"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={dropdownOpen}
          aria-controls={dropdownOpen ? `${id}-list` : undefined}
          aria-activedescendant={dropdownOpen && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          autoComplete="off"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={event => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(null);
          }}
          onKeyDown={keyDown}
        />
        {query && <button className="book-search-clear" type="button" aria-label="Effacer la recherche"
          onClick={() => {
            setQuery("");
            setActive(null);
            inputRef.current?.focus();
          }}>×</button>}
        {/* Un clic sur la loupe ouvre toujours la page de recherche,
            même sans saisie. Entrée peut ouvrir une suggestion sélectionnée. */}
        <button className="book-search-submit" type="button" aria-label="Ouvrir la recherche" onClick={openResults}>
          <SearchIcon />
        </button>
        <button type="submit" className="book-search-hidden-submit" tabIndex={-1} aria-hidden="true">Rechercher</button>
      </form>

      {dropdownOpen && <div className="book-search-dropdown">
        {status && <p className="book-search-status" role="status">{status}</p>}

        <div id={`${id}-list`} className="book-search-options" role="listbox" aria-label="Suggestions de livres et d’auteurs" aria-busy={loading}>
          {authors.length > 0 && <>
            <div className="book-search-group-label" role="presentation">Auteurs</div>
            {options.slice(0, authors.length).map(renderOption)}
          </>}
          {current.books.length > 0 && <>
            <div className="book-search-group-label" role="presentation">Livres</div>
            {options.slice(authors.length).map((option, index) => renderOption(option, authors.length + index))}
          </>}
          {loading && options.length === 0 && Array.from({ length: 3 }, (_, index) =>
            <div className="book-search-suggestion book-search-skeleton" aria-hidden="true" key={index}>
              <span className="book-search-skeleton-cover" />
              <span className="book-search-skeleton-text"><span /><span /></span>
            </div>)}
        </div>

        <Link className="book-search-all" to={searchUrl(term)} state={{ focusSearch: true }} onClick={close}>
          Voir tous les résultats <span aria-hidden="true">→</span>
        </Link>
      </div>}
    </div>
  );
}
