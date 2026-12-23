import React, { useState } from 'react';
import { CheckCircle2, FileText, ShieldCheck, X } from 'lucide-react';
import {
  isPolicyAcceptanceCurrent,
  type LegalPolicyDoc,
  type LegalPolicySlug,
  type PolicyAcceptanceRecord,
} from '../game/legal';

interface LegalPolicyModalProps {
  open: boolean;
  isSignedIn: boolean;
  policies: LegalPolicyDoc[];
  latestAcceptance: PolicyAcceptanceRecord | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onAcceptAll: (version: string) => void;
}

const TAB_LABEL: Record<LegalPolicySlug, string> = {
  terms: 'Terms of Service',
  privacy: 'Privacy Policy',
  responsible_play: 'Responsible Play',
};

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  open,
  isSignedIn,
  policies,
  latestAcceptance,
  saving,
  error,
  onClose,
  onAcceptAll,
}) => {
  const [activeSlug, setActiveSlug] = useState<LegalPolicySlug>('terms');
  const [checkTerms, setCheckTerms] = useState(false);
  const [checkPrivacy, setCheckPrivacy] = useState(false);
  const [checkVirtual, setCheckVirtual] = useState(false);

  if (!open) return null;

  const activeDoc = policies.find((p) => p.slug === activeSlug) || policies[0];
  const currentVersion = activeDoc?.version || '1.0.0';
  const alreadyAccepted = isPolicyAcceptanceCurrent(latestAcceptance, currentVersion);
  const allChecked = checkTerms && checkPrivacy && checkVirtual;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Legal Policy and Member Agreement"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-700 dark:text-amber-300 truncate">
                Legal Policy
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Version {currentVersion} · Effective {activeDoc?.effectiveDate || '2026-12-23'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Legal Policy"
            className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Policy Tabs */}
        <div className="px-5 pt-3 flex items-center gap-1 overflow-x-auto shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-black/40">
            {policies.map((docItem) => (
              <button
                key={docItem.slug}
                type="button"
                onClick={() => setActiveSlug(docItem.slug)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeDoc?.slug === docItem.slug
                    ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {TAB_LABEL[docItem.slug]}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Legal Text */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {activeDoc && (
            <>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-500/30">
                <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-amber-200">
                    {activeDoc.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                    {activeDoc.summary}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {activeDoc.sections.map((section, idx) => (
                  <div key={idx} className="space-y-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-amber-300/90">
                      {section.heading}
                    </h4>
                    <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {section.body}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Acceptance Footer */}
        <div className="p-5 border-t border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0d1016] shrink-0 space-y-3">
          {alreadyAccepted && latestAcceptance ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Accepted v{latestAcceptance.policyVersion}
                  {isSignedIn ? ' · Saved to your member record' : ' · Saved on this device'}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-zinc-200 dark:bg-white/10 hover:bg-zinc-300 dark:hover:bg-white/20 transition-colors whitespace-nowrap"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkTerms}
                    onChange={(e) => setCheckTerms(e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                  />
                  I accept the Terms of Service.
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkPrivacy}
                    onChange={(e) => setCheckPrivacy(e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                  />
                  I accept the Privacy Policy.
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkVirtual}
                    onChange={(e) => setCheckVirtual(e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                  />
                  I understand Virtual Cash &amp; Fictive Coins have no real-world monetary value.
                </label>
              </div>

              {error && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {isSignedIn
                    ? 'Acceptance is recorded with a timestamp in your member profile.'
                    : 'Guest acknowledgment saves locally. Sign in to record it in your member profile.'}
                </p>
                <button
                  type="button"
                  disabled={!allChecked || saving}
                  onClick={() => onAcceptAll(currentVersion)}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-zinc-950 transition-colors whitespace-nowrap shrink-0"
                >
                  {saving ? 'Saving...' : 'Accept & Save'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
