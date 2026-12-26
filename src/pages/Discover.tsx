import AuthorLinks from "../components/AuthorLinks";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { getBestSellers } from "../services/appleBooks";
import "../styles/Discover.css";

type Subgenre = {
  id: string;
  label: string;
  subject: string;
  keywords: string[];
};

type Genre = {
  id: string;
  label: string;
  title: string;
  heading: string;
  subject: string;
  keyword: string;
  chart?: string;
  aliases: RegExp;
  subgenres: Subgenre[];
};

const sub = (id: string, label: string, subject: string, ...keywords: string[]): Subgenre =>
  ({ id, label, subject, keywords });

// Les filtres sont définis ici ; les ouvrages sont récupérés dynamiquement.
// Google Books ne fournit pas un arbre exhaustif et fiable de sous-genres.
const GENRES: Genre[] = [
  {
    id: "fantasy", label: "Fantasy", title: "Tous les livres Fantasy",
    heading: "Les incontournables de la Fantasy",
    subject: "Fantasy", keyword: "roman fantasy", chart: "speculative",
    aliases: /\b(fantasy|fantastique|romantasy|merveilleux)\b/,
    subgenres: [
      sub("high-fantasy", "High fantasy", "Fantasy / Epic", "high fantasy", "fantasy épique"),
      sub("urban-fantasy", "Urban fantasy", "Fantasy / Urban", "urban fantasy", "fantasy urbaine"),
      sub("romantasy", "Romantasy", "Fantasy / Romance", "romantasy", "fantasy romantique"),
      sub("dark-fantasy", "Dark fantasy", "Fantasy / Dark Fantasy", "dark fantasy", "fantasy sombre"),
      sub("cozy-fantasy", "Cozy fantasy", "Fantasy / Cozy", "cozy fantasy", "cosy fantasy"),
      sub("historical-fantasy", "Fantasy historique", "Fantasy / Historical", "fantasy historique", "historical fantasy"),
      sub("low-fantasy", "Low fantasy", "Low Fantasy", "low fantasy"),
    ],
  },
  {
    id: "romance", label: "Romance", title: "Tous les livres Romance",
    heading: "Les incontournables de la Romance",
    subject: "Romance", keyword: "roman romance", chart: "romance",
    aliases: /\b(romance|romantique|romantasy|romantic|love stories|roman d amour)\b/,
    subgenres: [
      sub("contemporary", "Contemporaine", "Romance / Contemporary", "romance contemporaine", "new romance"),
      sub("dark-romance", "Dark romance", "Romance / Dark Romance", "dark romance"),
      sub("romantasy", "Romantasy", "Fantasy / Romance", "romantasy", "fantasy romantique"),
      sub("new-adult", "New adult", "Romance / New Adult", "new adult", "new romance"),
      sub("historical-romance", "Historique", "Romance / Historical", "romance historique", "historical romance"),
      sub("romcom", "Comédie romantique", "Romance / Romantic Comedy", "comédie romantique", "romcom"),
      sub("slow-burn", "Slow burn", "Romance", "slow burn romance"),
    ],
  },
  {
    id: "science-fiction", label: "Science-fiction", title: "Tous les livres Science-fiction",
    heading: "Les incontournables de la Science-fiction",
    subject: "Science Fiction", keyword: "roman science-fiction", chart: "speculative",
    aliases: /\b(science fiction|sci fi|sf|dystopie|dystopian|dystopia|cyberpunk|space opera|post apocalyptique|post apocalyptic|anticipation)\b/,
    subgenres: [
      sub("dystopie", "Dystopie", "Dystopian", "dystopie", "roman dystopique"),
      sub("space-opera", "Space opera", "Science Fiction / Space Opera", "space opera"),
      sub("cyberpunk", "Cyberpunk", "Science Fiction / Cyberpunk", "cyberpunk"),
      sub("post-apocalyptique", "Post-apocalyptique", "Science Fiction / Apocalyptic & Post-Apocalyptic", "post-apocalyptique", "post apocalypse"),
      sub("anticipation", "Anticipation", "Science Fiction", "roman d’anticipation", "science-fiction anticipation"),
      sub("hard-sf", "Hard science-fiction", "Science Fiction / Hard Science Fiction", "hard science-fiction", "hard sf"),
      sub("voyage-temporel", "Voyage temporel", "Science Fiction / Time Travel", "voyage temporel", "voyage dans le temps"),
    ],
  },
  {
    id: "thriller", label: "Thriller", title: "Tous les livres Thriller",
    heading: "Les incontournables du Thriller",
    subject: "Thrillers", keyword: "roman thriller", chart: "mystery",
    aliases: /\b(thriller|thrillers|suspense|psychological|psychologique)\b/,
    subgenres: [
      sub("psychologique", "Psychologique", "Thrillers / Psychological", "thriller psychologique"),
      sub("domestique", "Domestic thriller", "Thrillers / Domestic", "thriller domestique", "domestic thriller"),
      sub("crime", "Crime", "Thrillers / Crime", "thriller criminel", "roman crime"),
      sub("judiciaire", "Judiciaire", "Thrillers / Legal", "thriller judiciaire", "polar judiciaire"),
      sub("espionnage", "Espionnage", "Thrillers / Espionage", "thriller espionnage", "roman espionnage"),
      sub("suspense", "Suspense", "Thrillers / Suspense", "roman suspense"),
    ],
  },
  {
    id: "policier", label: "Policier", title: "Tous les romans policiers",
    heading: "Les incontournables du Policier",
    subject: "Mystery & Detective", keyword: "roman policier", chart: "mystery",
    aliases: /\b(policier|policiers|polar|polars|detective|mystery|mysteries|crime|enquete|enquetes)\b/,
    subgenres: [
      sub("cosy-mystery", "Cosy mystery", "Mystery & Detective / Cozy", "cosy mystery", "cozy mystery"),
      sub("noir", "Roman noir", "Mystery & Detective / Hard-Boiled", "roman noir", "polar noir"),
      sub("enquete", "Enquête", "Mystery & Detective / Police Procedural", "enquête policière"),
      sub("historique", "Policier historique", "Mystery & Detective / Historical", "polar historique"),
    ],
  },
  {
    id: "horreur", label: "Horreur", title: "Tous les livres d'Horreur",
    heading: "Les incontournables de l'Horreur",
    subject: "Horror", keyword: "roman horreur", chart: "literary",
    aliases: /\b(horreur|horror|epouvante)\b/,
    subgenres: [
      sub("psychologique", "Psychologique", "Horror / Psychological", "horreur psychologique"),
      sub("gothique", "Gothique", "Gothic", "roman gothique", "horreur gothique"),
      sub("surnaturel", "Surnaturel", "Horror / Supernatural", "horreur surnaturelle", "roman surnaturel"),
      sub("cosmique", "Horreur cosmique", "Horror", "horreur cosmique", "cosmic horror"),
    ],
  },
  {
    id: "historique", label: "Historique", title: "Tous les romans historiques",
    heading: "Les incontournables du roman historique",
    subject: "Historical Fiction", keyword: "roman historique", chart: "literary",
    aliases: /\b(historical|historique|historiques)\b/,
    subgenres: [
      sub("medieval", "Moyen Âge", "Historical / Medieval", "roman médiéval"),
      sub("antiquite", "Antiquité", "Historical / Ancient", "roman antiquité"),
      sub("guerres", "Guerres", "Historical / World War II", "roman seconde guerre mondiale", "roman guerre"),
      sub("uchronie", "Uchronie", "Alternative History", "uchronie"),
    ],
  },
  {
    id: "contemporain", label: "Contemporain", title: "Tous les romans contemporains",
    heading: "Les incontournables du roman contemporain",
    subject: "Literary Fiction", keyword: "roman contemporain", chart: "literary",
    aliases: /\b(literary fiction|roman contemporain|litterature contemporaine|romans et litterature|fiction litteraire|literary)\b/,
    subgenres: [
      sub("feel-good", "Feel-good", "Fiction / Friendship", "roman feel good", "roman feel-good"),
      sub("familial", "Saga familiale", "Family Life", "saga familiale"),
      sub("initiation", "Initiation", "Coming of Age", "roman initiatique", "roman d’apprentissage"),
    ],
  },
  {
    id: "young-adult", label: "Young adult", title: "Tous les livres Young adult",
    heading: "Les incontournables du Young adult",
    subject: "Young Adult Fiction", keyword: "roman young adult", chart: "young-adult",
    aliases: /\b(young adult|jeunes adultes|adolescents|jeunesse|juvenile fiction)\b/,
    subgenres: [
      sub("fantasy-ya", "Fantasy", "Young Adult Fiction / Fantasy", "fantasy young adult", "fantasy jeunesse"),
      sub("dystopie-ya", "Dystopie", "Young Adult Fiction / Dystopian", "dystopie young adult", "dystopie jeunesse"),
      sub("romance-ya", "Romance", "Young Adult Fiction / Romance", "romance young adult"),
      sub("contemporain-ya", "Contemporain", "Young Adult Fiction / Coming of Age", "young adult contemporain"),
    ],
  },
];

type ChartBook = {
  id: string | number;
  title: string;
  author: string;
  cover?: string;
  originalCover?: string;
  genres?: string[];
  genreIds?: (string | number)[];
  rank?: number;
  genre?: string;
  description?: string;
  releaseDate?: string;
  language?: string;
};

type GoogleVolume = {
  id?: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    language?: string;
    categories?: string[];
    publishedDate?: string;
    ratingsCount?: number;
    averageRating?: number;
    description?: string;
    imageLinks?: { smallThumbnail?: string; thumbnail?: string; medium?: string; large?: string; extraLarge?: string };
  };
};

type DiscoverBook = {
  id: string;
  source: "google" | "apple";
  title: string;
  author: string;
  covers: string[];
  genre: string;
  categories: string[];
  genreIds?: string[];
  date?: string;
  ratingCount?: number;
  averageRating?: number;
  relevance?: number;
  rank?: number;
  editorial?: boolean;
  description?: string;
};

type TopMode = "chart" | "popular" | "suggestions";
type RowState = { books: DiscoverBook[]; loading: boolean; message?: string; source?: string; mode?: TopMode };
type PageState = { key: string; top: RowState; newest: RowState };
const initialRow = (): RowState => ({ books: [], loading: true });
const API = "https://www.googleapis.com/books/v1/volumes";
const API_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;
const PAGE_SIZE = 25;

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function discoverUrl(genre?: string, subgenre?: string) {
  const params = new URLSearchParams();
  if (genre) params.set("genre", genre);
  if (genre && subgenre) params.set("subgenre", subgenre);
  return params.size ? `/discover?${params}` : "/discover";
}

function cleanCover(value?: string) {
  return value && /^https?:\/\//i.test(value) ? value.replace(/^http:/i, "https:") : undefined;
}

function coverList(...values: (string | undefined)[]) {
  return [...new Set(values.map(cleanCover).filter((value): value is string => Boolean(value)))];
}

function bookIdentity(book: DiscoverBook) {
  return normalize(book.title.replace(/\s*\((?:enhanced edition|édition enrichie|édition française|version française|ebook)\)\s*$/i, ""))
    .replace(/\s+(?:tome|livre|volume) 1$/, "");
}

function sameTitleAndAuthor(book: DiscoverBook, other: DiscoverBook) {
  if (bookIdentity(book) !== bookIdentity(other)) return false;
  const authorParts = (author: string) => author.split(/[,;&]|\s+et\s+/i)
    .map(name => normalize(name).replace(/\s/g, "")).filter(Boolean);
  return authorParts(book.author).some(author => authorParts(other.author).includes(author));
}

function uniqueBooks(books: DiscoverBook[]) {
  const result: DiscoverBook[] = [];
  for (const book of books) {
    if (!result.some(other => (other.source === book.source && other.id === book.id) || sameTitleAndAuthor(book, other))) {
      result.push(book);
    }
  }
  return result;
}

function fromGoogle(item: GoogleVolume, genre?: Genre, subgenre?: Subgenre, relevance = 0): DiscoverBook | null {
  const info = item.volumeInfo;
  if (!item.id || !info?.title || info.language !== "fr" || !info.authors?.length) return null;
  const categories = info.categories ?? [];
  const covers = info.imageLinks;
  // La recherche porte sur le sous-genre choisi, pas sur un catalogue générique.
  return {
    id: item.id, source: "google", title: info.title, author: info.authors.join(", "),
    covers: coverList(covers?.extraLarge, covers?.large, covers?.medium, covers?.thumbnail, covers?.smallThumbnail),
    genre: [genre?.label, subgenre?.label].filter(Boolean).join(" · ") || categories.join(" · "),
    categories, date: info.publishedDate, ratingCount: info.ratingsCount,
    averageRating: info.averageRating, relevance, description: info.description,
  };
}

function largerAppleCover(value?: string) {
  const url = cleanCover(value);
  if (!url || !/mzstatic\.com\//i.test(url)) return url;
  // Conserver l'URL initiale dans covers : si la version HD n'existe
  // pas, BookCover retente l'originale.
  return url.replace(/\/(\d+)x(\d+)(?:bb)?\.(jpe?g|png)$/i, (match, width, _height, extension) =>
    Number(width) < 400 ? `/600x900bb.${extension}` : match
  );
}

function fromApple(item: ChartBook, rank: number): DiscoverBook | null {
  if (!item?.id || !item.title || !item.author) return null;
  // Si la langue est fournie, écarter explicitement les éditions étrangères.
  if (item.language && !/^(?:fr(?:[-_].*)?|fra|french|français)$/i.test(item.language)) return null;
  const categories = item.genres?.length ? item.genres : item.genre ? [item.genre] : [];
  return {
    id: String(item.id), source: "apple", title: item.title, author: item.author,
    covers: coverList(largerAppleCover(item.cover || item.originalCover), item.cover, item.originalCover), genre: categories.join(" · "),
    categories, genreIds: (item.genreIds ?? []).map(String),
    date: item.releaseDate, rank: item.rank && item.rank > 0 ? item.rank : rank, description: item.description,
  };
}

function bookRoute(book: DiscoverBook) {
  if (book.source === "google") return { to: `/book/${encodeURIComponent(book.id)}` };
  const params = new URLSearchParams({ title: book.title, author: book.author });
  if (book.covers[0]) params.set("cover", book.covers[0]);
  if (book.genre) params.set("genre", book.genre);
  return {
    to: `/book/source-${encodeURIComponent(book.id)}?${params}`,
    state: { sourceBook: { id: book.id, title: book.title, author: book.author,
      cover: book.covers[0], originalCover: book.covers[1], genre: book.genre, description: book.description } },
  };
}

async function timed<T>(run: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, timeout = 7000): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();

  let timer: number | undefined;
  let abortHandler: (() => void) | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => run(controller.signal)),
      new Promise<never>((_, reject) => {
        abortHandler = () => reject(new DOMException("Requête interrompue", "AbortError"));
        controller.signal.addEventListener("abort", abortHandler, { once: true });
        timer = window.setTimeout(cancel, timeout);
        if (controller.signal.aborted) abortHandler();
      }),
    ]);
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    if (abortHandler) controller.signal.removeEventListener("abort", abortHandler);
  }
}

function queryList(genre?: Genre, subgenre?: Subgenre) {
  if (subgenre) {
    // Un sujet BISAC spécifique et les termes français/anglais associés.
    // Ne jamais remplacer un sous-genre par la catégorie parente seule.
    const subject = subgenre.subject === genre?.subject || subgenre.subject === "Romance" || subgenre.subject === "Horror"
      ? [] : [`subject:"${subgenre.subject}"`];
    return [...new Set([...subject, ...subgenre.keywords.map(word => `"${word}" roman`)])].slice(0, 3);
  }
  return genre ? [`subject:"${genre.subject}"`, genre.keyword] : ['subject:"Fiction"', "roman"];
}

async function searchGoogle(queries: string[], order: "newest" | "relevance", signal: AbortSignal, genre?: Genre, subgenre?: Subgenre) {
  const settled = await Promise.allSettled(queries.map(q => timed(async requestSignal => {
    const params = new URLSearchParams({ q, langRestrict: "fr", printType: "books",
      orderBy: order, maxResults: "40", showPreorders: "false" });
    if (API_KEY) params.set("key", API_KEY);
    const response = await fetch(`${API}?${params}`, { signal: requestSignal });
    if (!response.ok) throw new Error(`Google Books HTTP ${response.status}`);
    const data = await response.json() as { items?: GoogleVolume[] };
    return (data.items ?? []).map((item, index) => fromGoogle(item, genre, subgenre, Math.max(0, 20 - index / 2)))
      .filter((book): book is DiscoverBook => book !== null);
  }, signal)));

  const successes = settled.filter((result): result is PromiseFulfilledResult<DiscoverBook[]> => result.status === "fulfilled");
  if (!successes.length) throw new Error("Recherche Google Books indisponible");

  const books = uniqueBooks(successes.flatMap(result => result.value));
  // Écarte une catégorie explicitement incompatible. Une catégorie absente
  // reste valable si elle a été trouvée par la requête ciblée du sous-genre.
  return books.filter(book => {
    if (!genre || genre.id === "young-adult") return true;
    const labels = normalize(book.categories.join(" "));
    if (!labels) return true;
    const detected = GENRES.filter(candidate => candidate.aliases.test(labels));
    return !detected.length || genre.aliases.test(labels)
      || (subgenre?.id === "romantasy" && /\b(fantasy|romance)\b/.test(labels))
      || (genre.id === "thriller" && /\b(policier|mystery|crime)\b/.test(labels))
      || (genre.id === "policier" && /\b(thriller|suspense)\b/.test(labels));
  });
}

async function fetchChart(genre: Genre | undefined, signal: AbortSignal): Promise<DiscoverBook[]> {
  const general = async () => {
    const books = await timed(() => getBestSellers(25), signal, 5000);
    return books as ChartBook[];
  };
  let books: ChartBook[] = [];
  if (genre?.chart) {
    try {
      books = await timed(async requestSignal => {
        const response = await fetch(`/api/book-trends?genre=${encodeURIComponent(genre.chart!)}`, { signal: requestSignal });
        if (!response.ok) throw new Error("Classement indisponible");
        const data = await response.json() as { books?: ChartBook[] };
        return Array.isArray(data.books) ? data.books : [];
      }, signal, 8500);
    } catch { /* L'API Google reste disponible indépendamment du classement. */ }
  }
  if (!books.length) {
    try { books = await general(); } catch { return []; }
  }
  return uniqueBooks(books.map((book, rank) => fromApple(book, rank + 1))
    .filter((book): book is DiscoverBook => book !== null));
}

// Codes détaillés présents dans les métadonnées iTunes lorsque disponibles.
// 9020 (SF et fantasy) et 9032 (policier et suspense) ne suffisent pas
// à distinguer les sous-genres qui partagent ces rayons.
const APPLE_GENRE_IDS: Record<string, string[]> = {
  fantasy: ["10044"],
  "science-fiction": ["10063", "10064"],
  romance: ["9003", "10056", "10057", "10058", "10059", "10060", "10061", "10062"],
  policier: ["10050", "10051", "10052", "10054", "10055"],
  horreur: ["10048", "10046"],
  historique: ["10047"],
  contemporain: ["10049"],
  "young-adult": ["11165"],
};

const GENRE_HINTS: Record<string, RegExp> = {
  fantasy: /\b(fantasy|romantasy|heroic fantasy|fantasy epique)\b/,
  romance: /\b(romance|romantasy|roman d amour|comedie romantique)\b/,
  "science-fiction": /\b(science fiction|dystopie|dystopique|dystopian|cyberpunk|space opera|post apocalyptique)\b/,
  thriller: /\b(thriller|thrillers|suspense psychologique)\b/,
  policier: /\b(roman policier|polar|polars|enquete policiere|roman noir|detective novel)\b/,
  horreur: /\b(roman d horreur|roman horrifique|horreur|epouvante|horror)\b/,
  historique: /\b(roman historique|fiction historique|historical fiction)\b/,
  contemporain: /\b(roman contemporain|litterature contemporaine|literary fiction)\b/,
  "young-adult": /\b(young adult|jeunes adultes|roman pour adolescents)\b/,
};

function isSharedLabel(label: string) {
  return /^(sf et fantasy|sf fantasy|sf and fantasy|sci fi fantasy|sci fi and fantasy|sci fi et fantasy|science fiction and fantasy|science fiction et fantasy|science fiction fantasy|policier et suspense|policiers et suspense|mysteries thrillers|mysteries and thrillers|crime thrillers|crime and thrillers|policier suspense|romans et litterature|fiction literature|fiction and literature)$/.test(label);
}

function matchesGenre(book: DiscoverBook, genre: Genre) {
  const codes = APPLE_GENRE_IDS[genre.id] ?? [];
  if (book.genreIds?.some(id => codes.includes(id))) return true;

  const opposite = genre.id === "fantasy" ? "science-fiction"
    : genre.id === "science-fiction" ? "fantasy" : undefined;
  // Un rayon général "SF et fantasy" ne transforme pas un livre dont
  // le code détaillé est uniquement science-fiction en livre de fantasy.
  if (opposite && book.genreIds?.some(id => APPLE_GENRE_IDS[opposite].includes(id))) return false;

  const precise = book.categories.map(normalize).filter(label => !isSharedLabel(label));
  if (genre.aliases.test(precise.join(" "))) return true;
  if (opposite && GENRES.find(item => item.id === opposite)?.aliases.test(precise.join(" "))) return false;

  // Si les catégories sont imprécises, une mention explicite du genre
  // dans le titre ou le résumé est un indice supplémentaire.
  return Boolean(GENRE_HINTS[genre.id]?.test(normalize(`${book.title} ${book.description ?? ""}`)));
}

function matchesSubgenre(book: DiscoverBook, genre: Genre, subgenre?: Subgenre) {
  if (!subgenre) return true;
  if (!matchesGenre(book, genre)) return false;
  const labels = normalize(book.categories.join(" "));
  const metadata = normalize(`${book.title} ${book.description ?? ""} ${book.categories.join(" ")}`);
  if (subgenre.id === "romantasy") {
    return /\bromantasy\b|\bfantasy romantique\b/.test(metadata)
      || (/\bfantasy\b/.test(labels) && /\bromance\b/.test(labels));
  }
  if (subgenre.keywords.some(keyword => {
    const term = normalize(keyword);
    return term.length > 3 && metadata.includes(term);
  })) return true;
  // Les sujets BISAC détaillés sont aussi acceptés. On ne teste jamais
  // le seul nom du genre parent comme preuve d'un sous-genre.
  const parts = subgenre.subject.split("/");
  if (parts.length > 1) {
    const leaf = normalize(parts.at(-1) ?? "");
    if (leaf && leaf !== normalize(genre.subject) && labels.includes(leaf)) return true;
  }
  return false;
}

// Références éditoriales de secours : ce ne sont PAS des ventes actuelles.
// Les titres et auteurs sont fixes, les ID, couvertures, éditions françaises,
// dates et autres informations sont recherchés via Google Books.
type Reference = { title: string; author: string; subgenres: string[] };
const ref = (title: string, author: string, ...subgenres: string[]): Reference => ({ title, author, subgenres });

const REFERENCES: Record<string, Reference[]> = {
  fantasy: [
    ref("Fourth Wing", "Rebecca Yarros", "romantasy", "high-fantasy"),
    ref("Un palais d'épines et de roses", "Sarah J. Maas", "romantasy", "high-fantasy"),
    ref("Le Prince cruel", "Holly Black", "romantasy", "high-fantasy"),
    ref("La Guerre du pavot", "R. F. Kuang", "dark-fantasy", "high-fantasy", "historical-fantasy"),
    ref("Le Prieuré de l'oranger", "Samantha Shannon", "high-fantasy"),
    ref("Le Nom du vent", "Patrick Rothfuss", "high-fantasy"),
    ref("Légendes & Lattes", "Travis Baldree", "cozy-fantasy"),
    ref("La Société très secrète des sorcières extraordinaires", "Sangu Mandanna", "cozy-fantasy"),
    ref("Neverwhere", "Neil Gaiman", "urban-fantasy"),
    ref("L'Apprenti assassin", "Robin Hobb", "high-fantasy"),
  ],
  "science-fiction": [
    ref("Le Problème à trois corps", "Cixin Liu", "hard-sf"),
    ref("Projet Dernière Chance", "Andy Weir", "hard-sf"),
    ref("La Faucheuse", "Neal Shusterman", "dystopie", "anticipation"),
    ref("Les Furtifs", "Alain Damasio", "dystopie", "anticipation"),
    ref("Hunger Games", "Suzanne Collins", "dystopie"),
    ref("Dune", "Frank Herbert", "space-opera"),
    ref("Neuromancien", "William Gibson", "cyberpunk"),
    ref("Silo", "Hugh Howey", "dystopie", "post-apocalyptique"),
    ref("Fondation", "Isaac Asimov", "space-opera"),
  ],
  romance: [
    ref("Lakestone", "Sarah Rivens", "dark-romance", "new-adult"),
    ref("The Love Hypothesis", "Ali Hazelwood", "contemporary", "romcom"),
    ref("Twisted Love", "Ana Huang", "contemporary", "new-adult"),
    ref("Jamais plus", "Colleen Hoover", "contemporary"),
    ref("The Deal", "Elle Kennedy", "new-adult", "contemporary"),
    ref("Un palais d'épines et de roses", "Sarah J. Maas", "romantasy"),
    ref("Fourth Wing", "Rebecca Yarros", "romantasy"),
    ref("Orgueil et Préjugés", "Jane Austen", "historical-romance", "slow-burn"),
  ],
  thriller: [
    ref("La Femme de ménage", "Freida McFadden", "psychologique", "domestique"),
    ref("La Fille du train", "Paula Hawkins", "psychologique", "domestique", "suspense"),
    ref("Les Apparences", "Gillian Flynn", "psychologique", "domestique"),
    ref("Derrière les portes", "B. A. Paris", "psychologique", "domestique"),
    ref("Le Chuchoteur", "Donato Carrisi", "crime", "suspense"),
    ref("Glacé", "Bernard Minier", "crime", "suspense"),
    ref("Les Rivières pourpres", "Jean-Christophe Grangé", "crime", "suspense"),
  ],
  policier: [
    ref("Glacé", "Bernard Minier", "enquete"),
    ref("Pars vite et reviens tard", "Fred Vargas", "enquete"),
    ref("Le Chuchoteur", "Donato Carrisi", "enquete", "noir"),
    ref("Le Crime de l'Orient-Express", "Agatha Christie", "enquete"),
    ref("La Vérité sur l'affaire Harry Quebert", "Joël Dicker", "enquete"),
    ref("Le Poète", "Michael Connelly", "noir", "enquete"),
  ],
  horreur: [
    ref("Mexican Gothic", "Silvia Moreno-Garcia", "gothique", "surnaturel"),
    ref("La Maison hantée", "Shirley Jackson", "psychologique", "gothique", "surnaturel"),
    ref("Shining", "Stephen King", "psychologique", "surnaturel"),
    ref("Misery", "Stephen King", "psychologique"),
    ref("Ça", "Stephen King", "surnaturel"),
    ref("L'Exorciste", "William Peter Blatty", "surnaturel"),
  ],
  historique: [
    ref("Les Déracinés", "Catherine Bardon", "guerres"),
    ref("Les Piliers de la Terre", "Ken Follett", "medieval"),
    ref("La Voleuse de livres", "Markus Zusak", "guerres"),
    ref("L'Allée du roi", "Françoise Chandernagor"),
    ref("Le Chant d'Achille", "Madeline Miller", "antiquite"),
    ref("Le Cercle littéraire des amateurs d'épluchures de patates", "Mary Ann Shaffer", "guerres"),
  ],
  contemporain: [
    ref("Changer l'eau des fleurs", "Valérie Perrin", "feel-good"),
    ref("Ensemble, c'est tout", "Anna Gavalda", "feel-good"),
    ref("L'Élégance du hérisson", "Muriel Barbery", "initiation"),
    ref("La Délicatesse", "David Foenkinos", "feel-good"),
    ref("Un jour", "David Nicholls"),
    ref("Les Gratitudes", "Delphine de Vigan"),
  ],
  "young-adult": [
    ref("Hunger Games", "Suzanne Collins", "dystopie-ya"),
    ref("La Faucheuse", "Neal Shusterman", "dystopie-ya"),
    ref("Le Prince cruel", "Holly Black", "fantasy-ya"),
    ref("Six of Crows", "Leigh Bardugo", "fantasy-ya"),
    ref("Divergente", "Veronica Roth", "dystopie-ya"),
    ref("Le Passeur", "Lois Lowry", "dystopie-ya"),
    ref("Nos étoiles contraires", "John Green", "romance-ya", "contemporain-ya"),
  ],
};

function referencesFor(genre: Genre, subgenre?: Subgenre) {
  return (REFERENCES[genre.id] ?? []).filter(entry => !subgenre || entry.subgenres.includes(subgenre.id));
}

function matchesReference(book: DiscoverBook, entry: Reference) {
  if (bookIdentity(book) !== normalize(entry.title)) return false;
  const author = normalize(entry.author).replace(/\s/g, "");
  return book.author.split(/[,;&]|\s+et\s+/i).some(name => normalize(name).replace(/\s/g, "") === author);
}

function publicationTime(book: DiscoverBook) {
  const date = book.date ? Date.parse(book.date) : NaN;
  return Number.isFinite(date) ? date : 0;
}

function topScore(book: DiscoverBook) {
  const date = publicationTime(book);
  const age = date ? Math.max(0, (Date.now() - date) / 31557600000) : 10;
  return Math.min(60, Math.log10(Math.max(0, book.ratingCount ?? 0) + 1) * 18)
    + Math.max(0, 30 - age * 4) + (book.relevance ?? 0)
    + ((book.ratingCount ?? 0) >= 5 ? (book.averageRating ?? 0) * 2 : 0)
    + (book.covers.length ? 7 : -30);
}

// Une note basée sur un ou deux avis, ou une date récente, ne suffit pas
// à qualifier un livre d'incontournable.
function isWellReviewed(book: DiscoverBook) {
  return (book.ratingCount ?? 0) >= 30 && (book.averageRating ?? 0) >= 3.8;
}

const MIN_TOP_BOOKS = 5;

async function confirmReferences(
  entries: Reference[], existing: DiscoverBook[], genre: Genre, subgenre: Subgenre | undefined, signal: AbortSignal
) {
  const selected: DiscoverBook[] = [];
  if (existing.length >= MIN_TOP_BOOKS) return selected;
  // Les appels sont limités : pas de rafale de dizaines de requêtes Google.
  const needed = entries.filter(entry => !existing.some(book => matchesReference(book, entry))).slice(0, 6);
  for (let i = 0; i < needed.length && !signal.aborted && existing.length + selected.length < MIN_TOP_BOOKS; i += 3) {
    const group = await Promise.allSettled(needed.slice(i, i + 3).map(async entry => {
      const title = entry.title.replace(/"/g, " ");
      const author = entry.author.replace(/"/g, " ");
      const results = await searchGoogle([`intitle:"${title}" inauthor:"${author}"`], "relevance", signal);
      const book = results.filter(item => matchesReference(item, entry))
        .sort((a, b) => Number(Boolean(b.covers.length)) - Number(Boolean(a.covers.length)) || topScore(b) - topScore(a))[0];
      return book ? { ...book, editorial: true, genre: [genre.label, subgenre?.label].filter(Boolean).join(" · ") } : undefined;
    }));
    for (const result of group) {
      if (result.status === "fulfilled" && result.value) selected.push(result.value);
    }
  }
  return uniqueBooks(selected);
}

async function verifyChartCandidates(
  chart: DiscoverBook[], google: DiscoverBook[], genre: Genre, subgenre: Subgenre | undefined, signal: AbortSignal
) {
  const references = referencesFor(genre, subgenre);
  const confirmed = (book: DiscoverBook) =>
    (matchesGenre(book, genre) && matchesSubgenre(book, genre, subgenre))
    || references.some(entry => matchesReference(book, entry));

  const result = chart.flatMap(entry => {
    const match = google.find(item => sameTitleAndAuthor(item, entry) && confirmed(item));
    if (confirmed(entry) || match) {
      return [{ ...entry, genre: [genre.label, subgenre?.label].filter(Boolean).join(" · "),
        covers: entry.covers.length ? entry.covers : match?.covers ?? [] }];
    }
    return [];
  });

  if (result.length >= MIN_TOP_BOOKS || signal.aborted) {
    return uniqueBooks(result).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  }

  // Les rayons Apple regroupés ne prouvent pas le genre exact. On tente
  // quelques rapprochements titre+auteur avec une édition française.
  const unresolved = chart.filter(entry =>
    !result.some(book => sameTitleAndAuthor(book, entry))
    && !google.some(book => sameTitleAndAuthor(book, entry))
    && (entry.categories.some(label => genre.aliases.test(normalize(label)))
      || (genre.id === "fantasy" || genre.id === "science-fiction") && entry.genreIds?.includes("9020")
      || (genre.id === "thriller" || genre.id === "policier") && entry.genreIds?.includes("9032"))
  ).slice(0, 3);

  const verified = await Promise.allSettled(unresolved.map(entry => {
    const title = entry.title.replace(/"/g, " ");
    const author = entry.author.split(/[,;&]/)[0].replace(/"/g, " ").trim();
    return searchGoogle([`intitle:"${title}" inauthor:"${author}"`], "relevance", signal)
      .then(books => {
        const match = books.find(book => sameTitleAndAuthor(book, entry) && confirmed(book));
        return match ? { ...entry, genre: [genre.label, subgenre?.label].filter(Boolean).join(" · "),
          covers: entry.covers.length ? entry.covers : match.covers } : undefined;
      });
  }));

  for (const item of verified) {
    if (item.status === "fulfilled" && item.value) result.push(item.value);
  }
  return uniqueBooks(result).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
}

type TopResult = { books: DiscoverBook[]; source: string; mode: TopMode };

async function loadTop(genre: Genre | undefined, subgenre: Subgenre | undefined, signal: AbortSignal): Promise<TopResult> {
  if (!genre) {
    const chart = await fetchChart(undefined, signal);
    if (chart.length) return {
      books: chart.slice(0, PAGE_SIZE), source: "Source : Apple Books France · ordre du classement", mode: "chart",
    };
    const books = await searchGoogle(queryList(), "relevance", signal);
    const popular = books.filter(isWellReviewed).sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0));
    return popular.length >= MIN_TOP_BOOKS
      ? { books: popular.slice(0, PAGE_SIZE), source: "Livres bien évalués sur Google Books · pas un classement des ventes", mode: "popular" }
      : { books: books.sort((a, b) => topScore(b) - topScore(a)).slice(0, PAGE_SIZE), source: "Suggestions Google Books · classement de ventes indisponible", mode: "suggestions" };
  }

  const [chartResult, booksResult] = await Promise.allSettled([
    fetchChart(genre, signal),
    searchGoogle(queryList(genre, subgenre), "relevance", signal, genre, subgenre),
  ]);
  if (signal.aborted) return { books: [], source: "", mode: "suggestions" };
  const chart = chartResult.status === "fulfilled" ? chartResult.value : [];
  const google = booksResult.status === "fulfilled" ? booksResult.value : [];
  const references = referencesFor(genre, subgenre);

  // 1. Les titres réellement classés, dans leur ordre d'origine.
  const ranked = await verifyChartCandidates(chart, google, genre, subgenre, signal);
  if (ranked.length >= MIN_TOP_BOOKS) return {
    books: ranked.slice(0, PAGE_SIZE),
    source: "Source : Apple Books France · titres du genre sélectionné, ordre des ventes conservé",
    mode: "chart",
  };

  // 2. Les références éditoriales déjà retrouvées dans le catalogue
  // français et les ouvrages vraiment bien évalués, sans doublons.
  const editorialMatches = references.flatMap(entry => {
    const book = google.find(item => matchesReference(item, entry));
    return book ? [{ ...book, editorial: true }] : [];
  });
  const reviewed = google.filter(book => matchesGenre(book, genre)
    && matchesSubgenre(book, genre, subgenre) && isWellReviewed(book))
    .sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0) || (b.averageRating ?? 0) - (a.averageRating ?? 0));

  let trusted = uniqueBooks([...ranked, ...editorialMatches, ...reviewed]);
  if (trusted.length < MIN_TOP_BOOKS && !signal.aborted) {
    // 3. Recherche ciblée des références connues : l'édition française
    // et la correspondance titre/auteur sont vérifiées avant affichage.
    const extra = await confirmReferences(references, trusted, genre, subgenre, signal);
    trusted = uniqueBooks([...ranked, ...editorialMatches, ...extra, ...reviewed]);
  }

  if (signal.aborted) return { books: [], source: "", mode: "suggestions" };
  if (trusted.length >= MIN_TOP_BOOKS) {
    const sources = [
      ...(ranked.length ? ["classement Apple Books France"] : []),
      ...(trusted.some(book => book.editorial) ? ["références éditoriales"] : []),
      ...(reviewed.length ? ["livres bien évalués sur Google Books"] : []),
    ];
    return { books: trusted.slice(0, PAGE_SIZE), source: `Sélection : ${sources.join(" · ")}`, mode: "popular" };
  }

  // 4. Quand les données manquent, afficher de vrais résultats du genre
  // sous un titre honnête « À découvrir », jamais comme des best-sellers.
  const suggestions = google.filter(book => matchesGenre(book, genre) && matchesSubgenre(book, genre, subgenre))
    .sort((a, b) => topScore(b) - topScore(a));
  const result = uniqueBooks([...trusted, ...suggestions]).slice(0, PAGE_SIZE);
  if (result.length > trusted.length) return {
    books: result, source: "Suggestions du genre · données de popularité insuffisantes", mode: "suggestions",
  };

  if (trusted.length) return {
    books: trusted, source: "Sélection confirmée · nombre de références disponibles limité", mode: "popular",
  };

  if (booksResult.status === "rejected") throw new Error("Sélection indisponible");
  return { books: [], source: "Aucune référence suffisamment confirmée pour ce filtre", mode: "suggestions" };
}

async function loadNewest(genre: Genre | undefined, subgenre: Subgenre | undefined, signal: AbortSignal) {
  const books = await searchGoogle(queryList(genre, subgenre), "newest", signal, genre, subgenre);
  // Les dates fournies peuvent être celles d'une réédition.
  return books.filter(book => !publicationTime(book) || publicationTime(book) <= Date.now())
    .sort((a, b) => publicationTime(b) - publicationTime(a) || Number(Boolean(b.covers.length)) - Number(Boolean(a.covers.length)))
    .slice(0, PAGE_SIZE);
}

function Star() {
  return <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
    <path d="M16 1 Q17 14 31 16 Q17 18 16 31 Q15 18 1 16 Q15 14 16 1Z" fill="currentColor" />
    <path d="M9 9 23 23 M23 9 9 23" stroke="currentColor" strokeWidth=".65" />
  </svg>;
}

function Divider() {
  return <svg className="discover-divider" viewBox="0 0 152 22" width="152" height="22" fill="none" aria-hidden="true">
    <path d="M23 11H129" stroke="currentColor" strokeWidth=".8" />
    <path d="M15 3 Q16 10 23 11 Q16 12 15 19 Q14 12 7 11 Q14 10 15 3Z M137 3 Q138 10 145 11 Q138 12 137 19 Q136 12 129 11 Q136 10 137 3Z" fill="currentColor" />
  </svg>;
}

function Chevron({ left = false }: { left?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" width="24" height="24">
    <path d={left ? "M15 5 8 12l7 7" : "m9 5 7 7-7 7"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function useCarousel(identity: string, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.scrollLeft = 0;
    const update = () => setEdges({
      prev: element.scrollLeft > 2,
      next: element.scrollLeft + element.clientWidth < element.scrollWidth - 2,
    });
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, [identity, count]);

  function move(direction: -1 | 1) {
    const element = ref.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth * 0.94,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  return { ref, edges, move };
}

function Filters({ genre, subgenre }: { genre?: Genre; subgenre?: Subgenre }) {
  const options = genre ? genre.subgenres : GENRES;
  const carousel = useCarousel(genre?.id ?? "all", options.length + 1);
  const filtersRef = carousel.ref;
  useEffect(() => {
    const element = filtersRef.current;
    const active = element?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!element || !active) return;
    const bounds = element.getBoundingClientRect();
    const activeBounds = active.getBoundingClientRect();
    if (activeBounds.right > bounds.right || activeBounds.left < bounds.left) {
      element.scrollLeft += activeBounds.left - bounds.left - (bounds.width - activeBounds.width) / 2;
    }
  }, [subgenre?.id, genre?.id, filtersRef]);
  return (
    <nav className="discover-filter-nav" aria-label={genre ? "Filtrer par sous-genre" : "Filtrer par genre"}>
      <button type="button" className="discover-filter-arrow" aria-label="Filtres précédents" onClick={() => carousel.move(-1)} disabled={!carousel.edges.prev}>
        <Chevron left />
      </button>
      <div className="discover-filters" ref={carousel.ref}>
        <Link className={`discover-pill${!subgenre ? " is-active" : ""}`}
          to={discoverUrl(genre?.id)} aria-current={!subgenre ? "page" : undefined}>Tous</Link>
        {options.map(option => {
          const active = subgenre?.id === option.id;
          return <Link key={option.id} className={`discover-pill${active ? " is-active" : ""}`}
            to={genre ? discoverUrl(genre.id, option.id) : discoverUrl(option.id)}
            aria-current={active ? "page" : undefined}>{option.label}</Link>;
        })}
      </div>
      <button type="button" className="discover-filter-arrow" aria-label="Filtres suivants" onClick={() => carousel.move(1)} disabled={!carousel.edges.next}>
        <Chevron />
      </button>
    </nav>
  );
}

function BookCover({ book }: { book: DiscoverBook }) {
  const [index, setIndex] = useState(0);
  const cover = book.covers[index];
  return <div className="discover-cover">
    {cover ? <img src={cover} alt={`Couverture de ${book.title}`} loading="lazy"
      onError={() => setIndex(value => value + 1)} />
      : <div className="discover-cover-fallback" aria-hidden="true"><Star /><span>{book.title}</span></div>}
  </div>;
}

function BookCard({ book, index }: { book: DiscoverBook; index: number }) {
  return <article className="discover-book-card runelia-author-card" style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}>
    <BookCover key={book.covers.join("|")} book={book} />
    <div className="discover-book-info">
      <h3><Link {...bookRoute(book)} className="runelia-book-stretched">{book.title}</Link></h3>
      <p><AuthorLinks authors={book.author} /></p>
    </div>
  </article>;
}

function SkeletonCard() {
  return <div className="discover-book-card discover-skeleton" aria-hidden="true">
    <div className="discover-cover discover-skeleton-surface" />
    <div className="discover-book-info">
      <span className="discover-skeleton-line" />
      <span className="discover-skeleton-line is-short" />
      <span className="discover-skeleton-line is-author" />
    </div>
  </div>;
}

function BooksRow({ id, title, row, selectionKey, onRetry }: {
  id: string; title: string; row: RowState; selectionKey: string; onRetry: () => void;
}) {
  const carousel = useCarousel(selectionKey, row.loading ? 5 : row.books.length);
  return <section className="discover-books-section" aria-labelledby={id} aria-busy={row.loading}>
    <div className="discover-row-heading">
      <div className="discover-row-title"><Star /><h2 id={id}>{title}</h2></div>
      <div className="discover-row-actions">
        <button type="button" className="discover-arrow" aria-label={`Livres précédents : ${title}`}
          disabled={row.loading || !carousel.edges.prev} onClick={() => carousel.move(-1)}><Chevron left /></button>
        <button type="button" className="discover-arrow" aria-label={`Livres suivants : ${title}`}
          disabled={row.loading || !carousel.edges.next} onClick={() => carousel.move(1)}><Chevron /></button>
      </div>
    </div>
    {row.loading && <span className="discover-sr-only" role="status">Chargement des livres…</span>}
    <div className="discover-books" ref={carousel.ref}>
      {row.loading
        ? Array.from({ length: 5 }, (_, i) => <SkeletonCard key={i} />)
        : row.books.length
          ? row.books.map((book, i) => <BookCard key={`${book.source}-${book.id}`} book={book} index={i} />)
          : <div className="discover-empty" role="status">
            <p>{row.message || "Aucun livre trouvé pour cette sélection."}</p>
            {row.message && <button type="button" onClick={onRetry}>Réessayer</button>}
          </div>}
    </div>
    {row.source && !row.loading && <p className="discover-source">{row.source}</p>}
  </section>;
}

export default function Discover() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const genreId = params.get("genre") ?? "";
  const genre = GENRES.find(item => item.id === genreId);
  const subgenreId = params.get("subgenre") ?? "";
  const subgenre = genre?.subgenres.find(item => item.id === subgenreId);
  const selectionKey = `${genre?.id ?? "all"}:${subgenre?.id ?? "all"}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<PageState>({ key: "", top: initialRow(), newest: initialRow() });
  // Évite le flash de données du filtre précédent avant le prochain effet.
  const current = state.key === selectionKey ? state : { key: selectionKey, top: initialRow(), newest: initialRow() };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({ key: selectionKey, top: initialRow(), newest: initialRow() });
    const selectedGenre = GENRES.find(item => item.id === genreId);
    const selectedSubgenre = selectedGenre?.subgenres.find(item => item.id === subgenreId);

    function updateRow(row: "top" | "newest", next: RowState) {
      if (!signal.aborted) setState(previous => previous.key === selectionKey ? { ...previous, [row]: next } : previous);
    }

    void loadTop(selectedGenre, selectedSubgenre, signal)
      .then(result => updateRow("top", { ...result, loading: false }))
      .catch(() => updateRow("top", { books: [], loading: false, message: "La sélection est temporairement indisponible." }));
    void loadNewest(selectedGenre, selectedSubgenre, signal)
      .then(books => updateRow("newest", { books, loading: false, source: "Source : Google Books" }))
      .catch(() => updateRow("newest", { books: [], loading: false, message: "Les nouveautés sont temporairement indisponibles." }));

    return () => controller.abort();
  }, [genreId, subgenreId, selectionKey, attempt]);

  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [genreId]);

  const title = subgenre ? `Tous les livres ${subgenre.label}` : genre?.title ?? "Tous les genres";
  const topTitle = !current.top.loading && current.top.mode === "suggestions"
    ? (subgenre ? `À découvrir : ${subgenre.label}` : genre ? `À découvrir en ${genre.label}` : "À découvrir")
    : subgenre ? `Les incontournables : ${subgenre.label}`
    : genre?.heading ?? (current.top.loading || current.top.mode === "chart" ? "Best sellers" : "Les incontournables");
  const retry = () => setAttempt(value => value + 1);

  return (
    <div className="discover-page">
      <Header />
      <main className="discover-main">
        <div className="discover-heading">
          {genre && <Link className="discover-back" to="/discover"><Chevron left /> Tous les genres</Link>}
          <h1>{title}</h1>
          <Divider />
        </div>
        <Filters genre={genre} subgenre={subgenre} />
        <div className="discover-sections">
          <BooksRow id="discover-top" title={topTitle} row={current.top} selectionKey={selectionKey} onRetry={retry} />
          <BooksRow id="discover-newest" title="Les nouveautés" row={current.newest} selectionKey={selectionKey} onRetry={retry} />
        </div>
      </main>
      <Footer />
    </div>
  );
}
