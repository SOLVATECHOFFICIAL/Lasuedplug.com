import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Building2, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { BackButton } from '../../components/ui/BackButton';
import { SeoHead } from '../../components/seo/SeoHead';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <SeoHead
        title="About Epe Market Plug"
        description="Epe Marketplace — built for students, vocational trainees, local businesses, and residents across Epe to discover products, services, housing, and roommates."
      />
      <header className="space-y-3">
        <div>
          <BackButton fallbackPath="/" fallbackLabel="Back to Home" />
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-primary-400">
          <Users className="w-4 h-4" />
          About Epe Market Plug
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Built for Everyone in Epe Marketplace
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Epe Market Plug (Epe Marketplace) is a community discovery platform connecting
          students, trainees, artisans, local businesses, and residents across Epe —
          including LASUED, LASU, YABATECH Epe Campus, Augustine University, Government
          Technical College Odomola, Lagos State Agricultural Training Institute Araga,
          and vocational centres — to discover products, trusted services, accommodation,
          and roommates in one place.
        </p>
      </header>

      <div
        role="note"
        className="rounded-2xl border-2 border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-6 flex items-start gap-4"
      >
        <AlertTriangle className="w-6 h-6 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1.5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">
            Independence Disclaimer
          </h2>
          <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-amber-100 leading-relaxed">
            Epe Market Plug (Epe Marketplace) is an independent community platform. It is NOT
            affiliated with, endorsed by, or operated by LASUED, LASU, YABATECH, Augustine
            University, or any government or private school in Epe.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card hoverable={false} className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 flex items-center justify-center">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Discovery Only</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            We help Epe buyers and sellers find each other quickly. Listings are moderated
            before publishing, while all negotiations and handoffs happen directly between peers.
          </p>
        </Card>

        <Card hoverable={false} className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Account Verification</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Sellers, businesses, and hosts can submit school or government ID for manual admin
            review so community members can recognize verified Epe Market Plug accounts.
          </p>
        </Card>

        <Card hoverable={false} className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Epe-Wide Ecosystem</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Signed-in users can sort listings by their own school at any time, while still
            exploring housing, trades, services, and businesses across all of Epe.
          </p>
        </Card>
      </div>

      <Card hoverable={false} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 dark:bg-slate-800/90 text-white border-slate-800 dark:border-slate-700">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white">Explore safely on Epe Market Plug</h2>
          <p className="text-sm text-slate-300">
            Read our community safety guidelines and legal terms before trading.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/suggestions">
            <Button variant="outline" size="md" className="border-slate-600 bg-slate-800 text-white hover:bg-slate-700">
              Suggest Features
            </Button>
          </Link>
          <Link to="/safety">
            <Button variant="outline" size="md" className="border-slate-600 bg-slate-800 text-white hover:bg-slate-700">
              Safety Rules
            </Button>
          </Link>
          <Link to="/marketplace">
            <Button variant="primary" size="md">
              <span>Browse Marketplace</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
