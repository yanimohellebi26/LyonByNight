/** Choices offered by the venue filters. Music is matched as a substring by /api/lieux. */
export const MUSIC_GENRES = [
  "Electro",
  "House",
  "Techno",
  "Rock",
  "Jazz",
  "Lounge",
  "DJ",
  "Live",
  "Latino",
  "Hip-hop",
  "Pop",
  "Reggaeton",
] as const;

export const PRICE_OPTIONS = ["€", "€€", "€€€"] as const;

export const ARRONDISSEMENTS = ["1er", "2e", "3e", "4e", "5e", "6e", "7e", "8e", "9e"] as const;

/** Adds or removes a genre from the comma separated `musique` parameter. */
export function toggleGenre(musique: string | null, genre: string): string | null {
  const current = musique ? musique.split(",") : [];
  const key = genre.toLowerCase();
  const next = current.includes(key) ? current.filter((g) => g !== key) : [...current, key];
  return next.length > 0 ? next.join(",") : null;
}
