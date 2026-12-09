import Link from 'next/link';
import AdminLogin from '@/src/components/AdminLogin';
import ThemeToggle from '@/src/components/ThemeToggle';
import RoundStamp from '@/src/components/RoundStamp';
import { getAdminStats, adminStartNewRound, getAdminPageData, toggleRoundLock } from '@/lib/admin-actions';
import { isAdminAuthenticated, getAdminTheme } from '@/lib/admin-auth';
import { ArrowLeft, Trophy, BarChart3, Lock, Unlock, Wine, Ticket, MonitorPlay, ShoppingCart, Calculator, FlaskConical, ChevronDown, CirclePlus } from 'lucide-react';
import WineListEditor from '@/src/components/WineListEditor';
import WineShoppingPlanner from '@/src/components/WineShoppingPlanner';
import TicketBookingsEditor from '@/src/components/TicketBookingsEditor';
import ResetDrawButton from '@/src/components/ResetDrawButton';
import TestTicketsButtons from '@/src/components/TestTicketsButtons';
import ResetQuizButton from '@/src/components/ResetQuizButton';
import { prisma } from '@/lib/prisma';
import { geminiConfigured } from '@/lib/gemini';
import PendingSubmitButton from '@/src/components/PendingSubmitButton';

// AI-forslaget i handlelisten (server action på denne siden) gjør flere nettkall mot Gemini og Vinmonopolet
export const maxDuration = 60;

const panel = 'wine-card-bg border wine-border-strong rounded-2xl';
const heading = 'font-serif text-xl text-[#D4AF37] flex items-center gap-2';
const primaryBtn =
  'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]';

export default async function AdminPage() {
  if (!(await isAdminAuthenticated())) return <AdminLogin />;

  const theme = await getAdminTheme();
  const isDev = process.env.NODE_ENV !== 'production';

  const { activeRound, eligibleTickets, takenCount } = await getAdminPageData();
  // Antall quizforsøk i runden (bare for nullstill-knappen i utviklingsmodus)
  const quizAttemptCount =
    isDev && activeRound ? await prisma.quizAttempt.count({ where: { roundId: activeRound.id } }) : 0;
  const { hallOfFame, winningNumbers } = await getAdminStats();

  const tickets = activeRound ? [...activeRound.tickets].sort((a, b) => a.number - b.number) : [];
  const bonusCount = tickets.filter(t => t.isBonus).length;
  const winnerCount = tickets.filter(t => t.hasWon).length;
  const locked = !!activeRound?.isLocked;

  return (
    <main className="min-h-screen wine-page-bg px-4 py-6 md:px-10 md:py-10">
      <header className="max-w-6xl mx-auto mb-8 flex flex-wrap justify-between items-center gap-4">
        <div>
          <Link href="/" className="wine-link text-sm inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Tilbake til lotteriet
          </Link>
          <h1 className="text-3xl font-serif text-[#D4AF37] mt-1">Lotteri-admin</h1>
        </div>
        <nav className="flex items-center gap-5">
          <Link href="/admin/regnskap" className="wine-link text-sm inline-flex items-center gap-1.5">
            <Calculator className="w-4 h-4" /> Regnskap
          </Link>
          <ThemeToggle initialTheme={theme} />
        </nav>
      </header>

      <div className="max-w-6xl mx-auto space-y-8">
        {/* --- Rundestatus: hvor står uka, og hva er neste steg --- */}
        {activeRound ? (
          <section className={`${panel} p-6 md:p-8 shadow-[0_0_60px_rgba(114,47,55,0.25)]`} aria-labelledby="runde">
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <h2 id="runde" className="font-serif text-4xl md:text-5xl wine-text leading-tight">{activeRound.name ?? 'Aktiv runde'}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {activeRound.name && <RoundStamp roundName={activeRound.name} />}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium border ${
                      locked ? 'border-red-800/60 text-red-500' : 'border-green-800/60 text-green-500'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    {locked ? 'Salget er stengt' : 'Salget er åpent'}
                  </span>
                </div>
              </div>

              <dl className="grid grid-cols-3 gap-6 text-right">
                <Stat label="solgt" value={`${takenCount}`} />
                <Stat label="bonus" value={`${bonusCount}`} />
                <Stat label="vunnet" value={`${winnerCount}`} />
              </dl>
            </div>

            <TicketMap tickets={tickets} />

            {/* Neste steg: steng salget før trekning, trekk når det er stengt */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {locked ? (
                <>
                  <Link href="/admin/trekning" target="_blank" className={`${primaryBtn} wine-cta`}>
                    <MonitorPlay className="w-5 h-5" /> Åpne live-trekning
                  </Link>
                  <form action={toggleRoundLock}>
                    <button type="submit" className={`${primaryBtn} border wine-border-strong wine-text-muted hover:text-[#D4AF37]`}>
                      <Unlock className="w-4 h-4" /> Gjenåpne salget
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <form action={toggleRoundLock}>
                    <button type="submit" className={`${primaryBtn} wine-cta`}>
                      <Lock className="w-4 h-4" /> Steng salget
                    </button>
                  </form>
                  <Link href="/admin/trekning" target="_blank" className={`${primaryBtn} border wine-border-strong wine-text-muted hover:text-[#D4AF37]`}>
                    <MonitorPlay className="w-4 h-4" /> Åpne live-trekning
                  </Link>
                </>
              )}
              <p className="text-sm wine-text-subtle basis-full sm:basis-auto">
                {locked
                  ? `${eligibleTickets.length} lodd er med i potten. Trekningen åpnes i ny fane, klar for storskjerm.`
                  : 'Steng salget før trekningen, så ingen kjøper lodd mens dere trekker.'}
              </p>
            </div>
          </section>
        ) : (
          <section className={`${panel} p-8 text-center`}>
            <h2 className="font-serif text-3xl wine-text mb-2">Ingen aktiv runde</h2>
            <p className="wine-text-muted">Start en ny runde nederst på siden for å selge lodd.</p>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-8">
            {activeRound && (
              <section className={`${panel} p-6`}>
                <h3 className={`${heading} mb-5`}><Wine className="w-5 h-5" /> Ukens viner</h3>
                <WineListEditor wines={activeRound.wines} summary={activeRound.aiSummary} confirmed={activeRound.winesConfirmed} />
              </section>
            )}

            <details className={`${panel} group`}>
              <summary className="p-6 cursor-pointer list-none flex items-center justify-between gap-4 rounded-2xl focus-visible:outline-2 focus-visible:outline-[#D4AF37]">
                <span>
                  <span className={heading}><ShoppingCart className="w-5 h-5" /> Handleliste</span>
                  <span className="block text-sm wine-text-subtle mt-1">Forslag til flasker som passer i budsjettet, med varenummer til butikken.</span>
                </span>
                <ChevronDown className="w-5 h-5 wine-text-muted shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-6 pb-6">
                <WineShoppingPlanner hasActiveRound={!!activeRound} aiAvailable={geminiConfigured()} />
              </div>
            </details>

            {activeRound && (
              <section className={`${panel} p-6`}>
                <h3 className={`${heading} mb-5`}><Ticket className="w-5 h-5" /> Solgte lodd</h3>
                <TicketBookingsEditor
                  tickets={tickets
                    .filter(t => t.isTaken)
                    .map(({ id, number, ownerName, hasWon, isBonus }) => ({ id, number, ownerName, hasWon, isBonus }))}
                />
              </section>
            )}
          </div>

          <aside className="space-y-8">
            <section className={`${panel} p-6`}>
              <h3 className={`${heading} mb-4`}><Trophy className="w-5 h-5" /> Flest gevinster</h3>
              <RankList
                rows={hallOfFame.map(w => ({ key: w.ownerName, label: w.ownerName, count: w._count.ownerName }))}
              />
              <h3 className={`${heading} mt-8 mb-4`}><BarChart3 className="w-5 h-5" /> Mestvinnende tall</h3>
              <RankList
                rows={winningNumbers.map(s => ({ key: String(s.number), label: `Lodd ${s.number}`, count: s._count.number }))}
              />
            </section>

            {/* Kun i utviklingsmodus (npm run dev) – NB: dev bruker produksjonsdatabasen */}
            {isDev && activeRound && (
              <details className="rounded-2xl border border-dashed border-sky-700/50">
                <summary className="p-5 cursor-pointer list-none flex items-center gap-2 text-sky-500 font-medium rounded-2xl focus-visible:outline-2 focus-visible:outline-sky-500">
                  <FlaskConical className="w-4 h-4" /> Testverktøy
                </summary>
                <div className="px-5 pb-5 space-y-3">
                  <ResetDrawButton winnerCount={winnerCount} />
                  <TestTicketsButtons />
                  <ResetQuizButton attemptCount={quizAttemptCount} />
                </div>
              </details>
            )}

            <section className="rounded-2xl border border-[#722F37]/60 p-6">
              <h3 className={`${heading} mb-2`}><CirclePlus className="w-5 h-5" /> Ny runde</h3>
              <p className="text-sm wine-text-muted mb-4">
                Avslutter {activeRound?.name ?? 'runden'} og åpner neste uke med 200 nye lodd.
                Gjør dette først når trekningen er ferdig.
              </p>
              <form action={adminStartNewRound}>
                <input type="hidden" name="activeRoundId" value={activeRound?.id ?? ''} />
                <PendingSubmitButton
                  pendingText="Starter ny runde…"
                  className={`${primaryBtn} w-full border border-[#722F37] text-[#D4AF37] hover:bg-[#722F37]`}
                >
                  Avslutt uka og start ny runde
                </PendingSubmitButton>
              </form>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm wine-text-subtle">{label}</dt>
      <dd className="font-mono text-3xl wine-text tabular-nums">{value}</dd>
    </div>
  );
}

type MapTicket = { id: number; number: number; ownerName: string | null; isTaken: boolean; isBonus: boolean; hasWon: boolean };

// Hele loddboka i miniatyr: 200 ruter, samme rekkefølge som på forsiden.
function TicketMap({ tickets }: { tickets: MapTicket[] }) {
  const cell = (t: MapTicket) =>
    t.hasWon
      ? 'bg-[#D4AF37] border-[#D4AF37]'
      : t.isBonus
        ? 'bg-[#722F37]/40 border-[#D4AF37] border-dashed'
        : t.isTaken
          ? 'bg-[#722F37] border-[#722F37]'
          : 'ticket-available';
  const sold = tickets.filter(t => t.isTaken).length;

  return (
    <figure>
      <div
        role="img"
        aria-label={`${sold} av ${tickets.length} lodd er tatt`}
        className="grid grid-cols-20 gap-[3px]"
      >
        {tickets.map(t => (
          <span
            key={t.id}
            title={`${t.number}${t.ownerName ? `: ${t.ownerName}` : ''}${t.hasWon ? ' (vunnet)' : t.isBonus ? ' (bonus)' : ''}`}
            className={`aspect-square rounded-[3px] border ${cell(t)}`}
          />
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs wine-text-subtle">
        <Legend className="ticket-available">Ledig</Legend>
        <Legend className="bg-[#722F37] border-[#722F37]">Solgt</Legend>
        <Legend className="bg-[#722F37]/40 border-[#D4AF37] border-dashed">Bonus fra quizen</Legend>
        <Legend className="bg-[#D4AF37] border-[#D4AF37]">Vunnet</Legend>
      </figcaption>
    </figure>
  );
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-3 h-3 rounded-[3px] border ${className}`} />
      {children}
    </span>
  );
}

function RankList({ rows }: { rows: { key: string; label: string; count: number }[] }) {
  if (rows.length === 0) return <p className="wine-text-subtle text-sm">Ingen vinnere ennå.</p>;
  return (
    <ol className="space-y-2">
      {rows.map(r => (
        <li key={r.key} className="flex justify-between items-baseline gap-3 wine-border-faint border-b pb-2 last:border-0">
          <span className="wine-text truncate">{r.label}</span>
          <span className="font-mono text-[#D4AF37] tabular-nums">{r.count}×</span>
        </li>
      ))}
    </ol>
  );
}
