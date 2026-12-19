import { Link } from 'react-router-dom';
import { PublicHeader } from '../components/PublicHeader';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { SAFETY_IMAGE } from '../data/seed';

const PILLARS = [
  {
    index: '01.',
    title: 'Recipient anonymity protection',
    body: 'Anonymous messages never display sender names, email addresses, IP addresses, or browser details inside your inbox, notifications, or exported reply cards.',
  },
  {
    index: '02.',
    title: 'Automated spam and abuse screening',
    body: 'Submissions pass through server-side input sanitization, length caps, URL flood detection, repeated-character spam checks, and profanity screening before reaching your inbox.',
  },
  {
    index: '03.',
    title: 'Rate limiting and bot prevention',
    body: 'Per-link rolling rate limits and invisible honeypot traps slow down automated floods without forcing honest visitors to create accounts.',
  },
  {
    index: '04.',
    title: 'Personal controls & keyword blocking',
    body: 'Pause your public link anytime, delete messages permanently, add custom blocked words in Settings, and report harassment or threats directly to moderators.',
  },
  {
    index: '05.',
    title: 'Honest limits on untraceability',
    body: 'Hushdrop never promises guaranteed untraceability. Short-lived hashed operational records are kept inaccessible to users and retained strictly on limited schedules to deter spam, serious threats, and unlawful misuse.',
  },
];

export function SafetyPage() {
  const { user } = useAuth();

  const body = (
    <div className="space-y-10 max-w-4xl mx-auto">
      <div className="rounded-3xl overflow-hidden bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440]">
        <div className="h-52 sm:h-64 overflow-hidden">
          <img
            src={SAFETY_IMAGE}
            alt="Frosted architectural glass symbolizing privacy and moderation"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-6 sm:p-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            Privacy and safety at Hushdrop
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
            Honest conversations only work when people feel safe opening their inbox. Here is how Hushdrop protects both recipients and visitors without misleading claims.
          </p>
        </div>
      </div>

      <div className="divide-y divide-[#E7E2F2] dark:divide-[#2A2440] border-y border-[#E7E2F2] dark:border-[#2A2440]">
        {PILLARS.map((item) => (
          <section key={item.index} className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6">
            <p className="sm:col-span-1 font-mono text-xs text-violet-700 dark:text-violet-300 tabular-nums pt-1">
              {item.index}
            </p>
            <div className="sm:col-span-11">
              <h2 className="font-display text-lg font-semibold">{item.title}</h2>
              <p className="mt-1.5 text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
                {item.body}
              </p>
            </div>
          </section>
        ))}
      </div>

      <div className="rounded-3xl bg-[#F3EFF9] dark:bg-[#1B1629] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Need to report something?</h2>
          <p className="mt-1 text-sm text-[#5C5570] dark:text-[#A69EC0]">
            Use the flag icon on any message inside your inbox to send it directly to our moderation queue.
          </p>
        </div>
        <Link
          to={user ? '/inbox' : '/signup'}
          className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium inline-flex items-center justify-center whitespace-nowrap shrink-0"
        >
          {user ? 'Go to inbox' : 'Get started'}
        </Link>
      </div>
    </div>
  );

  if (user) {
    return <AppShell title="Privacy & Safety">{body}</AppShell>;
  }

  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA]">
      <PublicHeader />
      <main className="px-5 sm:px-8 py-10 sm:py-14">{body}</main>
    </div>
  );
}
