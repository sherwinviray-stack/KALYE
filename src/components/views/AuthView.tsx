import { ArrowRight, Camera, ClipboardCheck, ShieldCheck, Wallet } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import kalyeLumaLogo from '../../assets/images/kalye_luma_logo_1798717001864.jpg';

export function AuthView() {
  const { signInWithGoogle, enterDemoMode } = useStore();

  return (
    <div className="min-h-screen workshop-backdrop text-[#F2E9DC] grid grid-rows-[auto_1fr_auto]">
      {/* Top Workshop Nav */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-6 sm:px-10 lg:px-16 py-4 border-b border-[rgba(242,233,220,0.12)] bg-[#222923]/85">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-[#F2E9DC] border border-[#D9CEBF] p-0.5 shrink-0 shadow-[2px_2px_0_rgba(0,0,0,0.3)] overflow-hidden">
            <img
              src={kalyeLumaLogo}
              alt="Kalye Luma logo"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-3">
            <div className="font-display text-2xl font-bold tracking-tight text-[#F2E9DC] whitespace-nowrap leading-none">
              Kalye Luma Workspace
            </div>
            <span className="hidden md:inline-block font-mono text-[10px] tracking-[0.14em] text-[#E2B588] bg-[#A3704C]/12 border border-[#A3704C]/35 px-2.5 py-1 rounded-[2px] uppercase whitespace-nowrap">
              Shop Operations
            </span>
          </div>
        </div>
        <div className="font-mono text-[11px] tracking-[0.12em] uppercase text-[#D7CABB]/75 whitespace-nowrap">
          Attendance · Checklists · Cash Audit
        </div>
      </header>

      {/* Main Workshop Body */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 px-6 sm:px-10 lg:px-16 py-10 lg:py-12 items-center max-w-[1440px] w-full mx-auto">
        {/* Left Editorial Overview */}
        <section className="lg:col-span-7 flex flex-col justify-center">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A3704C] mb-5 flex items-center gap-3">
            <span className="inline-block w-8 h-px bg-[#A3704C]" aria-hidden="true" />
            <span>Kalye Luma Workspace</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[62px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#F2E9DC] mb-6 [text-wrap:balance]">
            To build Kalye Luma,{' '}
            <span className="text-[#E2B588] italic font-normal">aligned with everyone.</span>
          </h1>

          <p className="text-[15px] sm:text-base leading-[1.65] text-[#D7CABB] max-w-xl mb-10">
            One workspace for weekly schedules, live photo-verified attendance, opening and closing checklists, cash register audits, purchasing lists, and clean shift handovers.
          </p>

          {/* Tool Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-7 border-t border-[rgba(242,233,220,0.12)]">
            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.08)] border-b-[3px] border-b-[#A3704C] p-5">
              <Camera className="w-5 h-5 text-[#E2B588] mb-3" />
              <div className="font-display text-lg font-semibold text-[#F2E9DC] mb-1">
                Photo Attendance
              </div>
              <div className="font-mono text-[11px] leading-snug text-[#D7CABB]/75">
                Schedule-locked clock-ins
              </div>
            </div>

            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.08)] border-b-[3px] border-b-[#A3704C] p-5">
              <Wallet className="w-5 h-5 text-[#E2B588] mb-3" />
              <div className="font-display text-lg font-semibold text-[#F2E9DC] mb-1">
                Cash Audit
              </div>
              <div className="font-mono text-[11px] leading-snug text-[#D7CABB]/75">
                Starting float to closing count
              </div>
            </div>

            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.08)] border-b-[3px] border-b-[#A3704C] p-5">
              <ClipboardCheck className="w-5 h-5 text-[#E2B588] mb-3" />
              <div className="font-display text-lg font-semibold text-[#F2E9DC] mb-1">
                Shift Checklists
              </div>
              <div className="font-mono text-[11px] leading-snug text-[#D7CABB]/75">
                Opening, closing &amp; to-buy
              </div>
            </div>
          </div>
        </section>

        {/* Right Parchment Handover Slip */}
        <section className="lg:col-span-5 flex lg:justify-end">
          <div className="parchment-slip w-full max-w-[440px] p-8 sm:p-10 relative">
            <div className="flex items-center justify-between gap-4 -mt-3 mb-5">
              <div className="w-16 h-16 bg-[#F2E9DC] border border-[#D9CEBF] overflow-hidden shrink-0">
                <img
                  src={kalyeLumaLogo}
                  alt="Kalye Luma"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="font-mono text-[10px] tracking-[0.18em] text-[#633F26]/70 text-right uppercase">
                Official Roster &amp; Registry
              </div>
            </div>

            <div className="mb-7">
              <h2 className="font-display text-3xl sm:text-[32px] font-bold leading-[1.1] text-[#211B16] tracking-[-0.02em]">
                Sign in to Kalye Luma
              </h2>
              <p className="text-[13px] leading-relaxed text-[#594D43] mt-2.5">
                Use your registered Google account for live cloud sync, or preview the full shop workspace locally.
              </p>
            </div>

            <div className="flex flex-col gap-3.5">
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] px-5 py-3.5 text-[13px] font-semibold flex items-center justify-center gap-2.5 cursor-pointer hover:bg-[#233226] transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
              >
                <ShieldCheck className="w-4 h-4 text-[#E2B588]" />
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3 my-1">
                <span className="flex-1 h-px bg-[#D9CEBF]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26] font-medium whitespace-nowrap">
                  or preview both roles
                </span>
                <span className="flex-1 h-px bg-[#D9CEBF]" />
              </div>

              <button
                type="button"
                onClick={() => enterDemoMode('emp_elena')}
                className="w-full bg-white border border-[#D9CEBF] text-[#261F1A] px-4 py-3 text-[13px] font-semibold flex items-center justify-between cursor-pointer hover:bg-[#FAF7F0] hover:border-[#A3704C] transition-colors"
              >
                <span>Open Admin / Manager View</span>
                <ArrowRight className="w-4 h-4 text-[#A3704C]" />
              </button>

              <button
                type="button"
                onClick={() => enterDemoMode('emp_alex')}
                className="w-full bg-white border border-[#D9CEBF] text-[#261F1A] px-4 py-3 text-[13px] font-semibold flex items-center justify-between cursor-pointer hover:bg-[#FAF7F0] hover:border-[#A3704C] transition-colors"
              >
                <span>Open Employee Shift View</span>
                <ArrowRight className="w-4 h-4 text-[#A3704C]" />
              </button>
            </div>

            <div className="mt-7 pt-5 border-t border-dashed border-[#D9CEBF] text-[12px] text-[#6E5F52] leading-relaxed">
              Admin and employee permissions are separated automatically. Employees can only log attendance during their assigned shift and open payroll cutoff period.
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Ledger Rail */}
      <footer className="px-6 sm:px-10 lg:px-16 py-4 border-t border-[rgba(242,233,220,0.12)] bg-[#191E1A]/95 flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] tracking-[0.12em] uppercase text-[#D7CABB]/80">
        <div className="flex flex-wrap items-center gap-6">
          <span>To build Kalye Luma, aligned with everyone.</span>
        </div>
        <span>Kalye Luma Workspace</span>
      </footer>
    </div>
  );
}
