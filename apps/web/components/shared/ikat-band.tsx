import { cn } from '@/lib/utils';
import { useId } from 'react';

// Adras (ikat) band. In ikat the warp threads are dyed before weaving, so every
// thread lands a little off its neighbours and the motif edges come out feathered.
// Each 1-unit column below is one warp thread carrying its own vertical offset.

export const TILE_W = 160; // threads per repeat
export const TILE_H = 48;
const REPEATS = 10; // wide enough that the band is always cropped, never stretched
export const MOTIF_W = 40; // threads per motif, two motif kinds alternate
const STEP = 0.5;
const THREAD = 0.92; // thread width, the rest is the gap between threads

export type Dye = 'silk' | 'anor' | 'saffron' | 'emerald';

export const DYES: Record<Dye, string> = {
	silk: 'var(--thread-silk)',
	anor: 'var(--thread-anor)',
	saffron: 'var(--thread-saffron)',
	emerald: 'var(--thread-emerald)',
};

// Seeded so server and client render the same cloth.
export function mulberry32(seed: number) {
	return () => {
		seed |= 0;
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function dyeAt(thread: number, y: number): Dye | null {
	const dx = Math.abs(((thread + 0.5) % MOTIF_W) - MOTIF_W / 2) / (MOTIF_W / 2);
	const dy = Math.abs(y - TILE_H / 2) / (TILE_H / 2);
	const d = dx + dy;
	const kind = Math.floor(thread / MOTIF_W) % 2;

	if (kind === 0) {
		if (d < 0.2) return 'saffron';
		if (d < 0.4) return null;
		if (d < 0.6) return 'silk';
		if (d < 0.88) return 'anor';
		return null;
	}

	if (d < 0.26) return 'silk';
	if (d < 0.5) return 'emerald';
	if (d < 0.64) return 'saffron';
	return null;
}

function weave() {
	const random = mulberry32(1991);
	const paths: Record<Dye, string> = { silk: '', anor: '', saffron: '', emerald: '' };
	let bundleShift = 0;

	for (let thread = 0; thread < TILE_W; thread++) {
		// threads are tied and dyed in bundles, so neighbours share most of the shift
		if (thread % 4 === 0) bundleShift = (random() - 0.5) * 5;
		const shift = bundleShift + (random() - 0.5) * 2;

		let run: Dye | null = null;
		let runStart = 0;
		for (let y = 0; y <= TILE_H; y += STEP) {
			const dye = y < TILE_H ? dyeAt(thread, y + shift) : null;
			if (dye === run) continue;
			if (run) {
				const x = (thread + (1 - THREAD) / 2).toFixed(2);
				paths[run] += `M${x} ${runStart}v${y - runStart}h${THREAD}v${runStart - y}z`;
			}
			run = dye;
			runStart = y;
		}
	}

	return paths;
}

const PATHS = weave();

interface IkatBandProps {
	className?: string;
	/** How many times the motif row repeats down the cloth; more rows make a finer weave. */
	rows?: number;
}

export default function IkatBand({ className, rows = 1 }: IkatBandProps) {
	// Several bands share a page (hero, card, footer), so each needs its own pattern id.
	const tileId = `ikat-${useId().replace(/:/g, '')}`;

	return (
		<div className={cn('ikat-band', className)} aria-hidden='true'>
			{/* 'slice' fits the cloth to the band height and crops the sides, so the
			    thread width follows the band height instead of the viewport width */}
			<svg
				width='100%'
				height='100%'
				viewBox={`0 0 ${TILE_W * REPEATS} ${TILE_H * rows}`}
				preserveAspectRatio='xMidYMid slice'
			>
				<defs>
					<pattern id={tileId} width={TILE_W} height={TILE_H} patternUnits='userSpaceOnUse'>
						{(Object.keys(PATHS) as Dye[]).map(dye => (
							<path key={dye} d={PATHS[dye]} style={{ fill: DYES[dye] }} />
						))}
					</pattern>
				</defs>
				<rect width={TILE_W * REPEATS} height={TILE_H * rows} fill={`url(#${tileId})`} />
			</svg>
		</div>
	);
}
