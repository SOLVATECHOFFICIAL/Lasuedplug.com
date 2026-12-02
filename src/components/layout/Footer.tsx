import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { SITE_NAME, SUPPORT_LINK } from '../../lib/constants';

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 pb-20 md:pb-4 text-xs text-slate-500 dark:text-slate-400 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-1.5 text-center">
        <span>
          {SITE_NAME} · © {currentYear}
        </span>

        <div className="flex items-center gap-3">
          <Link
            to="/delivery"
            className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-blue dark:hover:text-blue-400 transition-colors"
          >
            Delivery
          </Link>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <Link
            to="/about"
            className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-blue dark:hover:text-blue-400 transition-colors"
          >
            About
          </Link>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <a
            href={SUPPORT_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Contact Support</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
