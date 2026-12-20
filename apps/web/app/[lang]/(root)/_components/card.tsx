import { PageTitle } from '@/components/shared/page-title';
import { ProjectCard } from '@/components/shared/project-card';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { Project } from '@/interfaces/content';

interface ProjectsPageComponent {
	projects: Project[];
	locale: Locale;
}

export function CardProject({ projects, locale }: ProjectsPageComponent) {
	const t = getDictionary(locale).projects;

	return (
		<div className='container pb-20'>
			<PageTitle title={t.heading} lead={t.lead} />

			{projects.length === 0 && (
				<p className='rounded-lg border border-dashed p-10 text-center text-lg text-muted-foreground'>
					{t.empty}
				</p>
			)}

			<ul className='grid gap-x-10 gap-y-14 md:grid-cols-2'>
				{projects.map((project, index) => (
					<li key={project.slug}>
						<ProjectCard project={project} locale={locale} priority={index < 2} />
					</li>
				))}
			</ul>
		</div>
	);
}
