import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { Avatar } from '../components/Avatar';
import { AVATAR_ASSETS } from '../data/seed';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0E0D13] text-neutral-900 dark:text-neutral-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Simple, crystal-clear hero */}
        <section className="max-w-5xl mx-auto px-5 pt-14 pb-16 sm:pt-20 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 text-center lg:text-left">
              <h1 className="font-display font-bold tracking-tight text-balance leading-[1.08] text-[clamp(2.3rem,4.8vw,3.6rem)]">
                Get anonymous messages from friends.
              </h1>
              <p className="mt-5 text-lg text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-lg mx-auto lg:mx-0">
                Create your personal link in 10 seconds. Share it anywhere. Friends can send you messages without making an account.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                <Link
                  to="/signup"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-14 px-8 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-base font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Create my link</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <Link
                  to="/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center h-14 px-7 rounded-full bg-white dark:bg-[#191822] border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-base font-semibold transition-colors whitespace-nowrap"
                >
                  Log in
                </Link>
              </div>

              <p className="mt-5 text-sm text-neutral-500 dark:text-neutral-400">
                Only a username and password needed. No email required.
              </p>
            </div>

            {/* One friendly example card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-white dark:bg-[#15141C] border border-neutral-200 dark:border-neutral-800 p-6 sm:p-7">
                <div className="flex items-center gap-3 pb-5 border-b border-neutral-200 dark:border-neutral-800">
                  <Avatar src={AVATAR_ASSETS.nathan} name="Nathan" size="md" />
                  <div>
                    <p className="font-display text-base font-bold">Nathan</p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      hushdrop.app/nathan
                    </p>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl bg-[#F4F3F8] dark:bg-[#1F1E2A] p-5">
                  <p className="text-xs font-medium text-violet-700 dark:text-violet-300">
                    Anonymous message
                  </p>
                  <p className="mt-2 font-display text-lg font-semibold leading-snug">
                    “You always make everyone laugh whenever you walk in the room.”
                  </p>
                </div>

                <Link
                  to="/nathan"
                  className="mt-5 w-full h-12 rounded-full border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-sm font-semibold inline-flex items-center justify-center transition-colors"
                >
                  Try sending a demo message
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Three super simple steps */}
        <section className="max-w-5xl mx-auto px-5 py-14 border-t border-neutral-200 dark:border-neutral-800">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">
            How it works
          </h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '1',
                title: 'Pick a username',
                body: 'Choose a username and password. We even suggest good names if yours is taken.',
              },
              {
                step: '2',
                title: 'Share your link',
                body: 'Copy your link and post it on WhatsApp, Instagram, X, or send it to friends.',
              },
              {
                step: '3',
                title: 'Read your messages',
                body: 'Open your messages tab anytime to read, delete, or share replies with friends.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-3xl bg-white dark:bg-[#15141C] border border-neutral-200 dark:border-neutral-800 p-6"
              >
                <span className="h-9 w-9 rounded-full bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 font-display font-bold text-sm inline-flex items-center justify-center">
                  {item.step}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold">{item.title}</h3>
                <p className="mt-2 text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#15141C] py-8">
        <div className="max-w-5xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-neutral-600 dark:text-neutral-400">
          <p>© {new Date().getFullYear()} Hushdrop</p>
          <div className="flex items-center gap-6">
            <Link to="/safety" className="hover:text-neutral-900 dark:hover:text-white font-medium">
              Safety & Privacy
            </Link>
            <Link to="/login" className="hover:text-neutral-900 dark:hover:text-white font-medium">
              Log in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
