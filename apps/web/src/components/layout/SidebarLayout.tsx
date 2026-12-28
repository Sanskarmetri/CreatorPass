import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarRange,
  Clock,
  Film,
  Lock,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { DemoBanner } from '@/components/ui/DemoBanner';
import { useDashboard } from '@/context/DashboardContext';

export interface NavItem {
  to: string;
  label: string;
  icon: typeof BarChart3;
  group: 'analytics' | 'control';
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: BarChart3, group: 'analytics' },
  { to: '/history', label: 'Viewing History', icon: Clock, group: 'analytics' },
  { to: '/channels', label: 'Channels', icon: Users, group: 'analytics' },
  { to: '/videos', label: 'Videos', icon: Film, group: 'analytics' },
  { to: '/reports', label: 'Monthly Reports', icon: CalendarRange, group: 'analytics' },
  { to: '/privacy', label: 'Privacy & Permissions', icon: ShieldCheck, group: 'control' },
  { to: '/creator', label: 'Creator Portal', icon: Award, group: 'control' },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'control' },
];

export function SidebarLayout({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { settings, isDemoMode } = useDashboard();

  const analyticsItems = NAV_ITEMS.filter((item) => item.group === 'analytics');
  const controlItems = NAV_ITEMS.filter((item) => item.group === 'control');

  const renderLinks = (items: NavItem[]) =>
    items.map((item) => {
      const Icon = item.icon;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400',
              isActive
                ? 'bg-white/[0.11] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14)] backdrop-blur-md'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100',
            )
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{item.label}</span>
        </NavLink>
      );
    });

  const navContent = (
    <div className="flex h-full flex-col justify-between px-3 py-6">
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.08] text-indigo-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.15)]">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-sm font-semibold tracking-tight text-white">CreatorPass</span>
            <p className="text-[11px] text-slate-400">
              {isDemoMode ? 'Sample preview' : 'Local YouTube vault'}
            </p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="space-y-5">
          <div>
            <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Your Analytics
            </p>
            <div className="space-y-0.5">{renderLinks(analyticsItems)}</div>
          </div>

          <div>
            <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Your Control
            </p>
            <div className="space-y-0.5">{renderLinks(controlItems)}</div>
          </div>
        </nav>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3.5 text-xs shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              settings.trackingEnabled ? 'bg-emerald-400' : 'bg-slate-500',
            )}
            aria-hidden="true"
          />
          <span className="font-medium text-slate-200">
            {settings.trackingEnabled ? 'Tracking is On' : 'Tracking is Paused'}
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed text-slate-400">
          Your data stays private. We never ask for your YouTube password.
        </p>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#06080e] text-slate-100">
      {/* Subtle Apple-style ambient backdrop depth for translucent glass refraction */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_45%_at_18%_0%,rgba(99,102,241,0.12),transparent_70%),radial-gradient(50%_40%_at_85%_8%,rgba(56,189,248,0.08),transparent_70%)]"
      />

      <div className="relative mx-auto flex min-h-screen max-w-[1360px]">
        {/* Frosted Glass Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-white/[0.08] bg-[#0b0f19]/70 backdrop-blur-2xl lg:block">
          <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
        </aside>

        {/* Mobile Header + Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.08] bg-[#090d16]/75 px-4 py-3 backdrop-blur-2xl lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.08] text-indigo-300">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-sm font-semibold text-white">CreatorPass</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </header>

          {mobileMenuOpen ? (
            <div className="fixed inset-0 z-40 flex lg:hidden">
              <div
                className="fixed inset-0 bg-black/65 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative z-50 h-full w-68 border-r border-white/[0.1] bg-[#0c101b]/90 backdrop-blur-2xl">
                {navContent}
              </aside>
            </div>
          ) : null}

          <main className="flex-1 px-4 py-6 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-5xl space-y-8">
              {isDemoMode ? <DemoBanner /> : null}
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
