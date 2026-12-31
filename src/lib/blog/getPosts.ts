import 'server-only';

import { allPosts } from 'content-collections';

export default function getPosts(showDrafts?: boolean) {
  let posts = [...allPosts];

  if (!(showDrafts || process.env.NODE_ENV === 'development')) {
    posts = posts.filter((p) => !p.is_draft);
  }

  if (!posts.length) return [];

  return posts.sort((a, b) => {
    // Drafts sorted by modification date first
    if (a.is_draft && !b.is_draft) return -1;
    if (!a.is_draft && b.is_draft) return 1;
    if (a.is_draft && b.is_draft) {
      return new Date(b.stats.modified).getTime() - new Date(a.stats.modified).getTime();
    }
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });
}

export function getPost(slug: string, showDrafts?: boolean) {
  const posts = getPosts(showDrafts);
  return posts.find((p) => p.slug === slug) ?? null;
}

const NEW_POST_DAYS = 30;

/** A post published in the last 30 days: badged "New" on the blog index and in the nav. */
export function isNewPost(post: { date: string; is_draft?: boolean }): boolean {
  if (post.is_draft) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - NEW_POST_DAYS);
  return new Date(post.date) > cutoff;
}

/** The newest published post, if it's new: the nav points visitors to it. */
export function latestNewPost(): { slug: string; title: string } | null {
  const latest = getPosts().find((p) => !p.is_draft);
  return latest && isNewPost(latest) ? { slug: latest.slug, title: latest.title } : null;
}
