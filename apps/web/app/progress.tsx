'use client';

import { AppProgressBar as ProgressBar } from 'next-nprogress-bar';

const Providers = ({ children }: { children: React.ReactNode }) => {
	return (
		<>
			{children}
			{/* Drawn as one dyed ikat thread in globals.css (#nprogress .bar). */}
			<ProgressBar
				height='3px'
				color='var(--thread-anor)'
				options={{ showSpinner: false }}
				shallowRouting
			/>
		</>
	);
};

export default Providers;
