/* "Data changed" signal for the query cache: after a successful write the API calls notifyChange(), and screens that
   show data re-read it. The mock store calls it on commit / reset; an HTTP client calls it after each mutation. */
type Listener = () => void;
const listeners = new Set<Listener>();

export function notifyChange(): void {
  listeners.forEach((l) => l());
}

export function subscribeChanges(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
