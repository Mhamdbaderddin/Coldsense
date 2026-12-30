# ColdSense

Web dashboard for ColdSense, built with React and Supabase. It watches the temperature, humidity, and light around stored food, and shows an alert when a place leaves its safe range.

This repository holds the website (`web/`) and one server function, the AI assistant, in `supabase/functions/coldsense-ai`. The database, the access rules, the other server functions, the mobile app, and the ESP32 firmware are in the team repository, [ColdSense_prj](https://github.com/jorgebigbosshero/ColdSense_prj). All of them use the same Supabase project.

## Run the website

You need Node.js 22 or newer and a Supabase project set up from `supabase/README.md` in ColdSense_prj.

Copy `web/.env.example` to `web/.env.local` and fill in the two values from Supabase, under Settings, API:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Use the anon key only. The `service_role` key skips every access rule, so it must never be in the website.

Then:

```text
cd web
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173

| Command | What it does |
|---|---|
| `npm.cmd run dev` | Runs the website on this computer |
| `npm.cmd test` | Runs the tests |
| `npm.cmd run lint` | Checks the code style |
| `npm.cmd run build` | Checks the types and builds the site into `web/dist` |

## Who sees what

- **Owner:** adds places, food, and people, and sees the whole company.
- **Warehouse staff and drivers:** log in on the same page and see only the places they were given. A driver has one truck.

## Pages

- **Home:** every place on one temperature scale, with its saved range, its safe limit, and the latest reading. Below it are the open alerts and an AI summary of the last 24 hours.
- **Alerts:** what went wrong, what to check, and how much time is left. The owner can close an alert, and anyone can ask the AI to explain one.
- **Map and Trucks:** where the places are. A dot is green, orange, or red from the latest reading, and blue when there is none.
- **Charts and Report:** past readings by place and date. Report prints, or downloads a CSV with the same choices.
- **Places, Food, and Team:** what is watched, what is stored and in which range, and who can see it. Owner only.
- **Practice sensor:** sends a test reading without the hardware. Owner only.
- **Ask ColdSense:** answers questions about your places in plain words.

## How a reading is judged

- **OK:** inside the saved range.
- **Minor:** outside the saved range, but inside the food's safe limit.
- **Critical:** past the safe limit.
- **No food:** nothing is stored at that place.

When a place holds more than one food, the worst result wins. Light is saved, but this website does not judge it.

## Readings

A real sensor signs in with its own device login and calls the database function `device_ingest`. Practice sensor calls `simulate_location_reading` instead. The database saves that reading on a separate practice device and marks it as simulated, so it can never be mistaken for a real sensor or change a real sensor's password. Both paths end in the same alert trigger.

## Switch on the AI

The assistant is one server function, `supabase/functions/coldsense-ai`. It calls a DeepSeek model through [OpenRouter](https://openrouter.ai). Until it is set up, the website says that the assistant is not switched on, and everything else works.

Someone with access to the Supabase project does this once:

1. In Supabase, open Edge Functions, Secrets, and add `OPENROUTER_API_KEY`. Never put the key in `web/`, in a file, or in a commit: everything in `web/` can be read in the browser.
2. From this folder, run `npx supabase login`, then `npx supabase functions deploy coldsense-ai --project-ref your-project-ref`.

The model is `deepseek/deepseek-v4.1-flash`. To use another one, add the secret `OPENROUTER_MODEL`.

## Put it online

`.github/workflows/deploy-web.yml` publishes the site to GitHub Pages on each push to `main`. It needs:

1. The repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Settings, Pages, Source set to GitHub Actions.
3. The site's address in Supabase, under Authentication, URL Configuration. Set it as the Site URL and add it to Redirect URLs with `**` at the end, for example `https://mhamdbaderddin.github.io/Coldsense/**`. Password reset and confirm emails need both; without them the links open `localhost`.

`DECISIONS.md` has the short reason for each design choice.
