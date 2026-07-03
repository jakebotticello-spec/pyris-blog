import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),          // now a normal schema field (not reserved in Astro 6)
    description: z.string(),
    date: z.preprocess(v => v instanceof Date ? v.toISOString().slice(0, 10) : v, z.string()),
    icon: z.string(),          // Material Icons name, e.g. "inventory"
    faq: z.array(z.object({ q: z.string(), a: z.string().transform(s => s.trim()) })).optional(),
  }),
});

export const collections = { posts };
