export interface Review {
    text: string;
    themes?: string[];
}

export const REVIEWS: Record<string, Review> = {
    "ID_GOOGLE_BOOKS": {
        text: "Ce roman a été un véritable coup de cœur...",
        themes: [
            "Fantasy",
            "Complot politique",
            "Pouvoir",
            "Opéra",
            "Amitié",
            "Différence"
        ]
    }
};