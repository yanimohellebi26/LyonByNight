/**
 * The write routes answer 403 with { visitor: true } for the demo account.
 * Tells the visitor why nothing happened; returns true when that was the case.
 */
export async function showVisitorRefusal(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  const json = await res.clone().json().catch(() => null);
  if (!json?.visitor) return false;
  window.alert(json.error);
  return true;
}
