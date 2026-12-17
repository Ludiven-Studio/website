import type { Rule } from './engine';

// Pixel pictures, each settled (every column packed to the floor). par = the solver's proven minimum under the
// set's rule, greedy = moves of a player who always sends the most cubes (levels.test.ts checks both).

export interface Level {
	title: string;
	rows: string[];
	par: number;
	/** Moves of a player who always sends the most cubes. */
	greedy: number;
	/** Cubes the best solution sends by roll or burst. */
	chain: number;
	/** One optimal solution, a colour letter then < or > per move (levels.test.ts replays it). */
	sol: string;
}

/** Pixel letter → colour and its French name. */
// Spread apart on 17-12-2026: within any picture, two colours are at least 20 apart (CIEDE2000) for normal vision and
// 12 for red-green colour blindness (scripts/mistral-pictures.py --check).
export const PALETTE: Record<string, [string, string]> = {
	r: ['#7b0c03', 'rouge garance'],
	t: ['#c1542e', 'terre cuite'],
	o: ['#e6933d', 'orange'],
	a: ['#94780a', 'ocre'],
	y: ['#fada68', 'jaune de Naples'],
	s: ['#abcb97', 'sauge'],
	g: ['#638862', 'vert olive'],
	c: ['#a0c8da', 'bleu ciel'],
	b: ['#355f86', 'bleu de Prusse'],
	l: ['#8f84bf', 'lavande'],
	p: ['#dfa2b3', 'vieux rose'],
	w: ['#f8f4e8', 'blanc de chaux'],
	e: ['#898488', 'pierre'],
	k: ['#2c2a3e', 'ardoise'],
	m: ['#6a5544', 'noyer'],
	d: ['#23372d', 'cyprès'],
};

/** The rule each set plays with, as the page explains it. */
export const RULES: Record<Rule, string> = {
	classique: 'Ce qui n\'a plus d\'appui tombe.',
	roule: 'Un cube qui tombe garde l\'élan du vent : il roule après avoir touché, et s\'envole s\'il passe le bord.',
	rassemble: 'Après chaque coup, 3 cubes ou plus d\'une même couleur qui se touchent éclatent.',
};

/** The levels of each rule. Classique: 3 hand-drawn teaching levels, then generated ones kept for their gap to the
 *  greedy player and the moves their falls save; roule and rassemble: generated, kept for their chains. */
export const SETS: Record<Rule, Level[]> = {
	classique: [
		{ title: 'Le champ', par: 2, greedy: 2, chain: 0, sol: 'y<g<', rows: ['..yy..', '.yyyy.', 'gggggg'] },
		{ title: 'Le cyprès', par: 2, greedy: 2, chain: 0, sol: 'd<s<', rows: ['..d...', '.ddd..', '.ddd..', 'ssssss'] },
		{ title: 'La meule', par: 3, greedy: 3, chain: 0, sol: 'g<a<g<', rows: ['..a...', '.aaa..', 'gaaagg', 'gggggg'] },
		{ title: 'Les remparts', par: 4, greedy: 6, chain: 0, sol: 't>y<t<y<', rows: ['t..y.', 'yy.y.', 'yttyt', 'yyyyt'] },
		{ title: 'Le clocher', par: 6, greedy: 7, chain: 0, sol: 'g>t>y<t<g<y<', rows: ['..gt..', '.gttt.', 'gtggyt', 'ygyyyg'] },
		{ title: 'Les terrasses', par: 7, greedy: 9, chain: 0, sol: 'y<g<t<g>g<y<t<', rows: ['..y.t..', '.ttyty.', 'yyttgtg', 'gttgttt', 'gggyggg'] },
		{ title: 'Le lavoir', par: 7, greedy: 11, chain: 0, sol: 't<y>t>g<y<t<g<', rows: ['.y...t', 'gttg.g', 'ttttty', 'tytgtt'] },
		{ title: 'Les tours', par: 7, greedy: 12, chain: 0, sol: 'y>b<y<g<t<g>b<', rows: ['...gy...', '..ttgt..', '.bggbgy.', 'gyyybbbb', 'bggbbbbg'] },
		{ title: 'Le pigeonnier', par: 7, greedy: 13, chain: 0, sol: 'g>y>b>g>t>y<g<', rows: ['.b..t..', '.y..y..', 'tt..ty.', 'ttt.yyy', 'gttbbgg', 'yygtgyg'] },
		{ title: 'La halle', par: 8, greedy: 12, chain: 0, sol: 'b<t<t>y<g>t>g<b<', rows: ['.t..y..g', '.t..t..g', 'bg.tg.yt', 'bbgbt.gg', 'gggggbgg', 'ygggttgt'] },
		{ title: 'Les escaliers', par: 8, greedy: 13, chain: 0, sol: 'g>t>y<t<g<y<b<y<', rows: ['...bg...', '..gggg..', '.tttbbt.', 'gtgbbyyt', 'yggybggg'] },
		{ title: 'Le vieux pont', par: 8, greedy: 13, chain: 0, sol: 'y>g<b<t>y>b>t<y<', rows: ['.g..t..b', '.y..g..t', '.tt.b.yy', 'gby.t.yt', 'bbybbyyy', 'tttttyyb'] },
		{ title: 'La citadelle', par: 9, greedy: 13, chain: 0, sol: 'g>y>t>b>g>y>t>y>b<', rows: ['g..g.g..', 'ygbb.b..', 'ttbtbg.b', 'bgbbtgyb', 'ttttttyy', 'byytgggg'] },
		{ title: 'Les toits', par: 9, greedy: 15, chain: 0, sol: 't>w>b>g>b>y>t<b>w<', rows: ['.t..y...', '.yb.w..g', '.yy.bggt', 'wyybyybt', 'yttbbbbw', 'tbbwwwww', 'ttwbbbgb'] },
		{ title: 'La place', par: 9, greedy: 16, chain: 0, sol: 'g<t<y<b<w<t<b>g<t<', rows: ['..b.....b', '..g.....w', '.ty.wwggg', 'ybyywwttb', 'twbbttggt', 'ggtttttbb', 'tbggttttt'] },
		{ title: 'Le beffroi', par: 10, greedy: 18, chain: 0, sol: 'y<w>b<g<w<t<y<g<t<b<', rows: ['.y..y..y.', '.w..y..t.', '.b..twgg.', 'gg..yggw.', 'ybb.yyyy.', 'wwtggbbbb', 'ywtyyttbb'] },
		{ title: 'Les arcades', par: 11, greedy: 16, chain: 0, sol: 'b>t>g>y>w>b>y>t<g<w<t<', rows: ['bb.....b.', 'ywygg..g.', 'twbyy..tt', 'ggggtbygy', 'twwwytbwt', 'ttttwbbwb', 'tbbbbbbwy'] },
		{ title: 'Le château', par: 11, greedy: 18, chain: 0, sol: 't>t>g>y>w>b>t>g>t>w>y<', rows: ['.t.....t.', '.wg....t.', 'bwwygtwgg', 'wtgttbttt', 'gggttbwww', 'ywwwbbbwy'] },
		{ title: 'La forteresse', par: 11, greedy: 19, chain: 0, sol: 'w>t>w>b>y>g>t>w>y<g>b<', rows: ['..y.....', '..g..wy.', '.bb.wtww', 'wttywgyt', 'ggbggggb', 'ybggwtww', 'ygggbbbb'] },
		{ title: 'Le village haut', par: 12, greedy: 17, chain: 0, sol: 't<y<b<g<w<t<y<b<g<y<t<w<', rows: ['.....b...', '...t.y...', '...y.g..g', 't.ybtb.bb', 'ttyyby.gy', 'gggbtbggg', 'bbgwgyytw'] },
	],
	roule: [
		{ title: 'La pente', par: 3, greedy: 4, chain: 11, sol: 't<y<g<', rows: ['y.t.g', 'ygyyy', 'ggggy', 'tyygg'] },
		{ title: 'Les galets', par: 3, greedy: 4, chain: 16, sol: 'y<y>t<', rows: ['.y..yg', '.g..gg', 'ttgggt', 'tggggg', 'yyttty'] },
		{ title: 'La dégringolade', par: 4, greedy: 7, chain: 37, sol: 'y>b<t>g<', rows: ['...y.wb.', '..yw.wwt', '.wwt.tbb', 'yyygwwwy', 'wwwyyyyg', 'ywggyggw', 'bggtttty'] },
		{ title: 'Le toboggan', par: 5, greedy: 6, chain: 19, sol: 'y<t<y<t<y<', rows: ['tb..g.', 'bb.tb.', 'ggbbbb', 'ggggyt', 'yttyty'] },
		{ title: 'La cascade', par: 5, greedy: 8, chain: 19, sol: 'y>g<y<g<b<', rows: ['...y...', '.t.ggy.', '.b.gbbb', 'ttbbbby', 'bbggytt', 'gyyygby'] },
		{ title: 'L’éboulis', par: 5, greedy: 9, chain: 19, sol: 't>y<b<t<g<', rows: ['..bt.yg', '.tbg.tg', 'ytgbgyy', 'ttgtyyb', 'ybbbtgt'] },
		{ title: 'La rafale', par: 6, greedy: 9, chain: 19, sol: 'b<t<b<g<t<y<', rows: ['......t', '.bgg..t', '.ggy.tt', '.yyttgb', 'yyytgbb', 'bttbgty'] },
		{ title: 'Le grand roulé', par: 6, greedy: 11, chain: 18, sol: 'w<t<w<g<t<w<', rows: ['..t..ygt', 'gtg..wwy', 'gwwwygty', 'tbbbygyy', 'wtwwwgtw'] },
	],
	rassemble: [
		{ title: 'Les grappes', par: 2, greedy: 5, chain: 21, sol: 't<y<', rows: ['.t....', 'ggytgt', 'ytgtgt', 'ygtgtg', 'tytygt'] },
		{ title: 'Le bouquet', par: 4, greedy: 9, chain: 15, sol: 't>y>b<g<', rows: ['.t..b.', '.y..g.', '.gg.yb', 'ttyttb', 'bbtggt'] },
		{ title: 'Les paires', par: 5, greedy: 8, chain: 7, sol: 'y<g<t<t<t>', rows: ['y....', 'tytg.', 'gtyyg', 'gygtt'] },
		{ title: 'Le marché aux fleurs', par: 5, greedy: 13, chain: 21, sol: 'y>y>t<b<g<', rows: ['.t..t..', '.y..b..', '.ttgbt.', '.gygyyb', 'bgttbtg', 'tbybtby'] },
		{ title: 'Les olives', par: 6, greedy: 11, chain: 18, sol: 'y<g>b>y>g>g<', rows: ['......t', 'by...yy', 'ggtyybt', 'ybtbttb', 'btgyybg'] },
		{ title: 'Le panier', par: 6, greedy: 11, chain: 26, sol: 'g>y<b>y>g>b<', rows: ['..t.t.y', '.tytg.b', 'gbggt.t', 'yybytyy', 'gbgbytt', 'ytygbyy'] },
		{ title: 'La récolte', par: 9, greedy: 16, chain: 31, sol: 'g<b<y<b<g>b<y<t<w<', rows: ['....t.y.', '....wwb.', 'y.g.ygtt', 'wtwytgww', 'gyywbtbt', 'gbbgwtyb', 'bwwgygtw'] },
		{ title: 'Le grand rassemblement', par: 9, greedy: 18, chain: 19, sol: 't<y>g>w>b>g<w<y<g<', rows: ['..bw....', '..wggw.t', '..ytyyww', 'ybtbbggy', 'bgytwtby', 'bwwgwtgg'] },
	],
};

/** Stars for a finished level: 3 only at par. */
export function starsFor(moves: number, par: number): number {
	return moves <= par ? 3 : moves <= par + 2 ? 2 : 1;
}
