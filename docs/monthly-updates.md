# HushDrop Feature Release Roadmap

HushDrop launches with only two publicly available main experiences:

1. **Anonymous Messaging** (`/dashboard`, `/inbox`, `/messages/:id`, `/:username`)
2. **Truth or Dare** (`/circles`, `/circles/new`, `/circles/:code`, `/join/:code`)

Every other game has been **preserved intact** (pages, components, services, backend endpoints, and database tables). None of them auto-release on a timer — **administrators explicitly control when each game goes live** via the **Feature Releases** tab inside the Admin Console (`/admin`), backed by `public.feature_flags`.

## Preserved Games (Target: ~Every 5 Months)

| Release Wave | Game | Default State | App Route | Public Share Route | Source File |
| --- | --- | --- | --- | --- | --- |
| Wave 1 · Target +5 months | Hot Seat | Hidden | `/games/hot-seat` | `/hot-seat/:code` | `src/pages/HotSeatPage.tsx` |
| Wave 2 · Target +10 months | This or That | Hidden | `/games/this-or-that` | `/poll/:code` | `src/pages/ThisOrThatPage.tsx` |
| Wave 3 · Target +15 months | Who Knows Me Better? | Hidden | `/games/quiz` | `/quiz/:code` | `src/pages/PersonalityQuizPage.tsx` |
| Wave 4 · Target +20 months | Complete the Sentence | Hidden | `/games/sentences` | `/sentence/:code` | `src/pages/CompleteSentencePage.tsx` |
| Wave 5 · Target +25 months | Rate Me | Hidden | `/games/rate-me` | `/rate/:code` | `src/pages/RateMePage.tsx` |
| Wave 6 · Target +30 months | Guess Who? | Hidden | `/inbox` (message detail) | — | `src/components/GuessWhoPanel.tsx` |
| Wave 7 · Target +35 months | Daily Drop | Hidden | `/daily-drop` | — | `src/pages/DailyDropPage.tsx` |
| Wave 8 · Target +40 months | Discover | Hidden | `/discover` | — | `src/pages/DiscoverPage.tsx` |

## Releasing a Game (Admin Controlled)

1. Run migration `supabase/migrations/0009_feedback_and_feature_flags.sql` in Supabase.
2. Sign in with an administrator account and open **Admin Console → Feature Releases**.
3. Toggle any game between **Hidden** and **Live**.
4. Routes, game cards on **Play**, `Guess Who?` in message details, and corresponding achievements update automatically from `GET /api/features`.
5. Every admin toggle is recorded in `public.admin_audit_logs`.

## Feedback Email Notification Setup

Feedback is always saved to `public.feedback` FIRST (primary record of truth). To send instant email notifications to `husdrop0@gmail.com`, configure these server-side environment variables (never prefix with `VITE_`):

- `RESEND_API_KEY`: API key from your Resend account.
- `RESEND_FROM_EMAIL`: A verified sender address on your domain (e.g., `HushDrop Feedback <feedback@yourdomain.com>`).
- `FEEDBACK_NOTIFY_EMAIL`: Defaults to `husdrop0@gmail.com`.
