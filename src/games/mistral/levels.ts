// Hand-drawn pixel pictures, each settled (every column packed to the floor).
// par = the solver's proven minimum with left/right wind and gravity (levels.test.ts checks it).

export interface Level {
	title: string;
	rows: string[];
	par: number;
}

/** Pixel letter → colour and its French name. */
export const PALETTE: Record<string, [string, string]> = {
	r: ['#8f2d2a', 'rouge garance'],
	t: ['#b9583a', 'terre cuite'],
	o: ['#df8d3a', 'orange'],
	a: ['#b08a3e', 'ocre'],
	y: ['#ecd06c', 'jaune de Naples'],
	s: ['#a9b97f', 'sauge'],
	g: ['#5b7c4a', 'vert olive'],
	c: ['#a3c7d6', 'bleu ciel'],
	b: ['#365f86', 'bleu de Prusse'],
	l: ['#8f84bf', 'lavande'],
	p: ['#d495a0', 'vieux rose'],
	w: ['#f4efe4', 'blanc de chaux'],
	e: ['#a39d91', 'pierre'],
	k: ['#3b3a42', 'ardoise'],
	m: ['#7a5a40', 'noyer'],
	d: ['#2f4a3a', 'cyprès'],
};

export const LEVELS: Level[] = [
	{ title: 'Le champ', par: 2, rows: ['..yy..', '.yyyy.', 'gggggg'] },
	{ title: 'Le cyprès', par: 2, rows: ['..d...', '.ddd..', '.ddd..', 'ssssss'] },
	{ title: 'La meule', par: 3, rows: ['..a...', '.aaa..', 'gaaagg', 'gggggg'] },
	{ title: 'La barque', par: 4, rows: ['...w...', '..ww...', '..www..', 'tttttt.', 'bttttbb', 'bbbbbbb'] },
	{ title: 'Le toit', par: 5, rows: ['..tt..', '.tttt.', '.wwww.', '.wkkw.', 'gggggg'] },
	{ title: 'La fontaine', par: 5, rows: ['...cc...', '..ecce..', '..ceec..', '..eeee..', 'cceeeecc', 'eeeeeeee', 'kkkkkkkk'] },
	{ title: 'Le boulodrome', par: 6, rows: ['.....k....', '..e..k..e.', '.eee.k.eee', '.eee.k.eee', 'aaaaaaaaaa', 'aaeaaaakaa'] },
	{ title: 'La calanque', par: 6, rows: ['.ee.......', 'eeee...cc.', 'eeeec.ceee', 'eeeccceeee', 'eebbbbbbee', 'ebbbwbbbbe', 'bbbwwbbbbb', 'bbbbbbbbbb'] },
	{ title: 'La lavande', par: 8, rows: ['l.l.l.l', 'lglglgl', 'ggggggg', 'mmmmmmm'] },
	{ title: 'Les pins', par: 8, rows: ['.g...g..g', 'ggg.ggggg', 'cmcccmccm', 'cmcccmccm', 'ccbbbbccb', 'bbbbbbbbb'] },
	{ title: 'La maison', par: 8, rows: ['...t....', '..ttt...', '.ttttt..', '.wwwww.d', '.wkwkw.d', '.wwwww.d', 'gwwkwwgd', 'gggggggg'] },
	{ title: 'Le phare', par: 8, rows: ['...r...', '..wrw..', '.cwwwc.', '.cwrwc.', '.cwwwc.', 'bcrrrcb', 'bbeeebb', 'beeeeeb', 'bbbbbbb'] },
	{ title: 'Les oliviers', par: 9, rows: ['.ggg..gg.', 'ggggcgggg', 'cmmcccmmc', 'smmsssmms', 'sssaaasss', 'aaaaaaaaa'] },
	{ title: 'Le marché', par: 9, rows: ['.r.....o.', 'rrr...ooo', 'rrryyyooo', 'wwwyyywww', 'mpmmmmmom', 'mmmmmmmmm'] },
	{ title: 'Les tournesols', par: 10, rows: ['y.y..y.y', 'yoy.yoyy', 'ygy.ygyy', 'sgs.sgss', 'sgssgsss', 'mmmmmmmm'] },
	{ title: 'La ruelle', par: 10, rows: ['..r.....', '.rrr..t.', '.wrw.ttt', '.www.twt', '.wkw.twt', 'pwwwptwt', 'pwkwpttt', 'pwwwpwkw', 'pppppwww', 'eeeeeeee'] },
	{ title: 'La bastide', par: 11, rows: ['....t....', '...ttt...', '..ttttt..', '.twwwwwt.', '.wbwwwbw.', '.wbwmwbw.', 'swwwmwwws', 'sssaaasss'] },
	{ title: 'Le potager', par: 11, rows: ['..p...r..', '.ppp.rrr.', '.gpg.grg.', 'cggg.ggg.', 'cmgmcmgmc', 'mmmmmmmmm', 'aamaaamaa'] },
	{ title: 'Le moulin', par: 13, rows: ['..w.......', '.www...w..', '.cwc..www.', '.eee..cwc.', '.eke..eee.', 'gekeggekeg', 'gggggggggg', 'mmmmmmmmmm'] },
	{ title: 'Le village perché', par: 14, rows: ['....e....', '...eke...', '.d.eee.t.', '.d.eke.tt', 'dddeeettt', 'ddtwwewww', 'dwwkwewkw', 'dwwwwwwww', 'sswwttwss', 'gsssssssg'] },
];

/** Stars for a finished level: 3 only at par. */
export function starsFor(moves: number, par: number): number {
	return moves <= par ? 3 : moves <= par + 2 ? 2 : 1;
}
