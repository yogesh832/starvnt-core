import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  MessageCircle,
  QrCode,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, type EventThemeDef } from '../lib/api';
import { trackShare, trackWhatsAppClick } from '../analytics/analytics';

interface InviteShareDialogProps {
  open: boolean;
  eventId: string;
  slug: string;
  title: string;
  subtitle?: string;
  startUtc?: string | null;
  venueName?: string;
  venueAddress?: string;
  canonicalUrl: string;
  enabledLocales: string[];
  theme?: EventThemeDef;
  coverUrl?: string | null;
  token: string | null;
  onClose: () => void;
  onManageGuests?: () => void;
}

export const InviteShareDialog: React.FC<InviteShareDialogProps> = ({
  open,
  eventId,
  slug,
  title,
  subtitle,
  startUtc,
  venueName,
  venueAddress,
  canonicalUrl,
  enabledLocales,
  theme,
  coverUrl,
  token,
  onClose,
  onManageGuests,
}) => {
  const [selectedLocale, setSelectedLocale] = useState(enabledLocales[0] || 'en');
  const [copied, setCopied] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);

  const shareUrl =
    selectedLocale && selectedLocale !== 'en'
      ? `${canonicalUrl.replace(/\/+$/, '')}/${encodeURIComponent(selectedLocale)}`
      : canonicalUrl;

  const formattedDate = startUtc
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short' }).format(new Date(startUtc))
    : '';

  useEffect(() => {
    if (!open || !eventId || !token) return;
    let active = true;
    setQrLoading(true);
    apiRequest<{ svg: string }>(`/api/v1/events/${encodeURIComponent(eventId)}/qr?locale=${encodeURIComponent(selectedLocale)}`, {
      token,
    })
      .then((res) => {
        if (active && res.ok && res.data?.svg) {
          setQrSvg(res.data.svg);
        }
      })
      .finally(() => {
        if (active) setQrLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, eventId, selectedLocale, token]);

  if (!open) return null;

  const whatsappText = [
    `You're warmly invited to ${title}!`,
    formattedDate ? `Date & Time: ${formattedDate}` : '',
    venueName ? `Venue: ${venueName}${venueAddress ? `, ${venueAddress}` : ''}` : '',
    `View invitation & RSVP: ${shareUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      trackShare({ method: 'copy_link', locale: selectedLocale });
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback hidden textarea copy
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopied(true);
      trackShare({ method: 'copy_link', locale: selectedLocale });
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: whatsappText, url: shareUrl });
        trackShare({ method: 'native_share', locale: selectedLocale });
      } catch {
        // user cancelled
      }
    } else {
      handleCopy();
    }
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPngCard = async () => {
    setCardBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const bg = theme?.tokens.bg || '#FAF6EE';
      const surface = theme?.tokens.surface || '#FFFFFF';
      const primary = theme?.tokens.primary || '#7A1C2E';
      const accent = theme?.tokens.accent || '#C6A64F';
      const ink = theme?.tokens.ink || '#181512';
      const muted = theme?.tokens.muted || '#645A4F';

      // Background
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // Decorative double frame
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(48, 48, 984, 1254);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(64, 64, 952, 1222);

      // Inner card
      ctx.fillStyle = surface;
      ctx.fillRect(92, 92, 896, 1166);

      // Optional cover photo at top of card
      let cursorY = 175;
      if (coverUrl) {
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.crossOrigin = 'anonymous';
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = coverUrl;
          });
          const boxW = 820;
          const boxH = 380;
          const scale = Math.max(boxW / img.width, boxH / img.height);
          const sw = boxW / scale;
          const sh = boxH / scale;
          const sx = (img.width - sw) / 2;
          const sy = (img.height - sh) / 2;
          ctx.drawImage(img, sx, sy, sw, sh, 130, 126, boxW, boxH);
          cursorY = 565;
        } catch {
          cursorY = 230;
        }
      }

      // Eyebrow
      ctx.textAlign = 'center';
      ctx.fillStyle = accent;
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('YOU ARE CORDIALLY INVITED', 540, cursorY);

      // Title (word-wrapped cleanly)
      ctx.fillStyle = primary;
      ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
      const words = (title || 'Celebration').split(/\s+/);
      const lines: string[] = [];
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > 780 && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      cursorY += 74;
      for (const l of lines.slice(0, 3)) {
        ctx.fillText(l, 540, cursorY);
        cursorY += 68;
      }

      if (subtitle) {
        ctx.fillStyle = muted;
        ctx.font = '400 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(subtitle.slice(0, 68), 540, cursorY + 8);
        cursorY += 54;
      }

      // Divider
      ctx.fillStyle = accent;
      ctx.fillRect(460, cursorY + 12, 160, 2);
      cursorY += 68;

      if (formattedDate) {
        ctx.fillStyle = ink;
        ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(formattedDate, 540, cursorY);
        cursorY += 46;
      }

      if (venueName) {
        ctx.fillStyle = muted;
        ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(venueName.slice(0, 56), 540, cursorY);
        cursorY += 38;
      }
      if (venueAddress) {
        ctx.fillStyle = muted;
        ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(venueAddress.slice(0, 68), 540, cursorY);
        cursorY += 34;
      }

      // Embed real QR SVG at bottom
      if (qrSvg) {
        try {
          const svgBlob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
          const svgUrl = URL.createObjectURL(svgBlob);
          const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = svgUrl;
          });
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(450, 975, 180, 180);
          ctx.drawImage(qrImg, 460, 985, 160, 160);
          URL.revokeObjectURL(svgUrl);
        } catch {
          // skip QR image if SVG render fails
        }
      }

      ctx.fillStyle = muted;
      ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Scan or visit ${shareUrl.replace(/^https?:\/\//, '')}`, 540, 1192);
      ctx.fillStyle = accent;
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('STARVNT INVITE', 540, 1228);

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${slug}-invitation-card.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setCardBusy(false);
    }
  };

  const handlePrintPdf = () => {
    const bg = theme?.tokens.bg || '#FAF6EE';
    const primary = theme?.tokens.primary || '#7A1C2E';
    const accent = theme?.tokens.accent || '#C6A64F';
    const ink = theme?.tokens.ink || '#181512';
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const printHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>
        @page { size: A5 portrait; margin: 14mm; }
        body { margin: 0; font-family: Georgia, serif; background: ${bg}; color: ${ink}; display: grid; place-items: center; min-height: 100vh; }
        .sheet { border: 2px solid ${accent}; padding: 36px 28px; text-align: center; max-width: 480px; width: 100%; background: #fff; }
        h1 { color: ${primary}; font-size: 32px; margin: 12px 0 8px; }
        p { font-family: system-ui, sans-serif; font-size: 14px; line-height: 1.6; margin: 8px 0; }
        .qr { width: 120px; height: 120px; margin: 20px auto 8px; }
        .qr svg { width: 120px; height: 120px; }
      </style></head><body><div class="sheet">
        <p style="letter-spacing:0.2em;text-transform:uppercase;color:${accent};font-size:11px;font-weight:700;">Invitation</p>
        <h1>${esc(title)}</h1>
        ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        ${formattedDate ? `<p><strong>${esc(formattedDate)}</strong></p>` : ''}
        ${venueName ? `<p>${esc(venueName)}${venueAddress ? `<br/>${esc(venueAddress)}` : ''}</p>` : ''}
        ${qrSvg ? `<div class="qr">${qrSvg}</div>` : ''}
        <p style="font-size:12px;color:#666;">${esc(shareUrl)}</p>
      </div></body></html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printHtml);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1200);
      }, 250);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-dialog-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#FAF6EE] border border-[#DFD2BC] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-[#E6DCCB] bg-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6F2B]">
              Invitation Live & Ready
            </p>
            <h2 id="share-dialog-title" className="font-display text-2xl sm:text-3xl font-semibold text-[#181512] mt-0.5">
              Share Your Invitation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E6DCCB] flex items-center justify-center text-[#554D44] hover:bg-[#F5EFE3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Language link picker if multilingual */}
          {enabledLocales.length > 1 && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B6258] mb-2">
                Share link language
              </label>
              <div className="flex flex-wrap gap-2">
                {enabledLocales.map((lc) => (
                  <button
                    key={lc}
                    type="button"
                    onClick={() => setSelectedLocale(lc)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold uppercase cursor-pointer ${
                      selectedLocale === lc
                        ? 'bg-[#0A0A0F] text-[#FAF6EE]'
                        : 'bg-white border border-[#DED3BF] text-[#4E463E]'
                    }`}
                  >
                    {lc}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Share URL Copy Box */}
          <div className="rounded-xl bg-white border border-[#DED3BF] p-3 flex items-center justify-between gap-2">
            <span className="font-mono text-xs sm:text-sm text-[#181512] truncate">{shareUrl}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#C6A64F]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          {/* Primary WhatsApp & Native Share */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                trackWhatsAppClick({ context: 'invite_share_dialog', locale: selectedLocale });
                trackShare({ method: 'whatsapp', locale: selectedLocale });
              }}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-[#166534] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#14532D] transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Share on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleNativeShare}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-[#C6A64F] text-[#0A0A0F] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#B8963E] transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Share via Device</span>
            </button>
          </div>

          {/* Downloadable Card PNG, Printable PDF & Live Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={cardBusy}
              onClick={() => {
                trackShare({ method: 'download_card', locale: selectedLocale });
                void handleDownloadPngCard();
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white border border-[#DED3BF] text-xs font-semibold text-[#181512] hover:border-[#8E6F2B] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#8E6F2B]" />
              <span>{cardBusy ? 'Creating...' : 'Image Card (PNG)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                trackShare({ method: 'print_pdf', locale: selectedLocale });
                handlePrintPdf();
              }}
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white border border-[#DED3BF] text-xs font-semibold text-[#181512] hover:border-[#8E6F2B] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#8E6F2B]" />
              <span>Print / PDF</span>
            </button>

            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white border border-[#DED3BF] text-xs font-semibold text-[#181512] hover:border-[#8E6F2B] flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4 text-[#8E6F2B]" />
              <span>Open Live Link</span>
            </a>
          </div>

          {/* Real QR Code Box */}
          <div className="rounded-xl bg-white border border-[#E6DCCB] p-4 flex items-center gap-4">
            <div className="w-24 h-24 shrink-0 rounded-lg border border-[#EAE0CF] bg-white flex items-center justify-center overflow-hidden p-1">
              {qrLoading ? (
                <QrCode className="w-8 h-8 text-[#B5A996] animate-pulse" />
              ) : qrSvg ? (
                <div className="w-full h-full [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              ) : (
                <QrCode className="w-8 h-8 text-[#B5A996]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-[#181512]">Printable QR Code</div>
              <p className="text-xs text-[#61594F] mt-0.5">
                Print on physical cards or venue welcome boards so guests can scan for directions and RSVP.
              </p>
              {qrSvg && (
                <button
                  type="button"
                  onClick={handleDownloadQrSvg}
                  className="mt-2.5 text-xs font-semibold text-[#8E6F2B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR SVG</span>
                </button>
              )}
            </div>
          </div>

          {onManageGuests && (
            <button
              type="button"
              onClick={onManageGuests}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#0A0A0F] text-[#0A0A0F] font-semibold text-sm hover:bg-[#0A0A0F] hover:text-[#FAF6EE] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Manage Guests & View RSVPs</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
