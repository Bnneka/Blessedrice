import React, { useState } from 'react';
import { PackageCheck, ShieldCheck, UserCheck, ArrowRight } from 'lucide-react';
import { AccessRequest } from '../types/domain';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
  uninvitedUser: {
    uid: string;
    displayName: string;
    email: string;
  } | null;
  existingRequest: AccessRequest | null;
  onSubmitAccessRequest: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onSignIn,
  authError,
  uninvitedUser,
  existingRequest,
  onSubmitAccessRequest,
  onSignOut,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignInClick = async () => {
    setSubmitting(true);
    try {
      await onSignIn();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestClick = async () => {
    setSubmitting(true);
    try {
      await onSubmitAccessRequest();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            HarvestLedger
          </span>
          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#access-roles" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Access Roles
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
          </nav>
          <div className="shrink-0">
            {uninvitedUser ? (
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInClick}
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
            {uninvitedUser ? (
              <div>
                <p className="text-xs font-medium text-amber-700 mb-3">
                  Team Authorization Required
                </p>
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  Your account is not yet active on HarvestLedger
                </h1>
                <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-xl">
                  Signed in as <span className="font-medium text-slate-900">{uninvitedUser.email}</span>.
                  Ask your warehouse administrator to invite your Google email or approve your access request below.
                </p>

                {existingRequest ? (
                  <div className="mt-8 border border-slate-200 rounded-lg p-5 bg-slate-50">
                    <div className="text-xs font-medium text-slate-500">Request Status</div>
                    <div className="mt-1 text-base font-semibold text-slate-900 capitalize">
                      {existingRequest.status}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      {existingRequest.status === 'pending'
                        ? 'Your request has been sent to the administrator. Refresh once approved.'
                        : existingRequest.status === 'declined'
                        ? 'This request was declined by the administrator.'
                        : 'Your request was approved. Click below to reload your workspace.'}
                    </p>
                    {existingRequest.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="mt-4 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                      >
                        Enter Workspace
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleRequestClick}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      <span>{submitting ? 'Sending...' : 'Request Salesperson Access'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      Switch Account
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-3">
                  <span>Rice Distribution</span>
                  <span aria-hidden="true">·</span>
                  <span>Warehouse & Sales Control</span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
                  Simple rice inventory and daily sales tracking
                </h1>
                <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                  Keep exact counts of every 50 kg, 25 kg, and 10 kg rice variety in your warehouse while your sales team logs customer orders with automatic stock deduction.
                </p>

                {authError && (
                  <div className="mt-6 border border-red-200 bg-red-50 rounded-lg px-4 py-3 text-sm text-red-700">
                    {authError}
                  </div>
                )}

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={handleSignInClick}
                    disabled={submitting}
                    className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <span>{submitting ? 'Connecting...' : 'Sign in with Google'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div id="access-roles" className="mt-10 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Admin Access</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Add rice varieties, restock mill shipments, set bag prices, review full sales ledger, and manage team permissions.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Salesperson Access</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  Check live warehouse bag availability, record customer orders with instant stock deduction, and print sales receipts.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[320px]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/rice_warehouse_hero_1796045182596.jpg"
                alt="Stacked rice sacks on wooden pallets inside a bright distribution warehouse"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-slate-800 to-slate-900 text-slate-200">
                <PackageCheck className="w-12 h-12 text-emerald-400 mb-3" />
                <span className="font-display text-lg font-semibold">HarvestLedger Warehouse</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6 lg:p-8">
              <div className="text-white">
                <div className="text-xs text-emerald-200 font-medium">
                  Real-Time Stock Sync
                </div>
                <p className="mt-1 text-sm text-slate-100 max-w-md">
                  Every recorded sale deducts warehouse bag inventory atomically to prevent overselling across routes.
                </p>
              </div>
            </div>
          </div>
        </div>

        <section id="workflow" className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="font-mono text-xs text-slate-500">01</div>
            <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
              Stock by Rice Variety & Weight
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Track Jasmine, Basmati, Parboiled, and White Rice across 50 kg, 25 kg, and 10 kg bags with low-stock alerts.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="font-mono text-xs text-slate-500">02</div>
            <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
              Fast Salesperson Order Entry
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Salespeople select available varieties, enter customer name and bag quantity, and issue receipts in seconds.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="font-mono text-xs text-slate-500">03</div>
            <h2 className="mt-2 font-display text-base font-semibold text-slate-900">
              Clean Admin Audit Trail
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Admins monitor total revenue, restock shipments, void errors cleanly, and export daily sales to CSV.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
