import { useLayoutEffect } from 'react';

/** Page title and meta tags (React 19 hoists them into <head>). */
export function Seo({ title, description, canonical, image, noindex }: { title: string; description?: string; canonical?: string; image?: string; noindex?: boolean }) {
  const full = title === 'Sport Heaven' ? title : `${title} | Sport Heaven`;
  // Keep one title across lazy route transitions, including the admin Suspense boundary.
  useLayoutEffect(() => {
    const fallback = document.title;
    document.title = full;
    return () => { document.title = fallback; };
  }, [full]);
  // Search engines need absolute URLs for canonical and social images.
  const abs = (u?: string) => (u && u.startsWith('/') && typeof window !== 'undefined' ? `${window.location.origin}${u}` : u);
  const socialImage = abs(image || '/assets/site/share_card_2627.jpg');
  return (
    <>
      {description && <meta name="description" content={description} />}
      {canonical && <link rel="canonical" href={abs(canonical)} />}
      <meta property="og:title" content={full} />
      {description && <meta property="og:description" content={description} />}
      <meta property="og:image" content={socialImage} />
      <meta name="twitter:title" content={full} />
      {description && <meta name="twitter:description" content={description} />}
      <meta name="twitter:image" content={socialImage} />
      {noindex && <meta name="robots" content="noindex" />}
    </>
  );
}
