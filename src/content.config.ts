import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { TRACK_IDS } from './lib/tracks';

const rooms = defineCollection({
  loader: glob({
    base: './src/content/rooms',
    pattern: '*.mdx',
    // "07-xss.mdx" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.mdx$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({
    title: z.string(),
    order: z.number().int().min(0),
    chapter: z.string(),
    track: z.enum(TRACK_IDS),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    minutes: z.number().int().positive(),
    summary: z.string().max(160),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
    questions: z.number().int().min(0),
  }),
});

const quizzes = defineCollection({
  loader: glob({
    base: './src/content/quizzes',
    pattern: '*.mdx',
    // Same ids as rooms: "07-xss.mdx" -> "xss"
    generateId: ({ entry }) => entry.replace(/\.mdx$/, '').replace(/^\d+-/, ''),
  }),
  schema: z.object({}),
});

export const collections = { rooms, quizzes };
