export const LOGO_URL = "/lasued.png?v=2";
export const OG_IMAGE_URL = "/og-image.png?v=1";
export const SITE_NAME = "Epe Market Plug";
export const SITE_ALT_NAME = "Epe Marketplace";

const rawSiteUrl =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_SITE_URL === 'string' &&
  import.meta.env.VITE_SITE_URL.trim()
    ? import.meta.env.VITE_SITE_URL.trim()
    : 'https://epemarketplug.vercel.app';

export const SITE_URL = (
  /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : `https://${rawSiteUrl}`
).replace(/\/+$/, '');
export const SITE_DOMAIN = SITE_URL.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
export const SITE_TAGLINE = "Epe Marketplace — products, services & housing across Epe";
export const SUPPORT_WHATSAPP = "2349049979183";
export const SUPPORT_LINK = "https://wa.me/2349049979183?text=Hello%20Epe%20Market%20Plug%20Support,%20I%20need%20help.";
export const UPDATES_WHATSAPP_GROUP_LINK = "https://chat.whatsapp.com/DdRUGL68WgE2kECup1OZ87?s=cl&p=a&iam=2";
