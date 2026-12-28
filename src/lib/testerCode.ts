// The testers' pages as the admin receives them. The list itself is in src/data/testerLinks.ts: never import it from an
// island, its addresses would be readable in the public bundle.
import { shownAppName } from './appColors';

export interface TesterLinks { name: string; beta?: string; dev?: string }

/** The list testerCode() wrote; nothing when it cannot be read. */
export function readTesterCode(code: string | undefined): TesterLinks[] {
	try {
		const list: unknown = JSON.parse([...new TextDecoder().decode(Uint8Array.from(atob(code ?? ''), (c) => c.charCodeAt(0)))].reverse().join(''));
		return Array.isArray(list) ? list : [];
	} catch {
		return [];
	}
}

/** An app's testers' pages, by the name the board or Umami gives it. */
export function linksOf(apps: TesterLinks[], name: string): { label: string; href: string }[] {
	const a = apps.find((x) => x.name === shownAppName(name));
	return [{ label: 'Bêta', href: a?.beta }, { label: 'Dev', href: a?.dev }].filter((l): l is { label: string; href: string } => !!l.href);
}
