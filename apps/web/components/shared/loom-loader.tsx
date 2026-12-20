'use client';

import { useEffect, useState } from 'react';
import { DYES, dyeAt, mulberry32, TILE_H, type Dye } from './ikat-band';

// "Dastgoh" (the loom): the page-load moment. The warp is strung thread by thread, the
// dyed bundles slide into register and the adras diamond resolves, then the cloth is
// lifted off the page with the same feathered edge an ikat motif has.
//
// It is all CSS animation on server-rendered markup, so it plays before hydration and
// hides itself (visibility: hidden) even if the script never runs. See .loom in
// globals.css for the timeline; reduced motion skips it entirely.

const THREADS = 160;
const BUNDLE = 4; // threads are tied and dyed four at a time
const OFFSET = 20; // centres the anor-and-saffron diamond on the screen
const STEP = 0.5;
const REACH = 220; // how far the warp runs above and below the motif row, in threads
// One column per dyed bundle wherever the cloth spans the screen exactly (wider than ~670px).
const LIFT_COLUMNS = THREADS / BUNDLE;

type Bundle = { delay: number; from: number; paths: Partial<Record<Dye, string>> };

function warp() {
	const random = mulberry32(1991);
	const timing = mulberry32(2024);
	const threads: { x: number; delay: number }[] = [];
	const bundles: Bundle[] = [];
	let bundleShift = 0;

	for (let thread = 0; thread < THREADS; thread++) {
		if (thread % BUNDLE === 0) {
			bundleShift = (random() - 0.5) * 5;
			// Bundles near the middle are dyed in first, so the motif opens from its centre.
			const fromCentre = Math.abs(thread + BUNDLE / 2 - THREADS / 2) / (THREADS / 2);
			bundles.push({
				delay: Math.round(fromCentre * 220 + timing() * 120),
				from: Math.round((timing() - 0.5) * 36),
				paths: {},
			});
		}
		const shift = bundleShift + (random() - 0.5) * 2;
		const bundle = bundles[bundles.length - 1];
		const x = thread + 0.5;
		threads.push({ x, delay: Math.round(timing() * 200 + (thread % BUNDLE) * 14) });

		let run: Dye | null = null;
		let runStart = 0;
		for (let y = 0; y <= TILE_H; y += STEP) {
			const dye = y < TILE_H ? dyeAt(thread + OFFSET, y + shift) : null;
			if (dye === run) continue;
			if (run) bundle.paths[run] = `${bundle.paths[run] ?? ''}M${x} ${runStart}V${y}`;
			run = dye;
			runStart = y;
		}
	}

	return { threads, bundles };
}

/** The lift: the cloth's lower edge rises column by column, each a little off its neighbour. */
function liftKeyframes() {
	const random = mulberry32(7);
	const delays: number[] = [];
	let pairDelay = 0;
	for (let column = 0; column < LIFT_COLUMNS; column++) {
		// The middle lifts first, like the dye went in; neighbours pair up, a little off.
		const fromCentre = Math.abs(column + 0.5 - LIFT_COLUMNS / 2) / (LIFT_COLUMNS / 2);
		if (column % 2 === 0) pairDelay = random() * 0.1;
		delays.push(fromCentre * 0.24 + pairDelay + random() * 0.06);
	}

	const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
	const frames: string[] = [];
	for (let f = 0; f <= 12; f++) {
		const t = f / 12;
		const points = ['0 0', '100% 0'];
		for (let column = LIFT_COLUMNS - 1; column >= 0; column--) {
			const p = Math.min(1, Math.max(0, (t - delays[column]) / 0.6));
			const y = Math.round(100 * (1 - ease(p)));
			const right = +((100 * (column + 1)) / LIFT_COLUMNS).toFixed(1);
			const left = +((100 * column) / LIFT_COLUMNS).toFixed(1);
			points.push(`${right}% ${y}%`, `${left}% ${y}%`);
		}
		frames.push(`${Math.round(t * 100)}%{clip-path:polygon(${points.join(',')})}`);
	}
	return `@keyframes loom-lift{${frames.join('')}}`;
}

const CLOTH = warp();
const LIFT = liftKeyframes();

// Survives client-side navigation (including a language switch, which remounts the
// layout), so the loom only plays on a full page load.
let played = false;

export default function LoomLoader({ name }: { name: string }) {
	const [show, setShow] = useState(() => typeof window === 'undefined' || !played);

	useEffect(() => {
		played = true;
		// Long after the cloth is gone (1.6 s) and the hero's own intro, delayed behind it,
		// has finished; removing it earlier would shift that intro.
		const timer = window.setTimeout(() => setShow(false), 3200);
		return () => window.clearTimeout(timer);
	}, []);

	if (!show) return null;

	return (
		<div className='loom' aria-hidden='true'>
			<style>{LIFT}</style>
			<svg className='loom-cloth' viewBox={`0 0 ${THREADS} ${TILE_H}`} focusable='false'>
				<g className='loom-warp'>
					{CLOTH.threads.map(thread => (
						<rect
							key={thread.x}
							x={thread.x - 0.08}
							y={-REACH}
							width={0.16}
							height={TILE_H + REACH * 2}
							style={{ animationDelay: `${thread.delay}ms` }}
						/>
					))}
				</g>
				{CLOTH.bundles.map((bundle, index) => (
					<g
						key={index}
						className='loom-dye'
						style={
							{
								'--loom-from': `${bundle.from}px`,
								animationDelay: `${300 + bundle.delay}ms`,
							} as React.CSSProperties
						}
					>
						{(Object.keys(bundle.paths) as Dye[]).map(dye => (
							<path key={dye} d={bundle.paths[dye]} style={{ stroke: DYES[dye] }} />
						))}
					</g>
				))}
			</svg>
			<p className='loom-mark'>{name}</p>
		</div>
	);
}
