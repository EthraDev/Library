export interface AppleBook {
    id: string;
    title: string;
    author: string;
    cover: string;
    rank: number;
    releaseDate: string;
    genres: string[];
    url: string;
    originalCover: string;
}

export interface AppleBookFavorite {
    id: string;
    title: string;
    author: string;
    cover?: string;
    genre?: string;
    description?: string;
    rating?: number;
}