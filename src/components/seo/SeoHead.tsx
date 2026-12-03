import { Helmet } from 'react-helmet-async';
import { OG_IMAGE_URL, SITE_DOMAIN, SITE_NAME } from '../../lib/constants';
import {
  buildCanonicalUrl,
  formatMetaDescription,
  getRobotsDirective,
} from '../../lib/seoHelpers';

export { formatMetaDescription };

const DEFAULT_EPE_KEYWORDS =
  'Epe Market Plug, Epe Marketplace, LASUED Epe, LASU Epe, YABATECH Epe, Augustine University Ilara-Epe, Epe Main Market, Odomola, Araga, student hostels Epe, Epe delivery riders';

export interface SeoHeadProps {
  title: string;
  ogTitle?: string;
  description?: string;
  keywords?: string;
  url?: string;
  image?: string;
  type?: string;
  noIndex?: boolean;
}

export function SeoHead({
  title,
  ogTitle,
  description,
  keywords = DEFAULT_EPE_KEYWORDS,
  url,
  image = OG_IMAGE_URL,
  type = 'website',
  noIndex = false,
}: SeoHeadProps) {
  const resolvedOgTitle = ogTitle?.trim() || title;
  const resolvedPageTitle = title.includes(SITE_NAME)
    ? title
    : `${title} | ${SITE_NAME}`;
  const resolvedDescription = formatMetaDescription(description);
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : `https://${SITE_DOMAIN}`;
  const resolvedCanonical = buildCanonicalUrl({
    explicitUrl: url,
    origin: typeof window !== 'undefined' ? window.location.origin : undefined,
    pathname:
      typeof window !== 'undefined' ? window.location.pathname : undefined,
  });
  const robotsDirective = getRobotsDirective(noIndex);

  const rawImage =
    image && !image.trim().startsWith('data:') ? image.trim() : OG_IMAGE_URL;
  const safeImage = rawImage.startsWith('/') ? `${origin}${rawImage}` : rawImage;
  const isDefaultOgCard = safeImage.includes('/og-image.png');

  return (
    <Helmet>
      <title>{resolvedPageTitle}</title>
      <meta name="description" content={resolvedDescription} />
      <meta name="keywords" content={keywords} />
      <meta name="geo.region" content="NG-LA" />
      <meta name="geo.placename" content="Epe, Lagos State, Nigeria" />
      <meta name="robots" content={robotsDirective} />
      <link rel="canonical" href={resolvedCanonical} />
      <meta property="og:type" content={type} />
      <meta property="og:locale" content="en_NG" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={resolvedOgTitle} />
      <meta property="og:description" content={resolvedDescription} />
      <meta property="og:image" content={safeImage} />
      {safeImage.startsWith('https://') && (
        <meta property="og:image:secure_url" content={safeImage} />
      )}
      {isDefaultOgCard && <meta property="og:image:type" content="image/png" />}
      {isDefaultOgCard && <meta property="og:image:width" content="1200" />}
      {isDefaultOgCard && <meta property="og:image:height" content="630" />}
      <meta property="og:image:alt" content={resolvedOgTitle} />
      <meta property="og:url" content={resolvedCanonical} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={resolvedOgTitle} />
      <meta name="twitter:description" content={resolvedDescription} />
      <meta name="twitter:image" content={safeImage} />
      <meta name="twitter:image:alt" content={resolvedOgTitle} />
    </Helmet>
  );
}
