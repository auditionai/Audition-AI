# Audition AI

Audition AI is a React application for AI image, video, and dance-video workflows. It combines a desktop and mobile UI, Supabase authentication/database, Netlify Functions, and Cloudflare Workers/Queues.

Start here before changing the project:

- [Project architecture and AI handoff](docs/PROJECT_ARCHITECTURE.md)
- [Cloudflare worker operations](cloudflare/README.md)
- [Supabase migrations](supabase/migrations/)
- [Environment variable template](.env.example)

## Local development

```bash
npm install
npm run dev
```

Useful checks:

```bash
npm run build
npm run typecheck:functions
npm run test:provider-routing
npm run test:provider-result-url
```

Do not commit `.env`, generated database dumps, `.netlify`, `dist`, or local screenshots. They are ignored by design.
