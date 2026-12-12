import React, { useEffect, useState } from 'react';
import {
  Archive,
  CalendarHeart,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Mic,
  Plus,
  Share2,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedCsv,
  type AuthUser,
  type EventGuestRow,
  type EventRegistrationRow,
  type EventThemeDef,
} from '../lib/api';
import { InviteShareDialog } from './InviteShareDialog';

interface InvitationCardItem {
  id: string;
  slug: string;
  categoryKey: string;
  status: string;
  visibility: string;
  titleEn: string;
  subtitleEn: string;
  hostNameEn: string;
  startUtc: string | null;
  venueName: string;
  venueAddress: string;
  themeKey: string;
  defaultLocale: string;
  enabledLocales: string[];
  canonicalUrl: string;
  rsvpCount: number;
  attendingHeadcount: number;
  guestCount: number;
  readiness: { ready: boolean; percent: number };
  updatedAt: string;
}

interface MyInvitationsViewProps {
  user: AuthUser | null;
  token: string | null;
  onCreateNew: () => void;
  onCreateWithAi: () => void;
  onEditSimple: (eventId: string) => void;
  onOpenAdvancedStudio: (eventId: string) => void;
  onOpenGuestIntelligence?: (eventId: string) => void;
  onRequestSignIn: () => void;
  onRequestSignUp?: () => void;
}

export const MyInvitationsView: React.FC<MyInvitationsViewProps> = ({
  user,
  token,
  onCreateNew,
  onCreateWithAi,
  onEditSimple,
  onOpenAdvancedStudio,
  onOpenGuestIntelligence,
  onRequestSignIn,
  onRequestSignUp,
}) => {
  const [items, setItems] = useState<InvitationCardItem[]>([]);
  const [themes, setThemes] = useState<EventThemeDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareItem, setShareItem] = useState<InvitationCardItem | null>(null);

  // Guest & RSVP Drawer
  const [rsvpModalItem, setRsvpModalItem] = useState<InvitationCardItem | null>(null);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [registrations, setRegistrations] = useState<EventRegistrationRow[]>([]);
  const [guests, setGuests] = useState<EventGuestRow[]>([]);
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestPhone, setNewGuestPhone] = useState('');
  const [addingGuest, setAddingGuest] = useState(false);
  const [copiedGuestId, setCopiedGuestId] = useState<string | null>(null);

  const loadList = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [invRes, tplRes] = await Promise.all([
      apiRequest<{ invitations: InvitationCardItem[] }>('/api/v1/invitations', { token }),
      apiRequest<{ themes: EventThemeDef[] }>('/api/v1/templates'),
    ]);
    if (invRes.ok && invRes.data?.invitations) {
      setItems(invRes.data.invitations);
    } else {
      setError(invRes.error?.message || 'Unable to load your invitations.');
    }
    if (tplRes.ok && tplRes.data?.themes) {
      setThemes(tplRes.data.themes);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadList();
  }, [user, token]);

  const handleDuplicate = async (id: string) => {
    const res = await apiRequest(`/api/v1/invitations/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      token,
    });
    if (res.ok) await loadList();
  };

  const handleArchive = async (id: string) => {
    const res = await apiRequest(`/api/v1/invitations/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      token,
    });
    if (res.ok) await loadList();
  };

  const handleOpenRsvps = async (item: InvitationCardItem) => {
    setRsvpModalItem(item);
    setRsvpLoading(true);
    const res = await apiRequest<{
      event: { registrations: EventRegistrationRow[]; guests: EventGuestRow[] };
    }>(`/api/v1/invitations/${encodeURIComponent(item.id)}`, { token });
    if (res.ok && res.data?.event) {
      setRegistrations(res.data.event.registrations || []);
      setGuests(res.data.event.guests || []);
    }
    setRsvpLoading(false);
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rsvpModalItem || !newGuestName.trim()) return;
    setAddingGuest(true);
    const res = await apiRequest<{ guest: EventGuestRow }>(
      `/api/v1/events/${encodeURIComponent(rsvpModalItem.id)}/guests`,
      {
        method: 'POST',
        token,
        body: {
          fullName: newGuestName.trim(),
          phoneE164: newGuestPhone.trim() || undefined,
          guestGroup: 'General',
          preferredLocale: rsvpModalItem.defaultLocale || 'en',
          maxPartySize: 4,
        },
      }
    );
    if (res.ok && res.data?.guest) {
      setGuests((prev) => [res.data!.guest, ...prev]);
      setNewGuestName('');
      setNewGuestPhone('');
    }
    setAddingGuest(false);
  };

  const copyPersonalLink = async (guest: EventGuestRow, canonicalUrl: string) => {
    const link = `${canonicalUrl}?invite=${encodeURIComponent(guest.inviteToken)}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // ignore
    }
    setCopiedGuestId(guest.id);
    setTimeout(() => setCopiedGuestId(null), 2000);
  };

  if (!user) {
    return (
      <div className="min-h-[75vh] bg-[#FAF6EE] text-[#181512] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#E6DCCB] p-8 text-center space-y-4">
          <CalendarHeart className="w-10 h-10 text-[#8E6F2B] mx-auto" />
          <h1 className="font-display text-3xl font-semibold">My Invitations</h1>
          <p className="text-sm text-[#61594F]">
            Create your free STARVNT account or log in to design 100% FREE digital invitations, track guest RSVPs, and share live links anytime.
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={onRequestSignUp || onCreateNew}
              className="w-full min-h-[46px] rounded-xl bg-[#C6A64F] text-[#0A0A0F] font-bold text-sm hover:bg-[#B8963E] transition cursor-pointer"
            >
              Create Your Free Account
            </button>
            <button
              type="button"
              onClick={onRequestSignIn}
              className="w-full min-h-[46px] rounded-xl bg-[#0A0A0F] text-[#FAF6EE] font-semibold text-sm hover:bg-[#1E1D28] transition cursor-pointer"
            >
              Login & Create Your Invitation
            </button>
          </div>
          <p className="text-xs text-[#7A7064]">Free account required to create and manage invitations.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#181512]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6DCCB]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6F2B]">
              Your Celebrations
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#181512] mt-1">
              My Invitations
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C6A64F]" />
              <span>Create Invitation</span>
            </button>
            <button
              type="button"
              onClick={onCreateWithAi}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C6A64F] text-[#0A0A0F] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Create with Aura+ AI</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-[#F2B8B5] bg-[#FDF2F2] p-4 text-sm text-[#8C1D18]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2].map((i) => (
              <div key={i} className="h-56 rounded-2xl bg-[#EFE8DA] animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-10 rounded-2xl bg-white border border-[#E6DCCB] p-10 text-center space-y-4">
            <h2 className="font-display text-3xl font-semibold text-[#181512]">
              No invitations yet
            </h2>
            <p className="text-sm text-[#61594F] max-w-md mx-auto">
              Create your first beautiful invitation in minutes — enter your real details step-by-step or speak naturally with Aura+ AI.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onCreateNew}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] font-semibold text-sm cursor-pointer"
              >
                Create Invitation
              </button>
              <button
                type="button"
                onClick={onCreateWithAi}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#C6A64F] text-[#0A0A0F] font-semibold text-sm cursor-pointer"
              >
                Create with Aura+ AI
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            {items.map((item) => {
              const isPublished = item.status === 'PUBLISHED';
              const theme = themes.find((t) => t.key === item.themeKey);
              return (
                <article
                  key={item.id}
                  className="rounded-2xl bg-white border border-[#E6DCCB] overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="h-2.5 w-full"
                      style={{ backgroundColor: theme?.tokens.primary || '#0A0A0F' }}
                    />
                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                            {item.status} · {item.visibility.replace('_', ' ')}
                          </div>
                          <h2 className="font-display text-2xl font-semibold text-[#181512] truncate mt-0.5">
                            {item.titleEn || 'Untitled Invitation'}
                          </h2>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#6B6258] shrink-0">
                          {item.readiness.percent}%
                        </span>
                      </div>

                      <div className="text-xs text-[#61594F] space-y-1">
                        {item.startUtc && (
                          <div>
                            {new Intl.DateTimeFormat('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            }).format(new Date(item.startUtc))}
                          </div>
                        )}
                        {item.venueName && <div>{item.venueName}</div>}
                        <div className="font-mono text-[11px] text-[#7A6F62] truncate">
                          /i/{item.slug}
                        </div>
                      </div>

                      {/* Real RSVP & Guest Stats */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0E8D9] text-center">
                        <div className="rounded-lg bg-[#FAF6EE] py-2">
                          <div className="font-mono text-base font-bold text-[#181512]">{item.rsvpCount}</div>
                          <div className="text-[11px] text-[#6B6258]">RSVPs</div>
                        </div>
                        <div className="rounded-lg bg-[#FAF6EE] py-2">
                          <div className="font-mono text-base font-bold text-[#166534]">{item.attendingHeadcount}</div>
                          <div className="text-[11px] text-[#6B6258]">Attending</div>
                        </div>
                        <div className="rounded-lg bg-[#FAF6EE] py-2">
                          <div className="font-mono text-base font-bold text-[#181512]">{item.enabledLocales.length}</div>
                          <div className="text-[11px] text-[#6B6258]">Languages</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clean Action Row */}
                  <div className="px-5 py-3.5 bg-[#FCF9F3] border-t border-[#EFE7D8] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditSimple(item.id)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#C6A64F]" />
                      <span>Edit</span>
                    </button>

                    {isPublished && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShareItem(item)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#C6A64F] text-[#0A0A0F] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share</span>
                        </button>
                        <a
                          href={item.canonicalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DED3BF] bg-white text-xs font-semibold text-[#181512] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </a>
                      </>
                    )}

                    {onOpenGuestIntelligence && (
                      <button
                        type="button"
                        onClick={() => onOpenGuestIntelligence(item.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#7251B5]/40 bg-[#7251B5]/10 text-xs font-semibold text-[#4B2F8A] hover:bg-[#7251B5]/18 inline-flex items-center gap-1.5 cursor-pointer"
                        title="Open STARVNT Guest Intelligence 2.0 Command Center"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#7251B5]" />
                        <span>Guest Intelligence</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenRsvps(item)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DED3BF] bg-white text-xs font-semibold text-[#181512] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Quick RSVPs</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicate(item.id)}
                      title="Duplicate invitation"
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DED3BF] bg-white text-xs text-[#4E463E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Copy</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenAdvancedStudio(item.id)}
                      title="Open in EventVerse Advanced Studio"
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DED3BF] bg-white text-xs text-[#4E463E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Advanced</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleArchive(item.id)}
                      title="Archive invitation"
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#E6DCCB] text-xs text-[#8C1D18] hover:bg-[#FDF2F2] ml-auto cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Share Dialog */}
      {shareItem && (
        <InviteShareDialog
          open={Boolean(shareItem)}
          eventId={shareItem.id}
          slug={shareItem.slug}
          title={shareItem.titleEn || 'Your Invitation'}
          subtitle={shareItem.subtitleEn}
          startUtc={shareItem.startUtc}
          venueName={shareItem.venueName}
          venueAddress={shareItem.venueAddress}
          canonicalUrl={shareItem.canonicalUrl}
          enabledLocales={shareItem.enabledLocales}
          theme={themes.find((t) => t.key === shareItem.themeKey)}
          token={token}
          onClose={() => setShareItem(null)}
          onManageGuests={() => {
            const target = shareItem;
            setShareItem(null);
            handleOpenRsvps(target);
          }}
        />
      )}

      {/* Guests & RSVPs Modal */}
      {rsvpModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#FAF6EE] border border-[#DFD2BC] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-5 bg-white border-b border-[#E6DCCB] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                  Guests & RSVPs
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#181512]">
                  {rsvpModalItem.titleEn || 'Invitation'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedCsv(
                      `/api/v1/events/${encodeURIComponent(rsvpModalItem.id)}/registrations/export.csv`,
                      `${rsvpModalItem.slug}-rsvps.csv`,
                      token
                    )
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DED3BF] text-xs font-semibold cursor-pointer"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setRsvpModalItem(null)}
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-[#E6DCCB] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-6">
              {/* Quick Add Personalized Guest Link */}
              <form onSubmit={handleAddGuest} className="rounded-xl bg-white border border-[#E6DCCB] p-4 space-y-3">
                <div className="text-sm font-semibold text-[#181512] flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#8E6F2B]" />
                  <span>Add Guest for Personalized Invite Link</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newGuestName}
                    onChange={(e) => setNewGuestName(e.target.value)}
                    placeholder="Guest full name"
                    className="min-h-[42px] px-3 rounded-lg border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                  />
                  <input
                    type="tel"
                    value={newGuestPhone}
                    onChange={(e) => setNewGuestPhone(e.target.value)}
                    placeholder="Phone (optional, +91...)"
                    className="min-h-[42px] px-3 rounded-lg border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={addingGuest}
                    className="min-h-[42px] px-4 rounded-lg bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold cursor-pointer"
                  >
                    {addingGuest ? 'Adding...' : 'Add & Create Link'}
                  </button>
                </div>
              </form>

              {rsvpLoading ? (
                <div className="text-sm text-[#6B6258]">Loading RSVPs and guest list...</div>
              ) : (
                <>
                  {/* RSVP Responses */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#181512]">
                      RSVP Responses ({registrations.length})
                    </h3>
                    {registrations.length === 0 ? (
                      <p className="text-xs text-[#6B6258] bg-white border border-[#E6DCCB] rounded-xl p-4">
                        No RSVP responses yet. Share your invitation link on WhatsApp to start collecting replies.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {registrations.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl bg-white border border-[#E6DCCB] p-3.5 flex items-center justify-between gap-3 text-sm"
                          >
                            <div>
                              <div className="font-semibold text-[#181512]">{r.guestName}</div>
                              <div className="text-xs text-[#6B6258]">
                                {r.attendanceStatus} · {r.attendeeCount} guest(s)
                                {r.dietaryPreferences ? ` · ${r.dietaryPreferences}` : ''}
                              </div>
                              {r.personalMessage && (
                                <div className="text-xs text-[#4E463E] mt-1">&ldquo;{r.personalMessage}&rdquo;</div>
                              )}
                            </div>
                            <span className="font-mono text-xs text-[#8E6F2B]">{r.submittedLocale.toUpperCase()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Personalized Guest Links */}
                  {guests.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-sm font-semibold text-[#181512]">
                        Personalized Guest Links ({guests.length})
                      </h3>
                      <div className="space-y-2">
                        {guests.map((g) => (
                          <div
                            key={g.id}
                            className="rounded-xl bg-white border border-[#E6DCCB] p-3 flex items-center justify-between gap-2 text-sm"
                          >
                            <div>
                              <div className="font-semibold text-[#181512]">{g.fullName}</div>
                              <div className="text-xs text-[#6B6258]">
                                Max party: {g.maxPartySize}
                                {g.phoneE164 ? ` · ${g.phoneE164}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => copyPersonalLink(g, rsvpModalItem.canonicalUrl)}
                                className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DED3BF] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedGuestId === g.id ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedGuestId === g.id ? 'Copied' : 'Copy Link'}</span>
                              </button>
                              <a
                                href={`${rsvpModalItem.canonicalUrl}?invite=${encodeURIComponent(g.inviteToken)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#DED3BF] text-xs inline-flex items-center"
                                aria-label="Open personalized link"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
