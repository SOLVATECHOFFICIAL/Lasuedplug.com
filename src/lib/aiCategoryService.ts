import {
  ALL_MARKETPLACE_CATEGORIES,
  getCategoriesForAdType,
  MasterCategory,
  PRODUCT_CATEGORIES,
} from './categories';
import { AdType } from '../types';
import { editDistance, tokenizeWords } from './aiSearchService';

export interface CategorySuggestion {
  categoryId: string;
  subcategory: string;
}

export interface CategorySuggestionResult {
  suggestion: CategorySuggestion | null;
  isFallback?: boolean;
}

export const MARKETPLACE_CATEGORIES: readonly MasterCategory[] =
  ALL_MARKETPLACE_CATEGORIES;

export const DEFAULT_CATEGORY_SUGGESTION: CategorySuggestion = {
  categoryId: PRODUCT_CATEGORIES[0].id,
  subcategory: PRODUCT_CATEGORIES[0].subs[0],
};

const AI_CATEGORY_STORAGE_PREFIX = 'ai_cat_';

/**
 * Rich Nigerian campus domain knowledge for instant, zero-API-key
 * category & subcategory classification.
 */
const SUBCATEGORY_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  // Electronics & Gadgets
  'Phones & Tablets': [
    'phone', 'iphone', 'android', 'samsung', 'tecno', 'infinix', 'redmi',
    'xiaomi', 'itel', 'oppo', 'vivo', 'nokia', 'pixel', 'ipad', 'tablet',
    'smartphone', 'sim', '64gb', '128gb', '256gb',
  ],
  'Laptops & Computers': [
    'laptop', 'macbook', 'hp', 'dell', 'lenovo', 'asus', 'acer', 'toshiba',
    'pc', 'desktop', 'computer', 'core i3', 'core i5', 'core i7', 'ryzen',
    'ram', 'ssd', 'hdd', 'monitor', 'keyboard', 'mouse', 'flash drive',
  ],
  'Phone Accessories': [
    'charger', 'cord', 'cable', 'earpods', 'airpods', 'earpiece', 'headset',
    'headphones', 'bluetooth', 'speaker', 'pouch', 'case', 'screen guard',
    'tempered glass', 'ring light', 'tripod', 'selfie stick', 'smartwatch',
  ],
  'Gaming & Console Rentals': [
    'ps4', 'ps5', 'ps3', 'playstation', 'xbox', 'nintendo', 'console',
    'gamepad', 'controller', 'fifa', 'pes', 'gaming', 'fc24', 'fc25',
  ],
  'Power Banks & Charging': [
    'power bank', 'powerbank', 'oraimo', 'new age', '20000mah', '10000mah',
    '30000mah', 'fast charger', 'solar', 'inverter', 'extension box', 'extension',
    'rechargeable', 'battery',
  ],

  // Fashion & Clothing
  'Shoes & Sneakers': [
    'shoe', 'shoes', 'sneakers', 'sneaker', 'nike', 'adidas', 'jordan',
    'puma', 'crocs', 'slides', 'palm', 'palms', 'sandals', 'heels',
    'loafers', 'boots', 'canvas', 'footwear', 'timberland',
  ],
  'Bags & Backpacks': [
    'bag', 'bags', 'backpack', 'school bag', 'laptop bag', 'handbag',
    'tote', 'crossbody', 'purse', 'wallet', 'luggage', 'travel bag', 'box',
  ],
  'Thrift Clothes (Okrika)': [
    'okrika', 'thrift', 'bale', 'hoodie', 'tshirt', 't-shirt', 'shirt',
    'polo', 'jean', 'jeans', 'trouser', 'trousers', 'cargo', 'joggers',
    'jacket', 'gown', 'top', 'crop top', 'skirt', 'shorts', 'cloth', 'clothes',
  ],
  'Native & Corporate Wear': [
    'native', 'ankara', 'senator', 'agbada', 'kaftan', 'aso ebi', 'lace',
    'suit', 'blazer', 'corporate', 'office wear', 'tie', 'dress shirt',
  ],
  'Jewelry & Watches': [
    'watch', 'wristwatch', 'jewelry', 'jewellery', 'necklace', 'chain',
    'bracelet', 'ring', 'earring', 'earrings', 'sunglasses', 'glasses', 'shades',
  ],

  // Books & Academics
  'Textbooks & Handouts': [
    'textbook', 'textbooks', 'book', 'books', 'handout', 'handouts',
    'manual', 'novel', 'course material', 'gst', 'edu', 'csc', 'mth', 'bio',
  ],
  'Past Questions': [
    'past question', 'past questions', 'pq', 'exam', 'test', 'cbt',
  ],
  Stationery: [
    'stationery', 'pen', 'biro', 'pencil', 'notebook', 'jotter', 'exercise book',
    'calculator', 'casio', 'scientific calculator', 'ruler', 'drawing board',
    'lab coat', 'marker', 'highlighter', 'folder',
  ],

  // Hostel Essentials
  Bedding: [
    'bed', 'bedding', 'mattress', 'foam', 'pillow', 'bedsheet', 'duvet',
    'blanket', 'mosquito net', 'curtain', 'curtains',
  ],
  'Cooking Utensils': [
    'gas', 'cylinder', 'camp gas', 'burner', 'kettle', 'electric kettle',
    'pot', 'pots', 'pan', 'frying pan', 'blender', 'hotplate', 'hot plate',
    'plate', 'plates', 'spoon', 'cutlery', 'cooler', 'flask', 'microwave', 'fridge',
  ],
  Furniture: [
    'chair', 'table', 'reading table', 'desk', 'wardrobe', 'shelf', 'rack',
    'shoe rack', 'mirror', 'bucket', 'broom', 'mop', 'fan', 'standing fan',
  ],
  'Hostel Decor & Painting': [
    'decor', 'decoration', 'wallpaper', 'led', 'strip light', 'rug', 'carpet',
    'poster', 'frame', 'painting', 'paint', 'flower', 'plant',
  ],

  // Food & Groceries
  'Small Chops & Snacks (Buns, Meatpie, Bread & Egg)': [
    'small chops', 'snack', 'snacks', 'buns', 'puff', 'puff puff', 'meatpie',
    'meat pie', 'samosa', 'spring roll', 'bread', 'egg', 'akara', 'butter',
    'cake', 'cupcake', 'doughnut', 'chin chin', 'shawarma', 'burger',
  ],
  'Cooked Meals': [
    'jollof', 'fried rice', 'ofada', 'rice', 'beans', 'stew', 'soup', 'egusi',
    'ewedu', 'amala', 'eba', 'semo', 'fufu', 'indomie', 'spaghetti', 'noodles',
    'chicken', 'turkey', 'fish', 'plantain', 'dodo', 'cooked', 'meal', 'plate',
  ],
  'Fast Food & Smoothies': [
    'smoothie', 'smoothies', 'parfait', 'yoghurt', 'yogurt', 'ice cream',
    'milkshake', 'waffle', 'pancake', 'pizza', 'fast food', 'sharwarma',
  ],
  'Raw Foodstuff': [
    'raw', 'garri', 'yam', 'tomato', 'pepper', 'onion', 'palm oil', 'groundnut oil',
    'crayfish', 'stockfish', 'bag of rice', 'semovita', 'golden morn', 'milo',
    'milk', 'sugar', 'custard', 'cornflakes', 'groceries', 'provision',
  ],
  'Drinks & Beverages': [
    'drink', 'drinks', 'zobo', 'tigernut', 'kunu', 'juice', 'soda', 'coke',
    'fanta', 'sprite', 'malt', 'tea', 'coffee', 'chocolate', 'beverage',
  ],
  'Water Delivery': [
    'water', 'pure water', 'sachet water', 'dispenser', 'bottled water', 'eva',
  ],

  // Services: Tech & Repairs
  'Phone Repairs': [
    'phone repair', 'screen replacement', 'cracked screen', 'broken screen',
    'charging port', 'touchpad', 'iphone repair', 'android repair', 'battery replacement',
  ],
  'Phone Flashing & Unlocking': [
    'flashing', 'flash', 'unlock', 'unlocking', 'frp', 'icloud', 'software',
  ],
  'Laptop Repairs': [
    'laptop repair', 'windows', 'os', 'formatting', 'hinge', 'keyboard replacement',
    'motherboard', 'ram upgrade', 'ssd upgrade',
  ],
  'Appliance Repairs': [
    'appliance', 'fan repair', 'iron repair', 'kettle repair', 'tv repair', 'fridge repair',
  ],

  // Services: Beauty & Grooming
  'Hair Styling': [
    'hair', 'braid', 'braids', 'braiding', 'knotless', 'cornrows', 'ghana weaving',
    'wig', 'wigs', 'frontal', 'closure', 'revamp', 'locs', 'dreadlocks', 'salon',
  ],
  Barbing: [
    'barbing', 'barber', 'haircut', 'hair cut', 'fade', 'clipper', 'shave', 'beard',
  ],
  'Makeup & Gele': [
    'makeup', 'make up', 'mua', 'gele', 'glam', 'bridal', 'lashes', 'brow',
  ],
  'Nails & Pedicure': [
    'nails', 'nail', 'acrylic', 'manicure', 'pedicure', 'press on', 'gel polish',
  ],

  // Services: Cyber & Printing
  'Cyber Cafe (Typing)': [
    'typing', 'type', 'cyber', 'cafe', 'registration', 'jamb', 'waec', 'portal', 'cv',
  ],
  'Photocopy & Lamination': [
    'photocopy', 'xerox', 'lamination', 'laminate', 'scanning', 'scan',
  ],
  'Printing & Binding': [
    'print', 'printing', 'binding', 'spiral', 'spiral binding', 'color print', 'colour print',
  ],
  'Project Formatting': [
    'project', 'thesis', 'seminar', 'formatting', 'typesetting', 'powerpoint', 'slides',
  ],

  // Services: Creative & Professional
  'Graphic Design': [
    'graphic', 'graphics', 'flyer', 'logo', 'poster', 'banner', 'photoshop',
    'canva', 'coreldraw', 'branding',
  ],
  'Web Design': [
    'web', 'website', 'webapp', 'landing page', 'react', 'wordpress', 'app development',
  ],
  Photography: [
    'photo', 'photography', 'photographer', 'photoshoot', 'portrait', 'videography', 'camera',
  ],
  'Event Rentals': [
    'event rental', 'sound system', 'speaker rental', 'canopy', 'chairs', 'decoration',
  ],
  'Event Tickets': [
    'ticket', 'tickets', 'concert', 'party', 'rave', 'show', 'dinner', 'award night',
  ],

  // Services: Everyday Services
  'Laundry & Ironing': [
    'laundry', 'wash', 'washing', 'ironing', 'iron', 'dry clean', 'starch', 'folded',
  ],
  Tailoring: [
    'tailor', 'tailoring', 'sew', 'sewing', 'alteration', 'amendment', 'fashion designer',
  ],
  'POS & Cash Out': [
    'pos', 'cash', 'cash out', 'withdraw', 'withdrawal', 'transfer', 'deposit',
  ],
  'Delivery & Errands': [
    'delivery', 'dispatch', 'errand', 'errands', 'pickup', 'dropoff', 'parcel',
  ],
  'Bike/Keke/Car Hire': [
    'bike', 'okada', 'keke', 'cab', 'car hire', 'ride', 'shuttle', 'transport',
  ],
  'VTU (Data/Airtime)': [
    'vtu', 'data', 'airtime', 'mtn', 'airtel', 'glo', '9mobile', 'sme data', 'recharge card',
  ],

  // Services: Academic & Skills
  'Private Tutoring': [
    'tutor', 'tutoring', 'lesson', 'tutorials', 'tutorial', 'coaching', 'home lesson',
  ],
  'Project Help': [
    'project help', 'assignment', 'research', 'data analysis', 'spss', 'python', 'matlab',
  ],
  'Skill Acquisition': [
    'skill', 'training', 'learn', 'bootcamp', 'workshop', 'masterclass', 'course',
  ],
};

export function getDefaultCategorySuggestion(
  adType: AdType = 'item'
): CategorySuggestion {
  const list = getCategoriesForAdType(adType);
  return {
    categoryId: list[0].id,
    subcategory: list[0].subs[0],
  };
}

export function getCategoryCacheKey(title: string, description = ''): string {
  const keyBase = title.trim() || description.trim().slice(0, 80);
  return `${AI_CATEGORY_STORAGE_PREFIX}${keyBase}`;
}

export function readCachedCategorySuggestion(
  title: string,
  description: string,
  categories: readonly MasterCategory[],
  storage?: Pick<Storage, 'getItem'> | null
): CategorySuggestion | null {
  const trimmedKeyBase = title.trim() || description.trim();
  if (!trimmedKeyBase) return null;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;

  if (!targetStorage) return null;

  try {
    const raw = targetStorage.getItem(getCategoryCacheKey(title, description));
    if (!raw) return null;

    let candidateCategoryId = '';
    let candidateSubcategory = '';

    try {
      const parsed = JSON.parse(raw) as {
        categoryId?: unknown;
        subcategory?: unknown;
      };
      if (
        typeof parsed?.categoryId === 'string' &&
        typeof parsed?.subcategory === 'string'
      ) {
        candidateCategoryId = parsed.categoryId;
        candidateSubcategory = parsed.subcategory;
      }
    } catch {
      const fromLine = parseCategorySuggestion(raw, categories);
      if (fromLine) return fromLine;
      return null;
    }

    if (!candidateCategoryId) return null;

    const matchedCategory = categories.find(
      (cat) => cat.id.toLowerCase() === candidateCategoryId.toLowerCase()
    );
    if (!matchedCategory) return null;

    const matchedSubcategory =
      matchedCategory.subs.find(
        (sub) => sub.toLowerCase() === candidateSubcategory.toLowerCase()
      ) || matchedCategory.subs[0];

    return {
      categoryId: matchedCategory.id,
      subcategory: matchedSubcategory,
    };
  } catch {
    return null;
  }
}

export function writeCachedCategorySuggestion(
  title: string,
  description: string,
  suggestion: CategorySuggestion,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const trimmedKeyBase = title.trim() || description.trim();
  if (!trimmedKeyBase) return;

  const targetStorage =
    storage !== undefined
      ? storage
      : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;

  if (!targetStorage) return;

  try {
    targetStorage.setItem(
      getCategoryCacheKey(title, description),
      JSON.stringify(suggestion)
    );
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function parseCategorySuggestion(
  rawText: string,
  categories: readonly MasterCategory[] = PRODUCT_CATEGORIES
): CategorySuggestion | null {
  if (!rawText) return null;

  const firstLine = rawText
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/```/g, '')
    .trim()
    .split(/\r?\n/)[0]
    .trim();

  const parts = firstLine.split('|');
  if (parts.length < 2) return null;

  const rawCategory = parts[0].trim().toLowerCase();
  const rawSubcategory = parts.slice(1).join('|').trim();

  const matchedCategory =
    categories.find((cat) => cat.id.toLowerCase() === rawCategory) ||
    categories.find((cat) => cat.name.toLowerCase() === rawCategory);

  if (!matchedCategory) return null;

  const matchedSubcategory =
    matchedCategory.subs.find(
      (sub) => sub.toLowerCase() === rawSubcategory.toLowerCase()
    ) ||
    matchedCategory.subs.find(
      (sub) =>
        sub.toLowerCase().includes(rawSubcategory.toLowerCase()) ||
        rawSubcategory.toLowerCase().includes(sub.toLowerCase())
    ) ||
    matchedCategory.subs[0];

  return {
    categoryId: matchedCategory.id,
    subcategory: matchedSubcategory,
  };
}

function scoreKeywordInText(
  titleLower: string,
  descLower: string,
  titleTokens: readonly string[],
  descTokens: readonly string[],
  keyword: string
): number {
  const kw = keyword.toLowerCase().trim();
  if (!kw) return 0;

  if (kw.includes(' ')) {
    if (titleLower.includes(kw)) return 7;
    if (descLower.includes(kw)) return 4;
    return 0;
  }

  let score = 0;
  const wordBoundary = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  if (wordBoundary.test(titleLower)) {
    score += 6;
  } else if (titleLower.includes(kw) && kw.length >= 4) {
    score += 3.5;
  } else if (kw.length >= 4) {
    const maxEdits = kw.length >= 6 ? 2 : 1;
    for (const token of titleTokens) {
      if (Math.abs(token.length - kw.length) <= maxEdits && editDistance(token, kw) <= maxEdits) {
        score += 3;
        break;
      }
    }
  }

  if (wordBoundary.test(descLower)) {
    score += 3;
  } else if (descLower.includes(kw) && kw.length >= 4) {
    score += 1.5;
  } else if (kw.length >= 4 && score === 0) {
    const maxEdits = kw.length >= 6 ? 2 : 1;
    for (const token of descTokens) {
      if (Math.abs(token.length - kw.length) <= maxEdits && editDistance(token, kw) <= maxEdits) {
        score += 1.5;
        break;
      }
    }
  }

  return score;
}

/**
 * Classifies a listing title & description directly against the app's real
 * category and subcategory taxonomy using weighted keyword & fuzzy matching.
 */
export function classifyCategoryLocally(
  title: string,
  description: string,
  adType: AdType = 'item'
): CategorySuggestionResult {
  const trimmedTitle = title.trim();
  const trimmedDesc = description.trim();
  const fallbackSuggestion = getDefaultCategorySuggestion(adType);

  if (!trimmedTitle && !trimmedDesc) {
    return { suggestion: null };
  }

  const targetCategories = getCategoriesForAdType(adType);
  const titleLower = trimmedTitle.toLowerCase();
  const descLower = trimmedDesc.toLowerCase();
  const titleTokens = tokenizeWords(titleLower);
  const descTokens = tokenizeWords(descLower);

  let bestScore = 0;
  let bestSuggestion: CategorySuggestion | null = null;

  for (const cat of targetCategories) {
    const catWords = tokenizeWords(`${cat.id} ${cat.name}`);
    let catBonus = 0;
    for (const cw of catWords) {
      if (cw.length >= 3) {
        catBonus += scoreKeywordInText(titleLower, descLower, titleTokens, descTokens, cw) * 0.4;
      }
    }

    for (const sub of cat.subs) {
      let score = catBonus;

      // Match words from the subcategory label itself
      for (const sw of tokenizeWords(sub)) {
        if (sw.length >= 3) {
          score += scoreKeywordInText(titleLower, descLower, titleTokens, descTokens, sw) * 0.7;
        }
      }

      // Match curated campus keywords for this subcategory
      const subKeywords = SUBCATEGORY_KEYWORDS[sub] || [];
      for (const kw of subKeywords) {
        score += scoreKeywordInText(titleLower, descLower, titleTokens, descTokens, kw);
      }

      if (score > bestScore) {
        bestScore = score;
        bestSuggestion = {
          categoryId: cat.id,
          subcategory: sub,
        };
      }
    }
  }

  if (bestSuggestion && bestScore >= 2.5) {
    return {
      suggestion: bestSuggestion,
      isFallback: false,
    };
  }

  return {
    suggestion: fallbackSuggestion,
    isFallback: true,
  };
}

export async function suggestCategory(
  title: string,
  description: string,
  adType: AdType = 'item'
): Promise<CategorySuggestionResult> {
  const trimmedTitle = title.trim();
  const trimmedDesc = description.trim();

  if (!trimmedTitle && !trimmedDesc) {
    return { suggestion: null };
  }

  const targetCategories = getCategoriesForAdType(adType);

  const cachedSuggestion = readCachedCategorySuggestion(
    trimmedTitle,
    trimmedDesc,
    targetCategories
  );
  if (cachedSuggestion) {
    return {
      suggestion: cachedSuggestion,
      isFallback: false,
    };
  }

  const classified = classifyCategoryLocally(trimmedTitle, trimmedDesc, adType);
  if (classified.suggestion && !classified.isFallback) {
    writeCachedCategorySuggestion(trimmedTitle, trimmedDesc, classified.suggestion);
  }

  return classified;
}
