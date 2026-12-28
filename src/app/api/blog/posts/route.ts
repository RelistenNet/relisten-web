import { href } from '@timber-js/app/routes';
import { getAuthor } from '@/lib/blog/authors';
import getPosts from '@/lib/blog/getPosts';
import { METADATA_BASE } from '@/lib/constants';

// The published blog posts, newest first, for the mobile app. Installed app
// versions depend on this shape: add fields, don't rename or remove them.
// There's no body: posts are MDX with web components (footnotes, charts), so
// the app opens `url`.
export function GET() {
  const posts = getPosts()
    // getPosts() includes drafts in development; this never does.
    .filter((post) => !post.is_draft)
    .map((post) => ({
      slug: post.slug,
      title: post.title,
      subtitle: post.subtitle,
      description: post.description ?? null,
      date: post.date,
      authors: post.authors.map((name) => {
        const author = getAuthor(name);
        return { name: author.name, url: author.url ?? null };
      }),
      tags: post.tags ?? [],
      url: new URL(href('/blog/[slug]', { slug: post.slug }), METADATA_BASE).href,
    }));

  return Response.json(
    { posts },
    { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } }
  );
}
