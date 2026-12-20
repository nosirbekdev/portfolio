'use client';

import { Button } from '@/components/ui/button';
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/i18n/locale-provider';
import { formatUzPhone, randomId } from '@/lib/utils';
import { contactSchema, type ContactValues } from '@/lib/validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Send } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

/** Fields the API can reject, with the message shown under each. */
const SERVER_FIELDS = ['name', 'email', 'phone', 'telegramUser', 'message'] as const;
type ServerField = (typeof SERVER_FIELDS)[number];

/** "" and a lone "@" mean "no username"; anything else gets exactly one leading "@". */
function normalizeTelegram(value: string) {
	const name = value.trim().replace(/^@+/, '');
	return name ? `@${name}` : '';
}

/**
 * The API answers 422 with `errors: string[]`, class-validator messages that start with
 * the field name ("email must be an email"). Returns the form fields they name.
 */
async function rejectedFields(res: Response): Promise<ServerField[]> {
	try {
		const body = (await res.json()) as { errors?: unknown };
		if (!Array.isArray(body.errors)) return [];
		const named = body.errors.map(error => String(error).split(' ')[0]);
		return SERVER_FIELDS.filter(field => named.includes(field));
	} catch {
		return [];
	}
}

const ContactForm = () => {
	const [isLoading, setIsLoading] = useState(false);
	// The id of the last attempt and what it sent. A retry of the very same message reuses
	// the id, so the API stores it once; an edited message is a new submission.
	const lastAttempt = useRef<{ payload: string; id: string } | null>(null);

	const { t } = useI18n();
	const schema = useMemo(() => contactSchema(t.contact.errors), [t]);

	const form = useForm<ContactValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			message: '',
			email: '',
			name: '',
			phone: '',
			telegramUser: '',
			website: '',
		},
	});

	function onSubmit(values: ContactValues) {
		setIsLoading(true);

		const promise = (async () => {
			const apiUrl = process.env.NEXT_PUBLIC_API_URL;
			if (!apiUrl) {
				throw new Error(t.contact.sendFailed);
			}

			const fields = {
				name: values.name,
				email: values.email,
				message: values.message,
				phone: values.phone || undefined,
				telegramUser: normalizeTelegram(values.telegramUser) || undefined,
				website: values.website || undefined,
			};
			const payload = JSON.stringify(fields);
			const id =
				lastAttempt.current?.payload === payload ? lastAttempt.current.id : randomId();
			lastAttempt.current = { payload, id };

			let res: Response;
			try {
				res = await fetch(`${apiUrl}/contact`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ id, ...fields }),
				});
			} catch {
				throw new Error(t.contact.sendFailed);
			}

			if (res.status === 429) {
				throw new Error(t.contact.tooMany);
			}
			if (res.status === 422) {
				const messages: Record<ServerField, string> = {
					name: t.contact.errors.name,
					email: t.contact.errors.email,
					phone: t.contact.errors.phone,
					telegramUser: t.contact.errors.telegram,
					message: t.contact.errors.invalid,
				};
				for (const field of await rejectedFields(res)) {
					form.setError(field, { type: 'server', message: messages[field] });
				}
				throw new Error(t.contact.checkFields);
			}
			if (!res.ok) {
				throw new Error(t.contact.sendFailed);
			}

			// Cleared only on success, so a failed send keeps what was typed.
			form.reset();
			lastAttempt.current = null;
		})().finally(() => setIsLoading(false));

		toast.promise(promise, {
			loading: t.contact.sending,
			success: t.contact.sent,
			error: (err: Error) => err.message,
		});
	}

	const optional = (
		<span className='ml-2 font-normal text-muted-foreground'>{t.contact.optional}</span>
	);

	return (
		<Form {...form}>
			<form
				onSubmit={form.handleSubmit(onSubmit)}
				noValidate
				className='grid gap-5 rounded-xl border bg-white p-5 dark:bg-secondary sm:grid-cols-2 sm:p-8'
			>
				{/* Honeypot: invisible to people and skipped by keyboards and screen readers. */}
				<input
					type='text'
					tabIndex={-1}
					autoComplete='off'
					aria-hidden='true'
					className='hidden'
					{...form.register('website')}
				/>
				<FormField
					control={form.control}
					name='name'
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t.contact.name}</FormLabel>
							<FormControl>
								<Input autoComplete='name' {...field} disabled={isLoading} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name='email'
					render={({ field }) => (
						<FormItem>
							<FormLabel>{t.contact.email}</FormLabel>
							<FormControl>
								<Input
									type='email'
									autoComplete='email'
									placeholder='name@example.com'
									{...field}
									disabled={isLoading}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name='phone'
					render={({ field }) => (
						<FormItem>
							<FormLabel>
								{t.contact.phone}
								{optional}
							</FormLabel>
							<FormControl>
								<Input
									type='tel'
									autoComplete='tel'
									placeholder='+998 90 123 45 67'
									{...field}
									onChange={event => field.onChange(formatUzPhone(event.target.value))}
									disabled={isLoading}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name='telegramUser'
					render={({ field }) => (
						<FormItem>
							<FormLabel>
								{t.contact.telegram}
								{optional}
							</FormLabel>
							<FormControl>
								<Input
									placeholder='@username'
									{...field}
									disabled={isLoading}
									onChange={event => field.onChange(normalizeTelegram(event.target.value))}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name='message'
					render={({ field }) => (
						<FormItem className='sm:col-span-2'>
							<FormLabel>{t.contact.message}</FormLabel>
							<FormControl>
								<Textarea className='h-40 resize-none' {...field} disabled={isLoading} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button className='w-fit text-base' size={'lg'} type='submit' disabled={isLoading}>
					<span>{isLoading ? t.contact.sending : t.contact.send}</span>
					<Send aria-hidden='true' className='ml-2 h-4 w-4' />
				</Button>
			</form>
		</Form>
	);
};

export default ContactForm;
