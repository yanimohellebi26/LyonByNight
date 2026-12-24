import type { Lieu } from "@/types/guide";

/** Fast food and chains: nobody opens a guide of Lyon to be sent there. */
const CHAINES =
  /burger king|mcdo|\bkfc\b|domino|subway|five guys|\bquick\b|brioche dor|pizz'?appel|sushi shop|starbucks|columbus|pizza hut|o'?tacos|bagelstein|del arte|buffalo grill|hippopotamus|l[ée]on de bruxelles|class'?croute|pomme de pain|^paul$/i;
const REPAS = ["restaurant", "bouchon", "vegetarien"];
/** Tea rooms and cafés that serve food by day */
const JOUR = ["coffee_shop", "tea", "cake", "breakfast", "sandwich", "ice_cream", "dessert"];
/** Adult venues, filed with the clubs by our sources. */
const ADULTES = /strip|vertige x|sauna|libertin/i;

export const estBar = (l: Lieu) => l.univers === "sortir" && !l.genres.includes("club") && !ADULTES.test(l.nom);
export const estSortie = (l: Lieu) => l.univers === "sortir" && !ADULTES.test(l.nom);
export const estRestaurant = (l: Lieu) =>
  l.univers === "manger" &&
  l.genres.some((g) => REPAS.includes(g)) &&
  !l.cuisine.some((c) => JOUR.includes(c)) &&
  !CHAINES.test(l.nom);

/** Places with something to show come up more often: a guide that names them, a photograph, a kind of food. */
export const interet = (l: Lieu) =>
  1 +
  Math.min(l.guides.length, 3) +
  (l.photo ? 2 : 0) +
  (l.genres.includes("bouchon") ? 2 : 0) +
  (l.cuisine.length > 0 || l.genres.length > 1 ? 1 : 0);
