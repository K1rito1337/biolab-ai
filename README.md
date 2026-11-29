# BioLab AI

BioLab AI is a Next.js workspace for recording laboratory experiments, reviewing results, importing/exporting CSV files, and exploring experiment data.

## Requirements

- Node.js 20.9 or newer
- npm
- A Neon/PostgreSQL database
- A Gemini API key for AI Assistant features

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local environment file:

   ```bash
   cp .env.example .env.local
   ```

3. Add your own values to `.env.local`:

   ```env
   DATABASE_URL=your_neon_postgres_connection_string
   GEMINI_API_KEY=your_gemini_api_key
   AUTH_SECRET=generate_a_random_secret_at_least_32_characters
   ```

   Generate a strong session secret with `openssl rand -base64 48`.
   Users can register with a name, email, and password. Passwords are stored
   using scrypt hashes; sessions use a signed HTTP-only cookie. Keep `.env.local` private.

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open http://localhost:3000.

## Available scripts

- `npm run dev` — start the development server
- `npm run lint` — run ESLint
- `npm run build` — create a production build
- `npm run start` — start the production server

## Project structure

```text
app/
  api/                   # Existing API routes for experiments, analysis and chat
  components/             # Dashboard, experiment, report and analysis UI
  hooks/                  # Reusable experiment analytics
  lib/                    # Database helpers, parsing and regression algorithms
  types/                  # Shared TypeScript types
  page.tsx                # Workspace composition and application state
  layout.tsx
  globals.css
```

## Regression Analysis

The Regression Analysis panel supports:

- Automatic model selection using deterministic k-fold cross-validation
- Linear regression
- Polynomial regression (degree 2)
- Multiple linear regression
- Ridge regression
- Lasso regression
- Exponential regression

The user can select a numeric Y target (the saved experiment result or a numeric custom parameter), choose the input parameter(s), and filter by experiment category. The panel reports R², RMSE and MAE and allows exploratory predictions. Models require enough compatible completed measurements; exponential regression requires positive target values.

Predictions are estimates from saved observations, not experimental measurements or proof of causation. Review model quality and validate conclusions before scientific use.

## Authentication and security

The app supports individual user accounts. Each person registers with a name,
email, and password. Passwords are salted and hashed with scrypt; the signed
session cookie is HTTP-only, SameSite=Lax, and expires after seven days.
Experiments, CSV imports, analysis, and AI Assistant context are scoped to the
authenticated user. The first account created claims any pre-existing
unassigned experiments so the original project data is preserved.

Never commit `.env.local` or share API keys. `.env.example` contains placeholders
only. If a real key or database password was accidentally uploaded or shared,
rotate it with its provider.
