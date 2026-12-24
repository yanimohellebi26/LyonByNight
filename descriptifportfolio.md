# Lyon Night Guide

## Tagline
Guide to Lyon by day and by night, with an AI assistant, a map and a weekly agenda.

## Description
A full-stack web application for finding what to do in Lyon: bars and clubs, restaurants, museums, sport, parks and events, built on open data (OpenStreetMap, ONLYLYON, SIRENE). Features an AI-powered chatbot for personalized recommendations, an interactive Mapbox map with clustering, advanced filters (kind of place, district, opening hours, terrace, access), and a side-by-side venue comparator. Built with modern web technologies and deployed on Vercel.

## Motivation
Solving a real local need — there's no good single tool for discovering Lyon's nightlife scene. This combines curated data, geospatial search, and AI-powered recommendations into one polished experience.

## Tech Stack
- **Frontend**: Next.js 16, TypeScript, Tailwind CSS v4, shadcn/ui, Framer Motion
- **Backend**: Vercel AI SDK, LangChain.js, Cheerio (scraping)
- **Database**: Supabase (PostgreSQL + PostGIS + pgvector)
- **AI/ML**: OpenAI GPT-4o, RAG pipeline
- **Maps**: Mapbox GL JS
- **Data**: OpenStreetMap, ONLYLYON Tourisme, SIRENE
- **Media**: Cloudinary
- **DevOps**: Vercel, i18n (FR/EN)

## Key Features
- Interactive Mapbox map with clustering, dark mode, and geolocation
- RAG-powered AI chatbot for personalized nightlife recommendations
- Advanced filters (kind of place, district, distance, opening hours, terrace, wheelchair access)
- Side-by-side venue comparator (up to 4 venues)
- Event scraping and agenda display
- Internationalization (French/English) and PWA-ready

## Skills Demonstrated
- Full-stack Next.js development with App Router
- Geospatial queries with PostGIS
- RAG pipeline design and implementation
- Third-party API integration (Mapbox, Google Places)
- PWA architecture and i18n

## Category
`Full-Stack` · `Web App` · `AI` · `Geospatial` · `PWA`

## Status
In Progress

## Complexity
⭐⭐⭐⭐⭐ Advanced

## Links
- GitHub: https://github.com/yanimohellebi26/bars_lyon
