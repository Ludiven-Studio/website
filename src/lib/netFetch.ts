/** fetch, but a lost connection gives a sentence to show: browsers throw « Failed to fetch » or « Load failed ». */
export async function fetchOrSay(url: string, init?: RequestInit): Promise<Response> {
	try {
		return await fetch(url, init);
	} catch {
		const en = typeof document !== 'undefined' && document.documentElement.lang.startsWith('en');
		throw new Error(en ? 'No connection. Try again in a moment.' : 'Pas de connexion. Réessaie dans un instant.');
	}
}
