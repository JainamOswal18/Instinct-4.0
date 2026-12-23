# EaaS Nexus

Solar, battery, cooling and EV charging as a monthly subscription. The company owns, fits and looks after the equipment. The customer pays one fee.

Built by Team Twisted Minds for INSTINCT 4.0.

## How it works

1. A customer enters their home and electricity bill, and gets an estimate.
2. They add photos and pick a visit time.
3. An engineer measures the site on a phone, with or without signal.
4. Operations prices the plan from real item costs and sets the lock-in.
5. The customer reviews, signs and pays the first month.
6. The engineer installs, tests and switches on.
7. The customer sees live energy, bills, visits and requests. Faults open a request by themselves.

## What is in here

| Folder | What it holds |
|---|---|
| `apps/web` | Website, sign-up, customer account and operations (Next.js) |
| `apps/mobile` | Phone app for customers and engineers (Expo) |
| `apps/api` | API and database (Express, Postgres) |
| `packages/pricing` | Pricing, tariff, monthly settlement and the simulated meter |
| `packages/contract` | Roles, journey steps and request shapes shared by everything |
| `e2e` | Browser run of the whole journey |
| `Docs` | Product rules, research and plan |

## Run it

You need Node 22.

```sh
npm install
cp apps/api/.env.example apps/api/.env   # set DEMO_PASSWORD
npm run demo:reset                       # one demo home at every step
npm run api                              # http://localhost:4000
npm run web                              # http://localhost:3000
npm start -w @eaas/mobile                # opens in Expo
```

With `DATABASE_URL` empty, the API uses a database file on your computer, so the demo works without internet. Stop the API before resetting the demo data.

On a phone, the app looks for the API on the computer running Expo. Set `EXPO_PUBLIC_API_URL` to use another address.

## Deploy it

From the repo root, run `vercel deploy --prod --regions bom1`. The project's root directory is `apps/web`, and the site serves the API too. Mumbai keeps it next to the database. Set `DATABASE_URL`, and `GEMINI_API_KEY` for the advisor and bill reading.

Create the tables and demo data once by running `npm run demo:reset` with `DATABASE_URL` set. Point the phone app at the site with `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL`.

## Check it

```sh
npm test               # pricing, journey rules, API
npm run typecheck
npm run test:journey   # needs the API, the website and Chrome
```

## What is simulated

Smart meter readings, payments, and the link to the electricity company. The app labels the meter and payments as simulated. Item costs are assumptions, see `Docs/PROVIDER_RESEARCH.md`.

Prices always come from fixed, tested formulas. Gemini reads uploaded bills and answers questions. It never sets a price.
