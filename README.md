# ColdSense

Web dashboard for ColdSense, built with React and Supabase. It watches the temperature, humidity, and light around stored food, and shows an alert when a place leaves its safe range.

This repository holds the website (`web/`). The database, the access rules, the server functions, the mobile app, and the ESP32 firmware are in the team repository, [ColdSense_prj](https://github.com/jorgebigbosshero/ColdSense_prj). All of them use the same Supabase project.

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

- **Home:** the latest reading for each place, why it is OK, Minor, or Critical, and recent alerts.
- **Locations, Map, and Track:** the places, and where they are. A dot is green, orange, or red from the latest reading, and blue when there is none.
- **Food:** what is stored at a place and the range it should stay in.
- **Alerts:** what went wrong, what to check, and how much time is left.
- **Chart and Report:** past readings by place and date. Report downloads a CSV with the same choices.
- **Team:** adds, moves, and removes people. Owner only.
- **Practice sensor:** sends a test reading without the hardware. Owner only.

## How a reading is judged

- **OK:** inside the saved range.
- **Minor:** outside the saved range, but inside the food's safe limit.
- **Critical:** past the safe limit.
- **No food:** nothing is stored at that place.

When a place holds more than one food, the worst result wins. Light is saved, but this website does not judge it.

## Readings

A sensor signs in with its own device login and calls the database function `device_ingest`. Practice sensor does the same, so a practice reading takes the same path as a real one. These are the fields the website sends:

| Field | Meaning |
|---|---|
| `temperature` | °C |
| `humidity` | % |
| `light_lux` | Light, in lux |
| `alarm_level` | 0 is OK, 1 is Minor, 2 is Critical |
| `recorded_at` | When it was measured |
| `lat`, `lng` | Position, when it is known |

A real device also sends its battery level. The website uses that to tell a real reading from a practice one.

## Put it online

`.github/workflows/deploy-web.yml` publishes the site to GitHub Pages on each push to `main`. It needs:

1. The repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Settings, Pages, Source set to GitHub Actions.
3. The site's address in Supabase, under Authentication, URL Configuration. Password reset emails need it.

`DECISIONS.md` has the short reason for each design choice.
