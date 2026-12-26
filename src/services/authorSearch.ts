import { normalizeAuthor, splitAuthors } from "./authorService";
import { normalizedIsbn, searchBooks } from "./bookSearch";
import type { SearchBook } from "./bookSearch";

export type AuthorSuggestion = {
  name: string;
  source: "catalog" | "openlibrary";
  workCount?: number;
};

const cache = new Map<string, { expires: number; items: AuthorSuggestion[] }>();

// Index local des auteurs des favoris et des références littéraires déjà
// présentes sur Runelia. Aucun appel réseau nécessaire pour suggérer ces noms.
// Les API complètent cet index : il ne limite pas la recherche aux noms listés.
const KNOWN_AUTHORS: readonly string[] = [
  "Alain Damasio",
  "Bastien Dallenne",
  "Siècle Vaëlban",
  "Margot Dessenne",
  "Rebecca Yarros",
  "Sarah J. Maas",
  "Holly Black",
  "R. F. Kuang",
  "Samantha Shannon",
  "Patrick Rothfuss",
  "Travis Baldree",
  "Sangu Mandanna",
  "Neil Gaiman",
  "Robin Hobb",
  "Cixin Liu",
  "Andy Weir",
  "Neal Shusterman",
  "Suzanne Collins",
  "Frank Herbert",
  "William Gibson",
  "Hugh Howey",
  "Isaac Asimov",
  "Sarah Rivens",
  "Ali Hazelwood",
  "Ana Huang",
  "Colleen Hoover",
  "Elle Kennedy",
  "Jane Austen",
  "Freida McFadden",
  "Paula Hawkins",
  "Gillian Flynn",
  "B. A. Paris",
  "Donato Carrisi",
  "Bernard Minier",
  "Jean-Christophe Grangé",
  "Fred Vargas",
  "Agatha Christie",
  "Joël Dicker",
  "Michael Connelly",
  "Silvia Moreno-Garcia",
  "Shirley Jackson",
  "Stephen King",
  "William Peter Blatty",
  "Catherine Bardon",
  "Ken Follett",
  "Markus Zusak",
  "Françoise Chandernagor",
  "Madeline Miller",
  "Mary Ann Shaffer",
  "Valérie Perrin",
  "Anna Gavalda",
  "Muriel Barbery",
  "David Foenkinos",
  "David Nicholls",
  "Delphine de Vigan",
  "Leigh Bardugo",
  "Veronica Roth",
  "Lois Lowry",
  "John Green",
  "J. K. Rowling"
];

const learnedAuthors = new Map<string, AuthorSuggestion>();

function remember(items: AuthorSuggestion[]) {
  for (const author of items) {
    const key = normalizeAuthor(author.name);
    if (!key) continue;
    if (learnedAuthors.size >= 1000 && !learnedAuthors.has(key)) {
      const oldest = learnedAuthors.keys().next().value;
      if (oldest !== undefined) learnedAuthors.delete(oldest);
    }
    const previous = learnedAuthors.get(key);
    learnedAuthors.set(key, {
      ...author,
      name: previous?.source === "catalog" ? previous.name : author.name,
      source: previous?.source === "catalog" ? "catalog" : author.source,
      workCount: author.workCount ?? previous?.workCount,
    });
  }
}


function words(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").split(/[^a-z0-9]+/).filter(Boolean);
}

export function canSearchAuthors(query: string) {
  return query.trim().length >= 2 && /\p{L}/u.test(query) && !normalizedIsbn(query);
}

// Un nom peut être saisi avec ou sans accents, sans espaces entre les
// initiales, ou seulement en partie (ex. "Vael", "Siècle Va").
export function authorMatchScore(query: string, name: string) {
  const q = normalizeAuthor(query);
  const n = normalizeAuthor(name);
  if (!q || !n) return -1;
  if (n === q) return 300;
  if (n.startsWith(q)) return 200;
  const nameWords = words(name);
  const queryWords = words(query);
  if (queryWords.length && queryWords.every(word =>
    nameWords.some(candidate => candidate.startsWith(word)))) return 150;
  return n.includes(q) ? 80 : -1;
}

export function mergeAuthorSuggestions(query: string, books: SearchBook[], remote: AuthorSuggestion[]) {
  if (!canSearchAuthors(query)) return [];
  const matches = new Map<string, AuthorSuggestion>();

  function add(author: AuthorSuggestion) {
    if (!author.name || authorMatchScore(query, author.name) < 0) return;
    const key = normalizeAuthor(author.name);
    const previous = matches.get(key);
    // Garder l'orthographe issue du catalogue quand elle est connue
    // et compléter les métadonnées avec les réponses des API.
    matches.set(key, {
      name: previous?.source === "catalog" ? previous.name : author.name,
      source: previous?.source === "catalog" || author.source === "catalog" ? "catalog" : "openlibrary",
      workCount: Math.max(previous?.workCount ?? 0, author.workCount ?? 0) || undefined,
    });
  }

  for (const name of KNOWN_AUTHORS) add({ name, source: "catalog" });
  for (const author of learnedAuthors.values()) add(author);
  for (const author of remote) add(author);
  for (const book of books) {
    for (const name of splitAuthors(book.authors)) add({ name, source: "catalog" });
  }

  return [...matches.values()].sort((a, b) =>
    authorMatchScore(query, b.name) - authorMatchScore(query, a.name)
      || Number(b.source === "catalog") - Number(a.source === "catalog")
      || Math.log1p(b.workCount ?? 0) - Math.log1p(a.workCount ?? 0)
      || a.name.localeCompare(b.name, "fr")
  );
}

export function authorInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toUpperCase()).join("");
}

async function withTimeout<T>(signal: AbortSignal, timeout: number, run: (child: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  let onAbort: (() => void) | undefined;
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timer = setTimeout(abort, timeout);
  try {
    return await Promise.race([
      Promise.resolve().then(() => run(controller.signal)),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new DOMException("Recherche interrompue", "AbortError"));
        controller.signal.addEventListener("abort", onAbort, { once: true });
        if (controller.signal.aborted) onAbort();
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }
}

export async function searchAuthors(query: string, signal: AbortSignal): Promise<AuthorSuggestion[]> {
  if (signal.aborted) throw new DOMException("Recherche interrompue", "AbortError");
  if (!canSearchAuthors(query)) return [];
  const key = words(query).join(" ");
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return mergeAuthorSuggestions(query, [], cached.items);

  let remote: AuthorSuggestion[] = [];
  let books: SearchBook[] = [];
  let remoteFailed = false;
  try {
    remote = await withTimeout(signal, 6200, async requestSignal => {
      const response = await fetch(`/api/author-search?q=${encodeURIComponent(query.trim())}`, { signal: requestSignal });
      if (!response.ok) throw new Error(`Recherche auteurs HTTP ${response.status}`);
      const data = await response.json() as { authors?: { name?: string; workCount?: number }[] };
      return (Array.isArray(data.authors) ? data.authors : [])
        .filter(author => typeof author.name === "string" && authorMatchScore(query, author.name) >= 0)
        .map(author => ({ name: author.name!.trim(), source: "openlibrary" as const, workCount: author.workCount }));
    });
    remember(remote);
  } catch (error) {
    if (signal.aborted) throw error;
    remoteFailed = true;
  }

  let items = mergeAuthorSuggestions(query, [], remote);

  // Quand un nom incomplet n'est pas reconnu par Open Library ni par l'index
  // local, essayer une fois la partie déjà écrite dans le catalogue de livres.
  // Ex. "Jean Ch" -> chercher les auteurs crédités "Jean", puis filtrer
  // impérativement sur TOUS les mots de "Jean Ch".
  const parts = query.trim().split(/\s+/).filter(part => normalizeAuthor(part));
  const tail = parts[parts.length - 1] ?? "";
  const prefix = parts.slice(0, -1).join(" ");
  if (!items.length && parts.length > 1 && normalizeAuthor(tail).length <= 4 && normalizeAuthor(prefix).length >= 3) {
    try {
      const result = await withTimeout(signal, 5500, requestSignal =>
        searchBooks(prefix, { type: "author", pageSize: 40, signal: requestSignal })
      );
      books = result.books;
      const discovered = books.flatMap(book => splitAuthors(book.authors).map(name => ({
        name, source: "catalog" as const,
      })));
      remember(discovered);
      items = mergeAuthorSuggestions(query, books, remote);
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }

  if (signal.aborted) throw new DOMException("Recherche interrompue", "AbortError");

  // Ne pas mémoriser une panne comme une recherche vide.
  if (!items.length && remoteFailed) throw new Error("Recherche auteurs temporairement indisponible.");
  if (!remoteFailed || items.length) {
    if (cache.size >= 45) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, { expires: Date.now() + (items.length ? 120_000 : 20_000), items });
  }

  return items;
}
