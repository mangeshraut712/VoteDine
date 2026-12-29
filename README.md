# VoteDine

**Live demo:** [https://mangeshraut712.github.io/VoteDine/](https://mangeshraut712.github.io/VoteDine/)

VoteDine helps a group decide where to eat. Create a room, add restaurants, vote in real time, and use AI picks, analytics, calendar export, and sharing when the API is running.

The GitHub Pages site is a **static demo** of the Next.js frontend (no backend secrets). Full voting, Yelp search, and sockets need the local stack below.

Search for a restaurant and compare choices in the sample vote. Set up the backend and database for a shared live session.

[Architecture](docs/ARCHITECTURE.md) · [Database setup](docs/DATABASE_MIGRATIONS.md) · [Web client](frontend) · [All guides](docs/README.md)

## Screenshots

Unframed capture of the [live demo](https://mangeshraut712.github.io/VoteDine/) home page, taken with headless Chromium on 22 October 2026:

<p align="center"><img src="docs/screenshots/live-home.webp" alt="VoteDine live demo home page" width="720" /></p>

Framed captures of the live app (current UI).

<div align="center">

<img src="docs/screenshots/01-home.webp" alt="VoteDine home — dinner decided" width="720" />

<img src="docs/screenshots/02-voting.webp" alt="VoteDine voting room" width="720" />

<img src="docs/screenshots/03-analytics.webp" alt="VoteDine analytics dashboard" width="720" />

<img src="docs/screenshots/04-ai-picks.webp" alt="VoteDine AI picks and room create" width="720" />

</div>

## How to run

```bash
cp .env.example .env
docker-compose up -d
```

Then open:

- App: `http://localhost:3000`
- API: `http://localhost:3001`
- API docs: `http://localhost:3001/docs`

To run the API and web app locally (Node.js 22 or later), start PostgreSQL and
Redis first. Use existing local services, or start just the database containers
with `docker compose up -d postgres redis`.

From the repository root, copy the example to `backend/.env` on first setup
and adjust `DATABASE_URL` and `REDIS_URL` for your local services. The
PostgreSQL user must be able to run Prisma's development migrations, including
creating the shadow database.

```bash
cp .env.example backend/.env # first setup only
make install
(cd backend && npm run db:migrate && npm run db:seed)
```

Then run each command in a separate terminal, starting from the repository root:

```bash
# terminal 1
cd backend && npm run dev
# terminal 2
cd frontend && npm run dev
```

<div align="center">

![VoteDine](https://img.shields.io/badge/Next.js-16.4.5-000000?style=for-the-badge&logo=next.js&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5.12.7-000000?style=for-the-badge&logo=fastify&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-24.0.7-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge)](CONTRIBUTING.md)

</div>

## Overview

Group restaurant decisions with real-time voting, live updates, and restaurant discovery. Docker Compose runs Postgres, Redis, the Fastify API, and the Next.js UI.

## Key Features

### Room Management
- **Instant Room Creation**: Generate unique room codes in seconds
- **Guest Support**: Join without registration
- **Room Preferences**: Set cuisine, price range, and location filters
- **Room connection**: Vote and Add become available when the room confirms the join. During reconnects you can still read the totals and edit a restaurant name without submitting it. If the connection stays open but the join fails, use **Retry join** to keep your draft.
- **Persistent Sessions**: Keep rooms active until closed. After the room reports that voting has closed, participants can still read the final totals without voting or adding restaurants. Results include votes and additions already in flight. Reconnecting refreshes those totals without rejoining the closed room.

### Restaurant Discovery
- **Yelp Integration**: Access millions of restaurants with real data
- **Smart Filtering**: Filter by cuisine, price, rating, and location
- **Google Maps**: Visual restaurant locations and directions
- **Search Suggestions**: AI-powered restaurant recommendations

### AI Recommendations
- **VoteDine AI**: Personalized picks tuned to group vibe and budget
- **Preference Learning**: Learns from past votes and cuisines
- **Confidence Scoring**: See why each pick matches the group
- **Pick a restaurant**: Refresh keeps your pick while the restaurant remains in the results. If it drops out or the refresh fails, choose again. Clear returns keyboard focus to the restaurant when its card is visible.

### Voice Commands
- **Hands-Free Control**: Say “Create a new room” to open the creation form, “Find sushi restaurants” to search, “Show analytics” to view analytics, or “Add to calendar” to open the calendar. Room creation and calendar downloads still require confirmation.
- **Live Transcripts**: See recognized commands in real time

### Calendar Integration
- On the Calendar page, choose **Download calendar file (.ics)** under a scheduled or ongoing dinner. Import the file into Google Calendar, Apple Calendar or Outlook.
- The file includes the dinner title, start and end times, and location when available. It is created locally and does not connect or sync an external account.
- The calendar shows cancelled, completed and in-progress dinners with a status label beside the title.

### Analytics Dashboard
- **Voting Insights**: Track top cuisines, active rooms, and vote momentum
- **Trend Lines**: Visualize vote spikes across the week

### Social Sharing
- **Share Links**: Both copy buttons wait for the current clipboard request to finish. If the browser denies access, retry or copy the displayed URL manually.
- **Native Share**: Use device share sheets for faster invites

### Offline & Mobile
- **PWA Ready**: Offline-first support with installable web app
- **Mobile App Scaffold**: React Native structure included for iOS and Android
- **Multi-Language UI**: English, Spanish, and French built in

### Real-Time Voting
- **Live Vote Updates**: See votes appear instantly across all devices
- **Vote Analytics**: Real-time voting statistics and leaderboards
- **Vote History**: Track voting patterns and preferences
- **Anonymous Options**: Vote as guest or authenticated user

### Live Chat
- **Room Chat**: Discuss restaurant options with your group
- **Real-Time Messaging**: Instant message delivery
- **User Identification**: See who's saying what
- **Message History**: Keep chat logs for reference

### Modern Authentication
- **JWT Security**: Secure, stateless authentication
- **Social Login Ready**: Easy integration with OAuth providers
- **Guest Access**: Full functionality without registration
- **Profile Management**: Save preferences and voting history

## Repository Layout

- `frontend/` - Next.js 16 App Router UI
- `backend/` - Fastify 5 API server
- `docker-compose.yml` - Local Postgres, Redis, API, and UI
- `docs/` - Architecture notes and migration references

## What is Implemented

- Room creation and join by 8-character code
- Restaurant search via Yelp (if `YELP_API_KEY` is set) with database fallback
- Real-time voting updates over Socket.io
- Analytics dashboard backed by database aggregates
- Recommendation endpoint with rule-based ranking
- Calendar events stored in database
- Swagger/OpenAPI docs at `http://localhost:3001/docs`

## Security Features

- **Rate Limiting**: 100 requests per minute per IP
- **Security Headers**: 
  - X-Frame-Options: DENY (clickjacking protection)
  - Content-Security-Policy: frame-ancestors 'none'
  - X-Content-Type-Options: nosniff
  - X-XSS-Protection: 1; mode=block
  - Referrer-Policy: strict-origin-when-cross-origin
  - Permissions-Policy: geolocation=(), microphone=(), camera=()
  - Strict-Transport-Security (HSTS) in production
- **Environment Validation**: Zod schema validation at startup
- **Error Handling**: Comprehensive error handler with Zod, JWT, rate limit, and Prisma error support
- **Request Logging**: Automatic logging with slow request detection (>1s)
- **Health Check**: Database connectivity status

## GitHub Pages demo

The workflow `.github/workflows/github-pages.yml` exports the frontend with `GITHUB_PAGES=true` and `NEXT_PUBLIC_DEMO_MODE=true`. It does **not** inject `JWT_SECRET`, `YELP_API_KEY`, database URLs, or other backend secrets.

Local static export:

```bash
cd frontend
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/VoteDine NEXT_PUBLIC_DEMO_MODE=true npm run build
```

Output is in `frontend/out`.

## Environment Variables

See `.env.example` for the full list. Common variables:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/votedine?schema=public
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-super-secret-jwt-key-change-in-production
YELP_API_KEY=your-yelp-api-key
GOOGLE_MAPS_API_KEY=your-google-maps-api-key
PORT=3001
HOST=0.0.0.0
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

## Useful Scripts

Root (from `package.json`):

```bash
npm run dev            # docker-compose up -d
npm run dev:local      # run backend/frontend locally
npm run build          # build backend + frontend
npm run lint           # lint both apps
npm run type-check     # typecheck both apps
npm run test           # run backend + frontend tests
npm run test:e2e       # run Playwright (config needed)
```

Makefile helpers:

```bash
make dev
make dev-local
make db-up
make db-migrate
make test
```

## API Overview

The API is mounted under `/api` and documented in Swagger at `/docs`. Key routes include:

- `POST /api/users/register`
- `POST /api/users/login`
- `GET /api/rooms/:code`
- `POST /api/rooms`
- `GET /api/restaurants/search` accepts up to 100 Unicode code points in `term` after trimming surrounding whitespace. The search form keeps longer terms editable without navigating. In each result, `location.address1` and `location.city` are optional. Missing address parts are omitted, so a result without an address has `location: {}` even when the search area is Philadelphia.
- `POST /api/votes`
- `GET /api/votes/leaderboard`
- `GET /api/analytics/overview`
- `GET /api/analytics/cuisines`
- `GET /api/recommendations` accepts dietary preferences for compatibility. Restaurant records lack verified dietary information, so tags are empty and dietary preferences do not affect ranking.
- `GET /api/calendar/events` accepts `limit` and `offset`. **Show more events** sends the last displayed page boundary as `afterStart` and `afterId` together. These take precedence over the offset so earlier dinners ending between requests do not skip the next dinner.
- `POST /api/calendar/events` accepts `startTime` and `endTime` with a UTC designator (`Z`) or a numeric offset such as `+05:30`. The end must be later than the start after both are converted to UTC.

If a calendar page contains an incomplete event, a nonexistent date or a time without a zone (Z or numeric offset), the Calendar view keeps earlier pages visible. Choose **Retry** to request the same page again. The same retry is available if an update to a displayed dinner ends at or before its start. Its previous details and download are preserved. Events without a location are supported.

The leaderboard and analytics overview rank restaurants by total votes, with lower restaurant IDs first for ties. The cuisine list ranks by restaurant count, then by cuisine name in ascending database order. Both tie rules apply before the result limit.

Socket.io events are handled in `backend/src/socket/handlers.ts`.

## Notes

- The frontend uses Next.js 16 with Tailwind CSS 3 and Radix UI primitives.
- Docker builds use Next.js standalone output (`output: 'standalone'`).
- Rate limiting is configured at 100 requests per minute per IP.
- All errors are logged with request context (method, URL, IP, user-agent).
- Slow requests (>1s) trigger warning logs.

## Contributing

1) Create a feature branch
2) Make your changes
3) Run `make lint` and `make test`
4) Open a pull request

---

<!-- codex:project-diagram:start -->

## Project Diagram

```mermaid
flowchart LR
    A["Browser"] --> B["Frontend"]
    B --> C["Backend / API"]
    C --> D["Data / Services"]
    B -. feedback .-> A
```

_Main application path from user interface through backend services._

<!-- codex:project-diagram:end -->

[Repository guide](REPOSITORY_GUIDE.md) · [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md)
