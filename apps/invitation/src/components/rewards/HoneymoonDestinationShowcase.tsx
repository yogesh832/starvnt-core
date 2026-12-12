import { useState } from 'react';
import { Compass, MapPin, Mountain, Sparkles, Waves } from 'lucide-react';
import dighaCoastImg from '../../assets/images/digha_coast_sunset_1796733765611.jpg';
import puriBeachImg from '../../assets/images/puri_beach_resort_1796733766097.jpg';
import darjeelingHillsImg from '../../assets/images/darjeeling_tea_hills_1796733765251.jpg';

export interface HoneymoonDestinationItem {
  id: 'digha' | 'puri' | 'darjeeling';
  name: string;
  region: string;
  vibe: string;
  imageSrc: string;
  imageAlt: string;
  highlights: string[];
  idealFor: string;
}

export const HONEYMOON_DESTINATIONS: HoneymoonDestinationItem[] = [
  {
    id: 'digha',
    name: 'Digha',
    region: 'West Bengal Coast · Bay of Bengal',
    vibe: 'Golden Casuarina Shoreline & Serene Coastal Sunsets',
    imageSrc: dighaCoastImg,
    imageAlt: 'Golden sunset shoreline at Digha beach in West Bengal lined with casuarina trees',
    highlights: [
      'Easy weekend-friendly drive or rail journey from Kolkata',
      'Peaceful golden-hour beach walks along New Digha & Shankarpur coast',
      'Relaxed coastal hospitality ideal right after wedding festivities',
    ],
    idealFor: 'Couples wanting an unhurried, breezy seaside retreat close to Kolkata',
  },
  {
    id: 'puri',
    name: 'Puri',
    region: 'Odisha Coast · Golden Beach',
    vibe: 'Lantern-Lit Beachfront Evenings & Sacred Coastal Heritage',
    imageSrc: puriBeachImg,
    imageAlt: 'Twilight beachfront terrace overlooking the Bay of Bengal in Puri, Odisha',
    highlights: [
      'Iconic Bay of Bengal ocean views paired with heritage temple charm',
      'Warm twilight coastal dining and tranquil sea-breeze stays',
      'Convenient overnight rail or road access from Kolkata & Madhyamgram',
    ],
    idealFor: 'Couples blending beachfront romance with timeless cultural blessings',
  },
  {
    id: 'darjeeling',
    name: 'Darjeeling',
    region: 'Eastern Himalayas · West Bengal',
    vibe: 'Misty Tea Estate Mornings & Snow-Capped Kanchenjunga Horizons',
    imageSrc: darjeelingHillsImg,
    imageAlt: 'Misty sunrise over Darjeeling emerald tea gardens with glowing Kanchenjunga peaks',
    highlights: [
      'Panoramic Himalayan sunrise views from heritage hill verandas',
      'Lush emerald tea garden trails and crisp mountain air',
      'Classic romantic hill-station charm curated for newlyweds',
    ],
    idealFor: 'Couples dreaming of cool mountain mist, tea gardens, and scenic quietude',
  },
];

interface HoneymoonDestinationShowcaseProps {
  onSelectDestination: (destinationName: string) => void;
  onConsultDestination: (destinationName: string) => void;
}

/**
 * Screen 10 — Interactive Honeymoon Destination Explorer (Digha / Puri / Darjeeling)
 * Uses strictly destination-authentic Indian coastal & Himalayan imagery.
 * Never fabricates hotel brand names, flight prices, or guaranteed free stays.
 */
export function HoneymoonDestinationShowcase({
  onSelectDestination,
  onConsultDestination,
}: HoneymoonDestinationShowcaseProps) {
  const [activeId, setActiveId] = useState<HoneymoonDestinationItem['id']>('darjeeling');
  const active = HONEYMOON_DESTINATIONS.find((d) => d.id === activeId) || HONEYMOON_DESTINATIONS[0];

  return (
    <div className="rounded-2xl border border-[#C6A64F]/35 bg-gradient-to-br from-[#0F0E16] via-[#0A0910] to-[#140D11] overflow-hidden">
      <div className="grid lg:grid-cols-12 items-stretch">
        {/* Left: Destination-Authentic 16:9 Editorial Visual */}
        <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[340px] bg-[#12121A] overflow-hidden">
          <img
            src={active.imageSrc}
            alt={active.imageAlt}
            loading="lazy"
            className="h-full w-full object-cover transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0910] via-[#0A0910]/25 to-black/25" />

          <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#E7CA85]">
                {active.region}
              </p>
              <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE] mt-0.5">
                {active.name}
              </h3>
            </div>
            <span className="text-xs font-medium text-[#E5DEC9] bg-black/55 px-3 py-1.5 rounded-lg border border-white/15">
              Lucky Coupon Honeymoon Choice
            </span>
          </div>
        </div>

        {/* Right: Interactive Destination Selector & Truthful Details */}
        <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#E7CA85]">
                SPECIAL COUPLE HONEYMOON PACKAGE
              </p>
              <h4 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                Because Every Love Story Deserves a Beautiful Getaway
              </h4>
            </div>

            {/* Destination Tabs */}
            <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Honeymoon destinations">
              {HONEYMOON_DESTINATIONS.map((dest) => {
                const isSelected = dest.id === active.id;
                const Icon = dest.id === 'darjeeling' ? Mountain : dest.id === 'puri' ? Compass : Waves;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActiveId(dest.id);
                      onSelectDestination(dest.name);
                    }}
                    className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'border-[#E7CA85] bg-[#C6A64F] text-[#050507]'
                        : 'border-white/15 bg-[#12121B] text-[#CFC7B9] hover:border-[#C6A64F]/50 hover:text-[#FAF6EE]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{dest.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 pt-1">
              <p className="text-sm font-medium text-[#E7CA85]">{active.vibe}</p>
              <ul className="space-y-1.5 text-xs text-[#CFC7B9]">
                {active.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[#C6A64F] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-[#A9A296] flex items-start gap-1.5 pt-1">
                <MapPin className="h-3.5 w-3.5 text-[#E7CA85] shrink-0 mt-0.5" />
                <span>{active.idealFor}</span>
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => onConsultDestination(active.name)}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#050507] hover:brightness-110 transition cursor-pointer"
            >
              Explore {active.name} Honeymoon Offer
            </button>
            <p className="text-[11px] text-[#9A9286] leading-relaxed">
              Exact itinerary, stay category, travel dates, and qualifying booking requirements are confirmed during your Madhyamgram office consultation. Terms &amp; Conditions apply.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
