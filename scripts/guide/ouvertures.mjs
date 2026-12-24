// Traduit les horaires OpenStreetMap (« Tu-Sa 18:00-02:00; PH off ») en plages d'une semaine ordinaire,
// pour que le site sache ce qui est ouvert sans embarquer l'analyseur dans le navigateur.
import OpeningHours from "opening_hours";
process.env.TZ = "Europe/Paris";

const LIEU = { lat: 45.76, lon: 4.84, address: { country_code: "fr", state: "Auvergne-Rhône-Alpes" } };
const LUNDI = new Date(2027, 0, 11); // semaine sans jour férié ni vacances scolaires
const minutes = (d) => Math.round((d - LUNDI) / 60000);

/** [[début, fin], …] en minutes depuis le lundi 0 h, ou null si les horaires sont absents ou illisibles. */
export function plages(texte) {
  if (!texte) return null;
  try {
    const fin = new Date(LUNDI.getTime() + 7 * 86400000);
    const l = new OpeningHours(texte, LIEU, { locale: "fr" }).getOpenIntervals(LUNDI, fin)
      .filter(([, , incertain]) => !incertain)
      .map(([a, b]) => [minutes(a), minutes(b)]);
    return l.length ? l : null;
  } catch { return null; }
}
