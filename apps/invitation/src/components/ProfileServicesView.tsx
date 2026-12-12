import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Compass,
  Crown,
  Gift,
  HeartHandshake,
  Images,
  LogIn,
  LogOut,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  User,
  Wallet,
} from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { openConsentPreferencesModal } from '../analytics/consent';
import { OFFICIAL_STARVNT_OFFICE } from '../data/welcomeRewardsData';

interface ProfileServicesViewProps {
  user: AuthUser | null;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
}

export const ProfileServicesView: React.FC<ProfileServicesViewProps> = ({
  user,
  onNavigate,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#181512]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Account Card */}
        <section className="rounded-2xl bg-white border border-[#E6DCCB] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0A0A0F] text-[#C6A64F] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                {user ? `STARVNT ${user.role.replace('_', ' ')}` : 'Guest Mode'}
              </div>
              <h1 className="font-display text-3xl font-semibold text-[#181512]">
                {user ? user.name : 'Your STARVNT Profile'}
              </h1>
              <p className="text-sm text-[#61594F]">
                {user ? user.email : 'Create your free account or sign in to create invitations, use Aura+ AI, and manage guest RSVPs.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#DED3BF] text-sm font-semibold text-[#181512] hover:border-[#8E6F2B] inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-[#C6A64F]" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C6A64F] text-[#0A0A0F] text-sm font-semibold cursor-pointer"
                >
                  Create Free Account
                </button>
              </>
            )}
          </div>
        </section>

        {/* STARVNT Welcome Rewards & Physical Office Lucky Coupon Wallet */}
        <section className="rounded-2xl bg-[#0A0A0F] text-[#FAF6EE] border border-[#C6A64F]/45 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#E7CA85]">
              <Gift className="w-4 h-4" />
              <span>STARVNT Welcome Rewards · Office Lucky Coupon</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
              My Rewards &amp; Madhyamgram Office Pass
            </h2>
            <p className="text-xs sm:text-sm text-[#CFC6B8] max-w-xl leading-relaxed">
              Access your claimed Lucky Coupon pass, QR verification code, scheduled office visit, and exclusive offers up to 100% OFF on selected event services.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[#E7CA85]/90 pt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>
                {OFFICIAL_STARVNT_OFFICE.address} ({OFFICIAL_STARVNT_OFFICE.landmark}) · Call Only: {OFFICIAL_STARVNT_OFFICE.phoneDisplay}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/rewards/apply-coupon')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#C6A64F] text-[#050507] text-xs sm:text-sm font-semibold hover:bg-[#E7CA85] transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              <span>Apply Coupon</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/rewards/my-coupons')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#C6A64F]/60 text-[#E7CA85] text-xs sm:text-sm font-semibold hover:bg-[#19140B] transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>My Coupon Wallet</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/welcome-rewards')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-white/20 text-[#FAF6EE] text-xs sm:text-sm font-semibold hover:border-[#E7CA85] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Explore Offers</span>
              <ArrowRight className="w-4 h-4 text-[#E7CA85]" />
            </button>
          </div>
        </section>

        {/* Optional Professional Workspaces — Advanced Studio & More Services */}
        <section className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6F2B]">
              Advanced Studio & More Services
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#181512] mt-1">
              Explore the Full STARVNT EventVerse AI Ecosystem
            </h2>
            <p className="text-sm text-[#61594F] mt-1">
              All your STARVNT INVITE drafts automatically share the exact same database with EventVerse AI Advanced Studio — upgrade your workflow anytime without re-entering data.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/studio')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <SlidersHorizontal className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">EventVerse AI Advanced Studio</h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Full professional event OS with ticketing tiers, custom glossaries, revision rollbacks, budgets, tasks, check-in passes, and vendor booking workspaces.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                Open Advanced Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/studio/wedding')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <HeartHandshake className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">Bengali Wedding Storybook Studio</h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Dedicated heritage Bengali & bilingual wedding invitation studio with Shuvo Bibaho ceremonies, lagna timings, blessings wall, and shared photo albums.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                Open Wedding Studio <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/discover')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <Compass className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">Discover Public Events</h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Browse public concerts, summits, workshops, and cultural gatherings published by hosts across Kolkata and India.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                Browse Events <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/vendors')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <Store className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">Verified Event Vendors</h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Explore KYC-verified venues, photographers, decorators, caterers, and planners — or register your own event business.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                Explore Vendors <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/guides')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <BookOpen className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">Event Planning Guides</h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Practical checklists for wedding budgets, vendor quotation comparisons, and corporate MICE planning.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                Read Guides <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate(user?.role === 'VENDOR' ? '/vendor' : '/register-vendor')}
              className="text-left rounded-2xl bg-white border border-[#E6DCCB] p-5 hover:border-[#8E6F2B] transition flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1.5">
                <Briefcase className="w-5 h-5 text-[#8E6F2B]" />
                <h3 className="font-semibold text-base text-[#181512]">
                  {user?.role === 'VENDOR' ? 'Vendor Portal OS' : 'Join as a Verified Vendor'}
                </h3>
                <p className="text-xs text-[#61594F] leading-relaxed">
                  Receive verified enquiries, send structured quotations, and unlock confirmed event workspaces.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#8E6F2B] inline-flex items-center gap-1">
                {user?.role === 'VENDOR' ? 'Open Vendor Portal' : 'Register Vendor'} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/campaign')}
              className="sm:col-span-2 text-left rounded-2xl bg-[#0A0A0F] text-[#FAF6EE] border border-[#C6A64F]/40 p-5 hover:border-[#C6A64F] transition flex items-center justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#C6A64F] text-xs font-semibold tracking-wider">
                  <Images className="w-4 h-4" />
                  <span>100% FREE Launch Marketing Kit</span>
                </div>
                <h3 className="font-semibold text-base">10-Visual 4:5 Campaign Gallery & Trilingual Ad Copy</h3>
                <p className="text-xs text-[#BDB7AA]">
                  Download all 10 separate 1080 × 1350 px campaign visuals and copy ready-to-run English, Bengali, and Hinglish ads.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-[#C6A64F] shrink-0" />
            </button>

            {user?.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="sm:col-span-2 text-left rounded-2xl bg-[#0A0A0F] text-[#FAF6EE] border border-[#C6A64F]/40 p-5 hover:border-[#C6A64F] transition flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[#C6A64F] text-xs font-semibold uppercase tracking-wider">
                    <Crown className="w-4 h-4" />
                    <span>Platform Administration</span>
                  </div>
                  <h3 className="font-semibold text-base">Super Admin Console</h3>
                  <p className="text-xs text-[#BDB7AA]">
                    Manage vendor KYC verification, offline payment approvals, Search/GEO controls, and audit logs.
                  </p>
                </div>
                <ArrowRight className="w-5 h-5 text-[#C6A64F] shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* Privacy & Child Safety Notice */}
        <section className="rounded-2xl bg-[#F4EEE2] border border-[#E6DCCB] p-5 flex items-start gap-3 text-xs text-[#554D44]">
          <ShieldCheck className="w-5 h-5 text-[#8E6F2B] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-[#181512]">Privacy, Account Security & Data Control</div>
            <p className="leading-relaxed">
              Creating, editing, and publishing invitations or using Aura+ AI tools requires a registered free STARVNT account. Personal invitations default to Link Only (Unlisted) so search engines do not index private family or children&apos;s celebrations, while invited guests can view published links without creating an account. Temporary voice recordings are deleted immediately after transcription.
            </p>
            <div className="pt-1.5">
              <button
                type="button"
                onClick={() => openConsentPreferencesModal()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A64F]/60 bg-white px-3 py-1.5 text-xs font-semibold text-[#181512] hover:bg-[#FAF6EE] transition cursor-pointer"
              >
                Manage Privacy &amp; Cookie Preferences
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
