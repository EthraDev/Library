import type {
  Book,
  GoogleBooksSearchResponse,
  GoogleBooksVolume,
} from "../types/googleBooks";

const API_URL = "https://www.googleapis.com/books/v1";
const API_KEY = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY;
const MAX_RESULTS_LIMIT = 40;

export interface SearchBooksOptions {
  maxResults?: number;
  startIndex?: number;
  orderBy?: "relevance" | "newest";
  langRestrict?: string;
}

interface GoogleBooksErrorResponse {
  error?: {
    message?: string;
  };
}

export class GoogleBooksApiError extends Error {
  readonly status: number;

  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "GoogleBooksApiError";
    this.status = status;
  }
}

function createApiUrl(path: string, params: URLSearchParams): string {
  if (API_KEY) {
    params.set("key", API_KEY);
  }

  return `${API_URL}${path}?${params.toString()}`;
}

async function request<T>(url: string): Promise<T> {
  const response = await fetch(url);

  if (!response.ok) {
    const body = await response.json() as GoogleBooksErrorResponse;
    throw new GoogleBooksApiError(
      body.error?.message ?? `Google Books API error (${response.status})`,
      response.status,
    );
  }

  return response.json() as Promise<T>;
}

function normalizeImageUrl(url?: string): string | undefined {
  return url?.replace(/^http:/, "https:");
}

export function normalizeGoogleBook(volume: GoogleBooksVolume): Book {
  const info = volume.volumeInfo;
  const image =
    info.imageLinks?.extraLarge ??
    info.imageLinks?.large ??
    info.imageLinks?.medium ??
    info.imageLinks?.thumbnail ??
    info.imageLinks?.smallThumbnail;

  return {
    id: volume.id,
    title: info.title,
    authors: info.authors ?? [],
    publisher: info.publisher,
    publishedDate: info.publishedDate,
    description: info.description,
    pageCount: info.pageCount,
    categories: info.categories ?? [],
    thumbnail: normalizeImageUrl(image),
    language: info.language,
    averageRating: info.averageRating,
    ratingsCount: info.ratingsCount,
    previewLink: info.previewLink,
    infoLink: info.infoLink,
  };
}

export async function searchBooks(
  query: string,
  options: SearchBooksOptions = {},
): Promise<{ totalItems: number; books: Book[] }> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    throw new Error("La recherche Google Books ne peut pas être vide.");
  }

  const {
    maxResults = 10,
    startIndex = 0,
    orderBy,
    langRestrict,
  } = options;

  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > MAX_RESULTS_LIMIT) {
    throw new RangeError(`maxResults doit être compris entre 1 et ${MAX_RESULTS_LIMIT}.`);
  }
  if (!Number.isInteger(startIndex) || startIndex < 0) {
    throw new RangeError("startIndex doit être un entier positif ou nul.");
  }

  const params = new URLSearchParams({
    q: normalizedQuery,
    maxResults: String(maxResults),
    startIndex: String(startIndex),
  });
  if (orderBy) params.set("orderBy", orderBy);
  if (langRestrict) params.set("langRestrict", langRestrict);

  const result = await request<GoogleBooksSearchResponse>(
    createApiUrl("/volumes", params),
  );

  return {
    totalItems: result.totalItems,
    books: (result.items ?? []).map(normalizeGoogleBook),
  };
}

export async function getBook(volumeId: string): Promise<Book> {
  const normalizedId = volumeId.trim();
  if (!normalizedId) {
    throw new Error("L’identifiant Google Books ne peut pas être vide.");
  }

  const volume = await request<GoogleBooksVolume>(
    createApiUrl(`/volumes/${encodeURIComponent(normalizedId)}`, new URLSearchParams()),
  );

  return normalizeGoogleBook(volume);
}
