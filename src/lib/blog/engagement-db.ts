import "server-only";

import { getPayloadClient } from "@/lib/payload";

export async function incrementPublishedPostView(slug: string): Promise<number | null> {
  const payload = await getPayloadClient();
  const client = await payload.db.pool.connect();
  try {
    const result = await client.query<{ view_count: number }>(
      `UPDATE posts
       SET view_count = view_count + 1
       WHERE slug = $1 AND status = 'published' AND (published_at IS NULL OR published_at <= NOW())
       RETURNING view_count`,
      [slug],
    );
    return result.rows[0] ? Number(result.rows[0].view_count) : null;
  } finally {
    client.release();
  }
}

export async function togglePublishedPostLike(
  slug: string,
  clientId: string,
  liked: boolean,
): Promise<{ liked: boolean; likeCount: number } | null> {
  const payload = await getPayloadClient();
  const client = await payload.db.pool.connect();
  try {
    await client.query("BEGIN");
    const postResult = await client.query<{ id: number; like_count: number }>(
      `SELECT id, like_count
       FROM posts
       WHERE slug = $1 AND status = 'published' AND (published_at IS NULL OR published_at <= NOW())
       FOR UPDATE`,
      [slug],
    );
    const post = postResult.rows[0];
    if (!post) {
      await client.query("ROLLBACK");
      return null;
    }

    if (liked) {
      const inserted = await client.query<{ post_id: number }>(
        `INSERT INTO post_likes (post_id, client_id)
         VALUES ($1, $2)
         ON CONFLICT (post_id, client_id) DO NOTHING
         RETURNING post_id`,
        [post.id, clientId],
      );
      const count = inserted.rowCount
        ? await client.query<{ like_count: number }>(
            `UPDATE posts
             SET like_count = like_count + 1
             WHERE id = $1
             RETURNING like_count`,
            [post.id],
          )
        : await client.query<{ like_count: number }>("SELECT like_count FROM posts WHERE id = $1", [
            post.id,
          ]);
      await client.query("COMMIT");
      return { liked: true, likeCount: Number(count.rows[0]?.like_count ?? post.like_count) };
    }

    const removed = await client.query<{ post_id: number }>(
      `DELETE FROM post_likes
       WHERE post_id = $1 AND client_id = $2
       RETURNING post_id`,
      [post.id, clientId],
    );
    const count = removed.rowCount
      ? await client.query<{ like_count: number }>(
          `UPDATE posts
           SET like_count = GREATEST(0, like_count - 1)
           WHERE id = $1
           RETURNING like_count`,
          [post.id],
        )
      : await client.query<{ like_count: number }>("SELECT like_count FROM posts WHERE id = $1", [
          post.id,
        ]);
    await client.query("COMMIT");
    return { liked: false, likeCount: Number(count.rows[0]?.like_count ?? 0) };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function getPublishedPostEngagement(slugs: string[]) {
  const payload = await getPayloadClient();
  const client = await payload.db.pool.connect();
  try {
    const result = await client.query<{
      slug: string;
      view_count: number;
      like_count: number;
    }>(
      `SELECT slug, view_count, like_count
       FROM posts
       WHERE status = 'published' AND (published_at IS NULL OR published_at <= NOW()) AND slug = ANY($1::varchar[])`,
      [slugs],
    );
    return result.rows.map((row) => ({
      slug: row.slug,
      viewCount: Number(row.view_count),
      likeCount: Number(row.like_count),
    }));
  } finally {
    client.release();
  }
}

export async function getLikedPublishedPostSlugs(slugs: string[], clientId: string) {
  const payload = await getPayloadClient();
  const client = await payload.db.pool.connect();
  try {
    const result = await client.query<{ slug: string }>(
      `SELECT posts.slug
       FROM post_likes
       INNER JOIN posts ON posts.id = post_likes.post_id
       WHERE posts.status = 'published'
         AND (posts.published_at IS NULL OR posts.published_at <= NOW())
         AND posts.slug = ANY($1::varchar[])
         AND post_likes.client_id = $2`,
      [slugs, clientId],
    );
    return result.rows.map((row) => row.slug);
  } finally {
    client.release();
  }
}
