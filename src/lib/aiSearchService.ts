import { Product } from '../types';
import { getCategoryName } from './categories';
import { getTimestampMillis } from './homeHelpers';

export interface CatalogSummaryItem {
  id: string;
  title: string;
  category?: string;
  subcategory?: string;
  description?: string;
  location?: string;
  imageHint?: string;
}

export interface ExpandSearchResult {
  keywords: string[];
  matchedIds?: string[];
  relatedIds?: string[];
  correctedQuery?: string;
  answer?: string;
}

export interface VisualSearchResult extends ExpandSearchResult {
  detectedItem?: string;
}

export interface SmartSearchMatchResult {
  products: Product[];
  directMatchCount: number;
  usedRelatedFallback: boolean;
}

export interface SimilarityFields {
  title?: string;
  subtitle?: string;
  category?: string;
  description?: string;
  location?: string;
  extra?: string;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'have',
  'need',
  'want',
  'looking',
  'look',
  'find',
  'best',
  'good',
  'nice',
  'cheap',
  'affordable',
  'where',
  'what',
  'when',
  'how',
  'can',
  'you',
  'please',
  'help',
  'buy',
  'get',
  'sell',
  'item',
  'items',
  'something',
  'anything',
  'around',
  'campus',
  'lasued',
  'lasu',
  'yabatech',
  'augustine',
  'epe',
  'here',
  'near',
  'there',
  'are',
  'any',
  'all',
]);

/**
 * Curated campus marketplace concept groups so related searches immediately
 * find meaningful items even without external LLM APIs.
 */
const SEMANTIC_CONCEPT_GROUPS: readonly (readonly string[])[] = [
  ['bread', 'butter', 'akara', 'egg', 'jam', 'tea', 'sardine', 'sandwich', 'breakfast'],
  ['butter', 'margarine', 'bread', 'spread', 'peanut butter', 'mayo'],
  ['rice', 'jollof', 'fried rice', 'ofada', 'stew', 'beans', 'plantain', 'dodo', 'chicken', 'cooked meals'],
  ['indomie', 'noodles', 'spaghetti', 'macaroni', 'egg', 'fast food'],
  ['snack', 'snacks', 'small chops', 'buns', 'meatpie', 'puff', 'chin chin', 'shawarma', 'pastry'],
  ['food', 'meal', 'eat', 'hungry', 'lunch', 'dinner', 'cooked meals', 'raw foodstuff'],
  ['drink', 'drinks', 'beverage', 'smoothie', 'zobo', 'juice', 'water', 'pure water', 'soda'],
  ['garri', 'yam', 'plantain', 'beans', 'oil', 'tomato', 'raw foodstuff', 'groceries'],
  ['phone', 'iphone', 'android', 'samsung', 'tecno', 'infinix', 'redmi', 'xiaomi', 'smartphone', 'tablet'],
  ['laptop', 'computer', 'pc', 'macbook', 'hp', 'dell', 'lenovo', 'asus', 'acer', 'notebook'],
  ['charger', 'cord', 'cable', 'adapter', 'type c', 'lightning', 'usb', 'earpods', 'airpods', 'earpiece'],
  ['power', 'powerbank', 'power bank', 'oraimo', 'battery', 'solar', 'inverter', 'rechargeable', 'lamp', 'nepa'],
  ['speaker', 'bluetooth', 'headphone', 'headset', 'earpiece', 'airpods', 'earpods', 'audio'],
  ['game', 'ps4', 'ps5', 'xbox', 'console', 'controller', 'pad', 'fifa', 'gaming'],
  ['shoe', 'shoes', 'sneakers', 'footwear', 'nike', 'adidas', 'crocs', 'slides', 'palm', 'sandals', 'boots', 'loafers'],
  ['cloth', 'clothes', 'shirt', 'top', 'hoodie', 'polo', 'tshirt', 'jean', 'trouser', 'gown', 'okrika', 'thrift', 'wear'],
  ['native', 'ankara', 'senator', 'agbada', 'corporate', 'suit', 'wear', 'tailoring'],
  ['bag', 'backpack', 'school bag', 'laptop bag', 'handbag', 'tote', 'purse', 'luggage'],
  ['watch', 'wristwatch', 'smartwatch', 'jewelry', 'necklace', 'bracelet', 'ring', 'glasses'],
  ['bed', 'mattress', 'foam', 'pillow', 'bedsheet', 'duvet', 'blanket', 'bedding', 'bedframe'],
  ['cook', 'cooking', 'gas', 'cylinder', 'burner', 'camp gas', 'kettle', 'electric kettle', 'pot', 'blender', 'hotplate', 'plate', 'utensils'],
  ['fan', 'standing fan', 'rechargeable fan', 'ox', 'binatone', 'cooler', 'furniture', 'chair', 'table', 'mirror'],
  ['book', 'textbook', 'handout', 'past question', 'past questions', 'pq', 'notebook', 'jotter', 'novel', 'stationery', 'calculator'],
  ['repair', 'repairs', 'fix', 'screen', 'cracked', 'battery', 'flashing', 'unlocking', 'technician'],
  ['hair', 'braids', 'knotless', 'wigs', 'wig', 'salon', 'hair styling', 'locs', 'weaving', 'attachment'],
  ['barber', 'barbing', 'haircut', 'fade', 'clipper', 'beard', 'grooming'],
  ['makeup', 'gele', 'nails', 'pedicure', 'manicure', 'lashes', 'beauty'],
  ['print', 'printing', 'photocopy', 'lamination', 'binding', 'typing', 'cyber', 'project', 'formatting'],
  ['design', 'graphic', 'flyer', 'logo', 'poster', 'web', 'website', 'ui', 'photography', 'photo', 'video'],
  ['laundry', 'wash', 'washing', 'iron', 'ironing', 'dry clean', 'starch'],
  ['pos', 'cash', 'withdrawal', 'transfer', 'vtu', 'data', 'airtime', 'mtn', 'airtel', 'glo'],
  ['delivery', 'dispatch', 'errand', 'rider', 'pickup', 'keke', 'bike', 'car hire', 'transport'],
  ['tutor', 'tutoring', 'lesson', 'assignment', 'project help', 'coaching', 'skill'],
  ['hostel', 'room', 'selfcon', 'self-contain', 'self contain', 'single room', 'flat', 'apartment', 'lodge', 'bedspace', 'house', 'rent'],
  ['roommate', 'bunkie', 'flatmate', 'shared room', 'co-tenant'],
];

const SEMANTIC_LOOKUP: Map<string, string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of SEMANTIC_CONCEPT_GROUPS) {
    for (const term of group) {
      const normalized = term.toLowerCase();
      let bucket = map.get(normalized);
      if (!bucket) {
        bucket = new Set<string>();
        map.set(normalized, bucket);
      }
      for (const peer of group) {
        const peerNorm = peer.toLowerCase();
        if (peerNorm !== normalized) {
          bucket.add(peerNorm);
        }
      }
    }
  }
  const result = new Map<string, string[]>();
  for (const [k, set] of map.entries()) {
    result.set(k, Array.from(set));
  }
  return result;
})();

const AI_SEARCH_STORAGE_PREFIX = 'ai_search_';

export function getSearchCacheKey(query: string): string {
  return `${AI_SEARCH_STORAGE_PREFIX}${query.trim()}`;
}

export function readCachedSearchKeywords(
  query: string,
  storage?: Pick<Storage, 'getItem'> | null
): string[] | null {
  const key = getSearchCacheKey(query);
  if (!query.trim()) return null;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;

  if (!targetStorage) return null;

  try {
    const raw = targetStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const clean = parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim());
        return clean.length > 0 ? clean : null;
      }
    } catch {
      const fallback = parseExpandedKeywords(raw);
      return fallback.length > 0 ? fallback : null;
    }

    return null;
  } catch {
    return null;
  }
}

export function writeCachedSearchKeywords(
  query: string,
  keywords: string[],
  storage?: Pick<Storage, 'setItem'> | null
): void {
  if (!query.trim() || keywords.length === 0) return;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;

  if (!targetStorage) return;

  try {
    targetStorage.setItem(getSearchCacheKey(query), JSON.stringify(keywords));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function extractImageHint(images: string[] | undefined): string {
  if (!Array.isArray(images) || images.length === 0) return '';
  const words = new Set<string>();
  for (const url of images) {
    if (typeof url !== 'string' || !url.trim() || url.startsWith('data:')) continue;
    const cleanPath = url.split('?')[0].split('#')[0];
    const fileName = cleanPath.split('/').pop() || '';
    const baseName = fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
    for (const part of baseName.split(/[-_\s]+/)) {
      const normalized = part.toLowerCase().trim();
      if (
        normalized.length >= 3 &&
        !/^[0-9]+$/.test(normalized) &&
        !/^[a-f0-9]{8,}$/i.test(normalized)
      ) {
        words.add(normalized);
      }
    }
  }
  return Array.from(words).slice(0, 8).join(' ');
}

export function buildCatalogSummaryForAi(products: Product[]): CatalogSummaryItem[] {
  return products
    .filter(
      (p) =>
        p.isApproved === true &&
        p.isActive === true &&
        p.categoryId !== 'accommodation' &&
        Boolean(p.id)
    )
    .slice(0, 200)
    .map((p) => ({
      id: p.id as string,
      title: p.title,
      category: getCategoryName(p.categoryId) || p.categoryName,
      subcategory: p.subcategory,
      description: p.description?.slice(0, 180),
      location:
        p.serviceLocation === 'online' || p.locationType === 'online'
          ? 'Online / Delivery'
          : p.serviceLocation === 'mobile'
            ? 'We come to you'
            : p.locationName || p.landmark || p.location || p.storeName || p.shopName,
      imageHint: extractImageHint(p.images),
    }));
}

export function parseExpandedKeywords(rawText: string): string[] {
  if (!rawText) return [];
  const cleaned = rawText
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/```/g, '')
    .replace(/^\s*[-*\d.)]+\s*/gm, '');

  const seen = new Set<string>();
  const keywords: string[] = [];

  for (const part of cleaned.split(/[,\n]+/)) {
    const trimmed = part.trim().replace(/^["'`]+|["'`]+$/g, '');
    const normalized = trimmed.toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      keywords.push(trimmed);
    }
    if (keywords.length >= 8) {
      break;
    }
  }

  return keywords;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function tokenizeWords(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[m][n];
}

/**
 * Computes Sorensen-Dice bigram similarity in [0, 1] between two strings.
 * Useful for ranking listings whose name looks similar to what the user typed.
 */
export function diceSimilarity(a: string, b: string): number {
  const s1 = a.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const s2 = b.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) {
    return s1 === s2 ? 1 : 0;
  }

  const bigrams1 = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i += 1) {
    const bg = s1.slice(i, i + 2);
    bigrams1.set(bg, (bigrams1.get(bg) || 0) + 1);
  }

  let matches = 0;
  for (let i = 0; i < s2.length - 1; i += 1) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams1.get(bg) || 0;
    if (count > 0) {
      matches += 1;
      bigrams1.set(bg, count - 1);
    }
  }

  return (2 * matches) / (s1.length - 1 + (s2.length - 1));
}

function matchesTermOrFuzzy(text: string, term: string): 'exact' | 'fuzzy' | null {
  if (!text || !term) return null;
  const normalizedText = text.toLowerCase();
  const normalizedTerm = term.toLowerCase().trim();
  if (!normalizedTerm) return null;

  if (normalizedTerm.includes(' ')) {
    return normalizedText.includes(normalizedTerm) ? 'exact' : null;
  }

  const boundaryRegex = new RegExp(`\\b${escapeRegExp(normalizedTerm)}`, 'i');
  if (boundaryRegex.test(normalizedText)) {
    return 'exact';
  }

  const words = tokenizeWords(normalizedText);

  if (normalizedTerm.length >= 8) {
    const matchedSubwords = words.filter(
      (w) => w.length >= 4 && normalizedTerm.includes(w)
    );
    if (matchedSubwords.length > 0) {
      return 'exact';
    }
  }

  if (normalizedTerm.length >= 4) {
    const maxAllowedEdits = normalizedTerm.length >= 6 ? 2 : 1;
    for (const word of words) {
      if (word.length < 4) continue;
      if (word.length >= 6 && normalizedTerm.length >= 4 && word.includes(normalizedTerm)) {
        return 'fuzzy';
      }
      if (Math.abs(word.length - normalizedTerm.length) <= maxAllowedEdits) {
        const dist = editDistance(word, normalizedTerm);
        if (dist <= 1) {
          return 'fuzzy';
        }
        if (
          dist === 2 &&
          normalizedTerm.length >= 6 &&
          word[0] === normalizedTerm[0] &&
          diceSimilarity(word, normalizedTerm) >= 0.55
        ) {
          return 'fuzzy';
        }
      }
    }
  }

  return null;
}

/**
 * Generates meaningful campus-relevant semantic keywords for any search query
 * locally (zero external API dependency).
 */
export function getSemanticSearchKeywords(query: string, limit = 8): string[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const collected = new Set<string>();
  const addFromLookup = (term: string) => {
    const peers = SEMANTIC_LOOKUP.get(term);
    if (peers) {
      for (const p of peers) {
        if (p !== normalized && !normalized.includes(p)) {
          collected.add(p);
        }
      }
    }
  };

  addFromLookup(normalized);

  const tokens = tokenizeWords(normalized).filter(
    (t) => t.length >= 2 && !STOPWORDS.has(t)
  );

  for (const token of tokens) {
    addFromLookup(token);

    // Check basic singular/plural variations (e.g., laptops -> laptop, shoes -> shoe)
    if (token.endsWith('s') && token.length >= 4) {
      addFromLookup(token.slice(0, -1));
    } else if (token.length >= 3) {
      addFromLookup(`${token}s`);
    }

    // Check tight typo matches against semantic dictionary keys (single edit/transposition, or high-similarity length>=6)
    if (token.length >= 4) {
      const maxEdits = token.length >= 6 ? 2 : 1;
      for (const dictKey of SEMANTIC_LOOKUP.keys()) {
        if (dictKey.includes(' ')) continue;
        if (Math.abs(dictKey.length - token.length) <= maxEdits) {
          const dist = editDistance(token, dictKey);
          if (
            dist <= 1 ||
            (dist === 2 &&
              token.length >= 6 &&
              dictKey[0] === token[0] &&
              diceSimilarity(token, dictKey) >= 0.58)
          ) {
            collected.add(dictKey);
            addFromLookup(dictKey);
          }
        }
      }
    }
  }

  return Array.from(collected).slice(0, limit);
}

/**
 * Reads all text fields of an item (title, subtitle, category, description,
 * location, extra) and computes a numeric relevance + name-similarity score.
 * Returns 0 when there is no meaningful match.
 */
export function scoreListingSimilarity(
  query: string,
  fields: SimilarityFields,
  expandedKeywords: readonly string[] = []
): number {
  const normalizedQuery = query.trim().toLowerCase();
  const keywords = expandedKeywords
    .map((kw) => kw.trim().toLowerCase())
    .filter(Boolean);

  if (!normalizedQuery && keywords.length === 0) {
    return 0;
  }

  const title = (fields.title || '').toLowerCase();
  const subtitle = (fields.subtitle || '').toLowerCase();
  const category = (fields.category || '').toLowerCase();
  const description = (fields.description || '').toLowerCase();
  const location = (fields.location || '').toLowerCase();
  const extra = (fields.extra || '').toLowerCase();

  let score = 0;

  if (normalizedQuery) {
    if (title === normalizedQuery) {
      score += 32;
    } else if (title.startsWith(normalizedQuery)) {
      score += 22;
    } else if (title.includes(normalizedQuery)) {
      score += 14;
    } else if (subtitle.includes(normalizedQuery) || category.includes(normalizedQuery)) {
      score += 7;
    } else if (
      description.includes(normalizedQuery) ||
      location.includes(normalizedQuery) ||
      extra.includes(normalizedQuery)
    ) {
      score += 4.5;
    }

    const tokens = tokenizeWords(normalizedQuery).filter(
      (t) => t.length >= 2 && !STOPWORDS.has(t)
    );
    const effectiveTokens =
      tokens.length > 0 ? tokens : tokenizeWords(normalizedQuery);

    let matchedTokenCount = 0;

    for (const token of effectiveTokens) {
      let tokenMatched = false;

      const titleHit = matchesTermOrFuzzy(title, token);
      if (titleHit === 'exact') {
        score += 6;
        tokenMatched = true;
      } else if (titleHit === 'fuzzy') {
        score += 3.5;
        tokenMatched = true;
      }

      const subHit =
        matchesTermOrFuzzy(subtitle, token) || matchesTermOrFuzzy(category, token);
      if (subHit === 'exact') {
        score += 2.8;
        tokenMatched = true;
      } else if (subHit === 'fuzzy') {
        score += 1.6;
        tokenMatched = true;
      }

      const bodyHit =
        matchesTermOrFuzzy(description, token) ||
        matchesTermOrFuzzy(location, token) ||
        matchesTermOrFuzzy(extra, token);
      if (bodyHit === 'exact') {
        score += 1.8;
        tokenMatched = true;
      } else if (bodyHit === 'fuzzy') {
        score += 1;
        tokenMatched = true;
      }

      if (tokenMatched) {
        matchedTokenCount += 1;
      }
    }

    // Bonus when all meaningful query words appear together in the item
    if (effectiveTokens.length > 1 && matchedTokenCount === effectiveTokens.length) {
      score += 5;
    }

    // Boost by character-level name similarity when there is already a signal
    // or strong near-exact title similarity (e.g. minor spelling variants)
    const nameSim = diceSimilarity(normalizedQuery, title);
    if (score > 0) {
      score += nameSim * 4;
    } else if (nameSim >= 0.58) {
      score += nameSim * 5;
    }
  }

  for (const kw of keywords) {
    const titleHit = matchesTermOrFuzzy(title, kw);
    if (titleHit === 'exact') {
      score += 5.5;
    } else if (titleHit === 'fuzzy') {
      score += 3;
    } else if (
      matchesTermOrFuzzy(subtitle, kw) ||
      matchesTermOrFuzzy(category, kw)
    ) {
      score += 2.8;
    } else if (
      matchesTermOrFuzzy(description, kw) ||
      matchesTermOrFuzzy(location, kw) ||
      matchesTermOrFuzzy(extra, kw)
    ) {
      score += 1.8;
    }
  }

  return Number(score.toFixed(3));
}

export function matchProductsBySearchKeywords(
  products: Product[],
  originalQuery: string,
  expandedKeywords: string[],
  aiHints?: {
    matchedIds?: string[];
    relatedIds?: string[];
    correctedQuery?: string;
  }
): Product[] {
  const normalizedQuery = originalQuery.trim().toLowerCase();
  const correctedQuery = aiHints?.correctedQuery?.trim().toLowerCase() || '';
  const normalizedKeywords = expandedKeywords
    .map((kw) => kw.trim().toLowerCase())
    .filter(Boolean);

  const matchedIdRank = new Map<string, number>();
  (aiHints?.matchedIds || []).forEach((id, idx) => {
    matchedIdRank.set(id, idx);
  });

  if (
    !normalizedQuery &&
    !correctedQuery &&
    normalizedKeywords.length === 0 &&
    matchedIdRank.size === 0
  ) {
    return products;
  }

  const scored: { product: Product; score: number }[] = [];

  for (const product of products) {
    if (
      product.isApproved !== true ||
      product.isActive !== true ||
      product.categoryId === 'accommodation'
    ) {
      continue;
    }

    const title = product.title || '';
    const subcategory = product.subcategory || '';
    const categoryName =
      getCategoryName(product.categoryId) ||
      product.categoryName ||
      product.categoryId ||
      '';
    const description = product.description || '';
    const location =
      product.locationName ||
      product.landmark ||
      product.location ||
      product.storeName ||
      product.shopName ||
      '';
    const imageHint = extractImageHint(product.images);

    let score = 0;

    if (product.id && matchedIdRank.has(product.id)) {
      const rank = matchedIdRank.get(product.id) ?? 99;
      score += Math.max(8, 18 - rank);
    }

    const queriesToCheck = Array.from(
      new Set([normalizedQuery, correctedQuery].filter(Boolean))
    );

    for (let i = 0; i < queriesToCheck.length; i += 1) {
      const q = queriesToCheck[i];
      const simScore = scoreListingSimilarity(
        q,
        {
          title,
          subtitle: subcategory,
          category: categoryName,
          description,
          location,
          extra: imageHint,
        },
        i === 0 ? normalizedKeywords : []
      );
      score += i === 0 ? simScore : simScore * 0.8;
    }

    if (queriesToCheck.length === 0 && normalizedKeywords.length > 0) {
      score += scoreListingSimilarity(
        '',
        {
          title,
          subtitle: subcategory,
          category: categoryName,
          description,
          location,
          extra: imageHint,
        },
        normalizedKeywords
      );
    }

    if (score > 0) {
      scored.push({ product, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const contactDiff = (b.product.contactCount || 0) - (a.product.contactCount || 0);
    if (contactDiff !== 0) return contactDiff;
    return getTimestampMillis(b.product.createdAt) - getTimestampMillis(a.product.createdAt);
  });

  return scored.map((entry) => entry.product);
}

export function findBestAndRelatedProducts(
  products: Product[],
  originalQuery: string,
  aiResult?: ExpandSearchResult
): SmartSearchMatchResult {
  const activeApproved = products.filter(
    (p) =>
      p.isApproved === true &&
      p.isActive === true &&
      p.categoryId !== 'accommodation'
  );

  const semanticKeywords =
    aiResult?.keywords && aiResult.keywords.length > 0
      ? aiResult.keywords
      : getSemanticSearchKeywords(originalQuery);

  const directMatches = matchProductsBySearchKeywords(
    activeApproved,
    originalQuery,
    semanticKeywords,
    {
      matchedIds: aiResult?.matchedIds,
      relatedIds: aiResult?.relatedIds,
      correctedQuery: aiResult?.correctedQuery,
    }
  );

  if (directMatches.length > 0) {
    if (directMatches.length < 2 && aiResult?.relatedIds?.length) {
      const seen = new Set(directMatches.map((item) => item.id));
      const extras = aiResult.relatedIds
        .map((id) => activeApproved.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p && p.id && !seen.has(p.id)))
        .slice(0, 4);

      return {
        products: [...directMatches, ...extras],
        directMatchCount: directMatches.length,
        usedRelatedFallback: false,
      };
    }

    return {
      products: directMatches,
      directMatchCount: directMatches.length,
      usedRelatedFallback: false,
    };
  }

  if (activeApproved.length === 0) {
    return {
      products: [],
      directMatchCount: 0,
      usedRelatedFallback: false,
    };
  }

  const fallbackList: Product[] = [];
  const seen = new Set<string>();

  for (const id of aiResult?.relatedIds || []) {
    const match = activeApproved.find((p) => p.id === id);
    if (match && match.id && !seen.has(match.id)) {
      seen.add(match.id);
      fallbackList.push(match);
    }
  }

  // Sort remaining fallback candidates by subtle character similarity to the query first, then popularity
  const normalizedQuery = originalQuery.trim().toLowerCase();
  const remaining = [...activeApproved].sort((a, b) => {
    if (normalizedQuery) {
      const simA = diceSimilarity(normalizedQuery, a.title || '');
      const simB = diceSimilarity(normalizedQuery, b.title || '');
      if (Math.abs(simB - simA) > 0.08) {
        return simB - simA;
      }
    }
    const contactDiff = (b.contactCount || 0) - (a.contactCount || 0);
    if (contactDiff !== 0) return contactDiff;
    const viewDiff = (b.viewCount || 0) - (a.viewCount || 0);
    if (viewDiff !== 0) return viewDiff;
    return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
  });

  for (const item of remaining) {
    if (fallbackList.length >= 8) break;
    if (item.id && !seen.has(item.id)) {
      seen.add(item.id);
      fallbackList.push(item);
    }
  }

  return {
    products: fallbackList,
    directMatchCount: 0,
    usedRelatedFallback: true,
  };
}

export function withAbortSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

export function stripMarkdownCodeFences(rawText: string): string {
  return rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

export function parseStructuredSearchPayload(
  rawText: string,
  validCatalogIds: Set<string>
): ExpandSearchResult {
  const cleaned = stripMarkdownCodeFences(rawText);
  if (!cleaned) {
    return { keywords: [] };
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return { keywords: parseExpandedKeywords(rawText) };
  }

  const keywords = Array.isArray(parsed.keywords)
    ? parsed.keywords
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .slice(0, 8)
    : [];

  const matchedIds = Array.isArray(parsed.matchedIds)
    ? Array.from(
        new Set(
          parsed.matchedIds.filter(
            (id): id is string => typeof id === 'string' && validCatalogIds.has(id)
          )
        )
      )
    : [];

  const relatedIds = Array.from(
    new Set(
      (Array.isArray(parsed.relatedIds) ? parsed.relatedIds : []).filter(
        (id): id is string =>
          typeof id === 'string' &&
          validCatalogIds.has(id) &&
          !matchedIds.includes(id)
      )
    )
  );

  const correctedQuery =
    typeof parsed.correctedQuery === 'string' && parsed.correctedQuery.trim()
      ? parsed.correctedQuery.trim()
      : undefined;

  const answer =
    typeof parsed.answer === 'string' && parsed.answer.trim()
      ? parsed.answer.trim()
      : undefined;

  return {
    keywords,
    matchedIds,
    relatedIds,
    correctedQuery,
    answer,
  };
}

export function parseStructuredVisualSearchPayload(
  rawText: string,
  validCatalogIds: Set<string>
): VisualSearchResult {
  const cleaned = stripMarkdownCodeFences(rawText);
  if (!cleaned) {
    return { keywords: [] };
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return { keywords: parseExpandedKeywords(rawText) };
  }

  const base = parseStructuredSearchPayload(cleaned, validCatalogIds);
  const detectedItem =
    typeof parsed.detectedItem === 'string' && parsed.detectedItem.trim()
      ? parsed.detectedItem.trim()
      : undefined;

  return {
    ...base,
    detectedItem,
    correctedQuery: base.correctedQuery || detectedItem,
  };
}

export async function parseSafeJsonResponse<T>(
  response: Response
): Promise<T | null> {
  if (!response.ok) {
    return null;
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() || '';
  if (
    contentType &&
    !contentType.includes('application/json') &&
    !contentType.includes('+json')
  ) {
    return null;
  }

  const rawText = await response.text();
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    return null;
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

/**
 * Corrects misspelled query tokens against the actual vocabulary extracted
 * from live catalog listings (titles, categories, subcategories).
 */
function inferCatalogCorrectedQuery(
  query: string,
  catalog: readonly CatalogSummaryItem[]
): string | undefined {
  if (catalog.length === 0) return undefined;

  const vocabWeights = new Map<string, number>();
  const addVocabWords = (text: string | undefined, weight: number) => {
    if (!text) return;
    for (const word of tokenizeWords(text)) {
      if (word.length >= 4 && !STOPWORDS.has(word)) {
        vocabWeights.set(word, (vocabWeights.get(word) || 0) + weight);
      }
    }
  };

  for (const item of catalog) {
    addVocabWords(item.title, 3);
    addVocabWords(item.category, 1);
    addVocabWords(item.subcategory, 1);
  }
  if (vocabWeights.size === 0) return undefined;

  const queryTokens = tokenizeWords(query);
  let changed = false;
  const correctedTokens = queryTokens.map((token) => {
    if (token.length < 4 || vocabWeights.has(token) || STOPWORDS.has(token)) {
      return token;
    }
    let bestWord = token;
    let bestDist = token.length >= 6 ? 2 : 1;
    let bestWeight = -1;
    for (const [candidate, weight] of vocabWeights.entries()) {
      if (Math.abs(candidate.length - token.length) > bestDist) continue;
      const dist = editDistance(token, candidate);
      const isBetterDist = dist < bestDist;
      const isSameDistBetterWeight =
        dist === bestDist &&
        (weight > bestWeight ||
          (weight === bestWeight && candidate.length < bestWord.length));
      if (isBetterDist || isSameDistBetterWeight) {
        bestDist = dist;
        bestWeight = weight;
        bestWord = candidate;
      }
    }
    if (bestWord !== token) {
      changed = true;
    }
    return bestWord;
  });

  return changed ? correctedTokens.join(' ') : undefined;
}

/**
 * Reads the live catalog + campus semantic graph locally to expand the query,
 * fix spelling against real catalog titles, and rank matched/related listing IDs
 * by name & content similarity — with zero external API keys required.
 */
export async function expandSearchQuery(
  query: string,
  catalog: CatalogSummaryItem[] = [],
  signal?: AbortSignal
): Promise<ExpandSearchResult> {
  const trimmed = query.trim().slice(0, 600);
  if (!trimmed) {
    return { keywords: [] };
  }

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const cachedKeywords = readCachedSearchKeywords(trimmed);
  if (cachedKeywords && catalog.length === 0) {
    return { keywords: cachedKeywords };
  }

  const semanticKeywords = getSemanticSearchKeywords(trimmed, 8);
  const correctedQuery = inferCatalogCorrectedQuery(trimmed, catalog);

  // Combine cached + semantic keywords, preserving order without duplicates
  const mergedKeywordSet = new Set<string>([
    ...(cachedKeywords || []),
    ...semanticKeywords,
  ]);

  if (catalog.length === 0) {
    const keywords = Array.from(mergedKeywordSet).slice(0, 8);
    if (keywords.length > 0) {
      writeCachedSearchKeywords(trimmed, keywords);
    }
    return { keywords };
  }

  const scoredCatalog: Array<{ item: CatalogSummaryItem; score: number }> = [];
  const keywordPool = Array.from(mergedKeywordSet);

  for (const item of catalog) {
    const directScore = scoreListingSimilarity(
      trimmed,
      {
        title: item.title,
        subtitle: item.subcategory,
        category: item.category,
        description: item.description,
        location: item.location,
        extra: item.imageHint,
      },
      keywordPool
    );

    const correctedScore = correctedQuery
      ? scoreListingSimilarity(correctedQuery, {
          title: item.title,
          subtitle: item.subcategory,
          category: item.category,
          description: item.description,
          location: item.location,
          extra: item.imageHint,
        })
      : 0;

    const totalScore = Math.max(directScore, correctedScore * 0.9);
    if (totalScore > 0) {
      scoredCatalog.push({ item, score: totalScore });
    }
  }

  scoredCatalog.sort((a, b) => b.score - a.score);

  const matchedIds = scoredCatalog
    .filter((entry) => entry.score >= 4)
    .slice(0, 24)
    .map((entry) => entry.item.id);

  const relatedIds = scoredCatalog
    .filter((entry) => !matchedIds.includes(entry.item.id))
    .slice(0, 10)
    .map((entry) => entry.item.id);

  // Learn additional co-occurring words from top matched catalog items
  const learnedWordCounts = new Map<string, number>();
  for (const entry of scoredCatalog.slice(0, 5)) {
    const words = tokenizeWords(
      `${entry.item.title} ${entry.item.subcategory || ''}`
    );
    for (const w of words) {
      if (
        w.length >= 3 &&
        !STOPWORDS.has(w) &&
        !trimmed.toLowerCase().includes(w)
      ) {
        learnedWordCounts.set(w, (learnedWordCounts.get(w) || 0) + 1);
      }
    }
  }
  const learnedKeywords = Array.from(learnedWordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([word]) => word);

  for (const kw of learnedKeywords) {
    mergedKeywordSet.add(kw);
  }

  const finalKeywords = Array.from(mergedKeywordSet).slice(0, 8);
  if (finalKeywords.length > 0 && !cachedKeywords) {
    writeCachedSearchKeywords(trimmed, finalKeywords);
  }

  return {
    keywords: finalKeywords,
    matchedIds,
    relatedIds,
    correctedQuery,
  };
}
