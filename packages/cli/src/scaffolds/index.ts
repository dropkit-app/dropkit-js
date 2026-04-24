import type { Framework } from '../util/framework.js';

export interface Scaffold {
  path: string;
  content: string;
}

export function scaffoldFor(framework: Framework): Scaffold | null {
  switch (framework) {
    case 'next':
      return { path: 'app/api/upload/route.ts', content: NEXT_ROUTE };
    case 'sveltekit':
      return { path: 'src/routes/api/upload/+server.ts', content: SVELTEKIT_ROUTE };
    case 'astro':
      return { path: 'src/pages/api/upload.ts', content: ASTRO_ROUTE };
    case 'remix':
      return { path: 'app/routes/api.upload.tsx', content: REMIX_ROUTE };
    case 'nuxt':
      return { path: 'server/api/upload.post.ts', content: NUXT_ROUTE };
    case 'node':
      return null;
  }
}

const NEXT_ROUTE = `import { dropkit } from '@dropkit/sdk';

const client = dropkit({ key: process.env.DROPKIT_KEY! });

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: 'missing_file' }, { status: 400 });
  }
  const { data, error } = await client.upload(file);
  if (error) return Response.json({ error }, { status: 400 });
  return Response.json(data);
}
`;

const SVELTEKIT_ROUTE = `import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { dropkit } from '@dropkit/sdk';
import type { RequestHandler } from './$types';

const client = dropkit({ key: env.DROPKIT_KEY });

export const POST: RequestHandler = async ({ request }) => {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return json({ error: 'missing_file' }, { status: 400 });
  }
  const { data, error } = await client.upload(file);
  if (error) return json({ error }, { status: 400 });
  return json(data);
};
`;

const ASTRO_ROUTE = `import type { APIRoute } from 'astro';
import { dropkit } from '@dropkit/sdk';

const client = dropkit({ key: import.meta.env.DROPKIT_KEY });

export const POST: APIRoute = async ({ request }) => {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return new Response(JSON.stringify({ error: 'missing_file' }), { status: 400 });
  }
  const { data, error } = await client.upload(file);
  if (error) {
    return new Response(JSON.stringify({ error }), { status: 400 });
  }
  return new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json' },
  });
};
`;

const REMIX_ROUTE = `import type { ActionFunctionArgs } from '@remix-run/node';
import { json } from '@remix-run/node';
import { dropkit } from '@dropkit/sdk';

const client = dropkit({ key: process.env.DROPKIT_KEY! });

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return json({ error: 'missing_file' }, { status: 400 });
  }
  const { data, error } = await client.upload(file);
  if (error) return json({ error }, { status: 400 });
  return json(data);
}
`;

const NUXT_ROUTE = `import { dropkit } from '@dropkit/sdk';

const client = dropkit({ key: process.env.DROPKIT_KEY! });

export default defineEventHandler(async (event) => {
  const form = await readMultipartFormData(event);
  const filePart = form?.find((p) => p.name === 'file');
  if (!filePart?.data) {
    throw createError({ statusCode: 400, statusMessage: 'missing_file' });
  }
  const blob = new Blob([filePart.data], { type: filePart.type });
  const file = Object.assign(blob, { name: filePart.filename ?? 'upload' }) as File;
  const { data, error } = await client.upload(file);
  if (error) {
    throw createError({ statusCode: 400, statusMessage: error.code });
  }
  return data;
});
`;
