import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';

const schema = z.object( {
	title: z.string(),
	description: z.string(),
	path: z.string(),
	source: z.string(),
} );

export const collections = { docs: defineCollection( { loader: glob( { pattern: '**/*.mdx', base: './generated/docs' } ), schema } ) };
