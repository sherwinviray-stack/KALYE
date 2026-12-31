import { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  Camera,
  ClipboardCheck,
  Clock,
  Database,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  ShoppingBag,
  Table2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { AuthView } from './components/views/AuthView';
import { OverviewView } from './components/views/OverviewView';
import { PerformanceSheetsView } from './components/views/PerformanceSheetsView';
import { ScheduleView } from './components/views/ScheduleView';
import { AttendanceView } from './components/views/AttendanceView';
import { PayrollView } from './components/views/PayrollView';
import { CashRegisterView } from './components/views/CashRegisterView';
import { TasksView } from './components/views/TasksView';
import { PurchasingView } from './components/views/PurchasingView';
import { ClosingReportView } from './components/views/ClosingReportView';
import { NextShiftPrepView } from './components/views/NextShiftPrepView';
import { TeamAndEmailView } from './components/views/TeamAndEmailView';
import { Avatar } from './components/Avatar';
import kalyeLumaLogo from './assets/images/kalye_luma_logo_1798717001864.jpg';
import { getMnlParts } from './lib/operations';
import type { AppSection } from './types/shop';

interface NavItem {
  id: AppSection;
  label: string;
  adminLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'My Shift', adminLabel: 'Overview', icon: LayoutDashboard },
  { id: 'performance', label: 'Performance Sheets', adminLabel: 'Performance Sheets', icon: Table2, adminOnly: true },
  { id: 'schedule', label: 'My Schedule', adminLabel: 'Schedule', icon: Calendar },
  { id: 'attendance', label: 'Clock In / Out', adminLabel: 'Attendance', icon: Camera },
  { id: 'payroll', label: 'My Hours', adminLabel: 'Payroll & Reports', icon: FileBarChart },
  { id: 'cash', label: 'Cash Register', adminLabel: 'Cash Register', icon: Wallet },
  { id: 'tasks', label: 'Shift Tasks', adminLabel: 'Shift Tasks', icon: ClipboardCheck },
  { id: 'purchasing', label: 'To-Buy Lists', adminLabel: 'Purchasing', icon: ShoppingBag },
  { id: 'closing', label: 'Closing Report', adminLabel: 'Closing Reports', icon: Clock },
  { id: 'next-shift', label: 'Next Shift Prep', adminLabel: 'Next Shift Prep', icon: ArrowRightLeft, adminOnly: true },
  { id: 'team', label: 'Team & Email', adminLabel: 'Team & Email', icon: Users, adminOnly: true },
];

function MnlClockBadge() {
  const [mnlClock, setMnlClock] = useState(() => {
    const p = getMnlParts(new Date());
    return `${p.timeHHMM}:${p.second} MNL`;
  });

  useEffect(() => {
    const tick = () => {
      const p = getMnlParts(new Date());
      setMnlClock(`${p.timeHHMM}:${p.second} MNL`);
    };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] uppercase text-[#E2B588] bg-[#2B332C] border border-[#A3704C]/45 px-2.5 py-1 tabular-nums whitespace-nowrap">
      <Clock className="w-3 h-3 text-[#E2B588]" />
      {mnlClock}
    </span>
  );
}

function Shell() {
  const {
    mode,
    authReady,
    data,
    currentUser,
    isAdmin,
    loadingCloud,
    cloudEmpty,
    toast,
    switchDemoUser,
    logout,
    seedCloudStarterData,
    resetDemoData,
  } = useStore();

  const [section, setSection] = useState<AppSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen workshop-backdrop flex items-center justify-center font-mono text-xs tracking-widest uppercase text-[#D7CABB]">
        Loading Kalye Luma Workspace...
      </div>
    );
  }

  if (mode === 'signed_out' || !currentUser) {
    return <AuthView />;
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const currentNavItem = visibleNav.find((n) => n.id === section) || visibleNav[0];

  const handleSelectSection = (id: AppSection) => {
    setSection(id);
    setMobileNavOpen(false);
  };

  const renderSection = () => {
    if (cloudEmpty && isAdmin) {
      return (
        <div className="max-w-lg parchment-slip p-8 space-y-4">
          <Database className="w-6 h-6 text-[#A3704C]" />
          <h1 className="font-display text-2xl font-bold text-[#211B16]">
            Initialize your Cloud Shop Workspace
          </h1>
          <p className="text-sm text-[#594D43] leading-relaxed">
            Your Firestore database is connected and empty. Populate starter shifts, opening/closing checklists, purchasing items (including the DITO receipt reference), and payroll cutoffs in one step, or start adding records manually.
          </p>
          <button
            type="button"
            onClick={seedCloudStarterData}
            className="px-4 py-2.5 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-sm font-semibold hover:bg-[#233226] transition-colors"
          >
            Load Starter Shop Data
          </button>
        </div>
      );
    }

    switch (currentNavItem.id) {
      case 'overview':
        return <OverviewView onNavigate={handleSelectSection} />;
      case 'performance':
        return <PerformanceSheetsView />;
      case 'schedule':
        return <ScheduleView />;
      case 'attendance':
        return <AttendanceView />;
      case 'payroll':
        return <PayrollView />;
      case 'cash':
        return <CashRegisterView />;
      case 'tasks':
        return <TasksView />;
      case 'purchasing':
        return <PurchasingView />;
      case 'closing':
        return <ClosingReportView />;
      case 'next-shift':
        return <NextShiftPrepView />;
      case 'team':
        return <TeamAndEmailView />;
      default:
        return <OverviewView onNavigate={handleSelectSection} />;
    }
  };

  return (
    <div className="min-h-screen workshop-backdrop flex text-[#F2E9DC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#1B211C] border-r border-[rgba(242,233,220,0.12)]">
        <div className="px-4 py-3.5 flex items-center border-b border-[rgba(242,233,220,0.12)] shrink-0">
          <button
            type="button"
            onClick={() => handleSelectSection('overview')}
            className="text-left flex items-center gap-2.5 min-w-0 w-full"
          >
            <div className="w-9 h-9 bg-[#F2E9DC] border border-[#D9CEBF] overflow-hidden shrink-0">
              <img
                src={kalyeLumaLogo}
                alt="Kalye Luma logo"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="font-display text-base font-bold tracking-tight text-[#F2E9DC] leading-tight truncate">
                Kalye Luma
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#E2B588]/85 leading-tight">
                Workspace
              </div>
            </div>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = currentNavItem.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2B332C] text-[#F2E9DC] border border-[#A3704C]/55'
                    : 'text-[#D7CABB]/80 border border-transparent hover:bg-[#2B332C]/60 hover:text-[#F2E9DC]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#E2B588]' : 'text-[#A3704C]/80'}`} />
                <span>{isAdmin ? item.adminLabel : item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[rgba(242,233,220,0.12)] space-y-2.5">
          {mode === 'demo' && (
            <label className="block space-y-1 px-1">
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#D7CABB]/70">
                Preview Account
              </span>
              <select
                aria-label="Switch preview account role"
                value={currentUser.id}
                onChange={(e) => {
                  switchDemoUser(e.target.value);
                  setSection('overview');
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
              >
                {data.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.role === 'admin' ? 'Admin' : 'Staff'})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="flex items-center gap-2.5 px-2 py-1">
            <Avatar name={currentUser.fullName} src={currentUser.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="user-name text-[13px] text-[#F2E9DC] truncate">{currentUser.fullName}</div>
              <div className="text-[11px] text-[#D7CABB]/75 truncate uppercase">
                {isAdmin ? 'Admin / Manager' : currentUser.position}
              </div>
            </div>
          </div>

          <div className="px-2 pt-2 border-t border-[rgba(242,233,220,0.08)]">
            <p className="font-display italic text-[11px] leading-snug text-[#D7CABB]/70">
              To build Kalye Luma, aligned with everyone.
            </p>
          </div>

          <div className="flex items-center gap-1 pt-1">
            {mode === 'demo' && (
              <button
                type="button"
                onClick={resetDemoData}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#D7CABB] hover:bg-[#2B332C] hover:text-[#F2E9DC] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#D7CABB] hover:bg-[#2B332C] hover:text-[#F2E9DC] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3 h-3" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#141915]/75" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#1B211C] h-full flex flex-col border-r border-[rgba(242,233,220,0.12)] z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[rgba(242,233,220,0.12)]">
              <span className="font-display text-lg font-bold tracking-tight text-[#F2E9DC] flex items-center gap-2.5 min-w-0">
                <img
                  src={kalyeLumaLogo}
                  alt="Kalye Luma logo"
                  className="w-8 h-8 object-cover bg-[#F2E9DC] border border-[#D9CEBF] shrink-0"
                />
                <span className="truncate">Kalye Luma Workspace</span>
              </span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-[#D7CABB] hover:text-[#F2E9DC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = currentNavItem.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#2B332C] text-[#F2E9DC] border border-[#A3704C]/55'
                        : 'text-[#D7CABB] border border-transparent hover:bg-[#2B332C]/60'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#E2B588]' : 'text-[#A3704C]'}`} />
                    <span>{isAdmin ? item.adminLabel : item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[rgba(242,233,220,0.12)] space-y-3">
              {mode === 'demo' && (
                <select
                  aria-label="Switch mobile preview account"
                  value={currentUser.id}
                  onChange={(e) => {
                    switchDemoUser(e.target.value);
                    setSection('overview');
                    setMobileNavOpen(false);
                  }}
                  className="w-full px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
                >
                  {data.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.role === 'admin' ? 'Admin' : 'Staff'})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium text-[#F2E9DC] border border-[rgba(242,233,220,0.2)]"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#222923]/92 backdrop-blur border-b border-[rgba(242,233,220,0.12)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-[#D7CABB] hover:text-[#F2E9DC] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-display font-semibold text-[#D7CABB]/75 hidden sm:inline whitespace-nowrap">
                Kalye Luma Workspace
              </span>
              <span className="text-[#A3704C]/70 hidden sm:inline">/</span>
              <span className="font-display text-base font-semibold text-[#F2E9DC] truncate">
                {isAdmin ? currentNavItem.adminLabel : currentNavItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <MnlClockBadge />
            <span className="hidden xl:inline font-mono text-[10px] tracking-[0.14em] uppercase text-[#D7CABB]/75 whitespace-nowrap">
              {mode === 'firebase' ? 'Cloud Sync' : 'Sample Workspace'}
            </span>
            <button
              type="button"
              onClick={() => handleSelectSection(isAdmin ? 'schedule' : 'attendance')}
              className="px-3.5 py-1.5 bg-[#A3704C] text-[#FFFFFF] border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] transition-colors whitespace-nowrap shrink-0"
            >
              {isAdmin ? 'Manage Schedule' : 'Clock In / Out'}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-[1280px] w-full mx-auto">
          {loadingCloud ? (
            <div className="py-12 text-center font-mono text-xs uppercase tracking-widest text-[#D7CABB]">
              Syncing shop records...
            </div>
          ) : (
            renderSection()
          )}
        </main>
      </div>

      {/* Transient toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 parchment-slip text-[#211B16] text-xs font-semibold px-4 py-2.5 max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
