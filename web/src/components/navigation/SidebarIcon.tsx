import { LayoutDashboard, MessageSquare, Quote, CalendarCheck, Wallet, Images, BriefcaseBusiness, Clock3, Star, ChartNoAxesCombined, Search, Bell, UserRound, Settings2, FileText, Plus, Sparkles, CalendarDays, UsersRound, MapPin, Heart, FolderOpen } from 'lucide-react';
const icons = { dashboard: LayoutDashboard, message: MessageSquare, quotes: Quote, bookings: CalendarCheck, payments: Wallet, gallery: Images, services: BriefcaseBusiness, availability: Clock3, star: Star, reports: ChartNoAxesCombined, search: Search, bell: Bell, profile: UserRound, settings: Settings2, documents: FileText, plus: Plus, aura: Sparkles, events: CalendarDays, calendar: CalendarDays, vendors: UsersRound, nearby: MapPin, favorites: Heart, portfolio: FolderOpen };
export default function SidebarIcon({ name }: { name: string }) {
  const Glyph = icons[name as keyof typeof icons] || LayoutDashboard;
  return <Glyph size={19} strokeWidth={1.7} aria-hidden="true" />;
}
