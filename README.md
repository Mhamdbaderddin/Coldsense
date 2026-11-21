# ColdSense

Web dashboard for ColdSense, built with React and Firebase.

The mobile app and hardware are o wned by the rest of the team. This folder is the website (`web/`) and the small cloud service that creates staff and drivers (`functions/`). The real sensor is added later. Until then, Practice sensor writes the same kind of reading the device will send.

## Run the web app

Two programs must be running. The first is the practice database. The second is the website.

```text
cd web
npm.cmd install
npm.cmd run emulators
```

Leave that window open. In a second window:

```text
cd web
npm.cmd run dev
```

Open http://localhost:5173

The practice database also has a page at http://localhost:4000 where you can see saved accounts.

The owner adds locations, food, and people. A saved food can be removed from a place. Warehouse staff and drivers log in on the same page and only see their places. Ali sees the truck. Sam sees the warehouse. Practice sensor can send a normal, slightly warm, too-hot, or too-dry reading. It shows OK, Minor, Critical, or No food before the reading is saved. A reading inside the saved range stays quiet. A reading a little outside it, but inside the food's safe limit, is Minor. A reading past the safe limit is Critical. The safe limit is shown on Food, Chart, and Practice sensor. Food also shows the latest result for that place and why. Home shows a short count, then the latest reading for each place, including the food quantity, light, whether it came from Practice sensor or a real sensor, and why that reading is OK, Minor, or Critical. You can focus Home on one place. Chart, Report, and Practice sensor then open on that same place, and Back returns to it. Recent readings use the same reason. Then who is assigned, then the older alerts. Sensor, Chart, and Report on a place open that place already selected. The map loads only when that page is opened. Its popup says why the latest reading looks that way, whether it came from Practice sensor or a real sensor, and it can open the same chart. Chart draws temperature, humidity, and light, and says whether those readings came from Practice sensor or the real sensor. Green, orange, and red dots match the saved range and the safe limit. Light does not create an alert. The map dot is green, orange, or red from that latest reading, and blue when a place has no reading yet. Locations lists the latest result for each place and who is assigned there. On Team, each person shows how their place is doing. Move changes those places without creating a new account. Adding, moving, and removing a person are done by the website. It does not load cloud code for those actions. Move only changes the places on that person's document. Remove deletes the person document. Remove takes a staff member or driver off the team. The owner account cannot be removed. Report can show one place or one result, says why each reading is OK, Minor, or Critical, and the CSV download follows that choice.

A copy of the practice company is kept in `practice-data`. The next time the practice database starts, it loads that copy. Leave the current database window open while you are working. Putting the site on the public internet waits until there is a real Firebase project.

Home links to Alerts and shows how many there are. Each alert says what to check and how much time a simple rule still allows. That time is a rule, not a lab measurement. The website saves the reading. The practice database then writes the alert, and it skips a repeat while the same problem is still open. Chart and Report can show all readings, the last 24 hours, the last 7 days, or a from/to range. The CSV uses that same range. Practice sensor can send the place position, or a short move, and the map follows the saved position. Food types live in the database. The first visit adds dairy, chicken, and vegetables. The owner can add another type. A saved range still has to stay inside that type's safe limit.

## Reading fields

A sensor reading uses these fields:

- `companyId`
- `locationId`
- `temperature`
- `humidity`
- `light`
- `latitude` and `longitude`, when the device knows them
- `outcome`: `ok`, `minor`, `critical`, or `no-food`
- `source`: `practice` from this website, or `device` from a sensor
- `createdAt`

The website only writes `source: practice`. A real device calls `ingestDeviceReading` with a device secret, not a user login. That secret is `COLDSENSE_DEVICE_SECRET` in the cloud function environment. The website never sees it. On this practice database, before that secret is set, the practice value is `practice-device`.

Units are `°C` for temperature, `%` for humidity, and light as the sensor saved it. `createdAt` is the server time. Send a normal reading every 30 to 60 seconds. Send an out-of-range reading right away.

```json
{
  "secret": "practice-device",
  "companyId": "fresh-market",
  "locationId": "the-place-id",
  "temperature": 4.2,
  "humidity": 88,
  "light": 20,
  "latitude": 34.4361,
  "longitude": 35.8497
}
```

The proposal slides differ in four places: the owner is the admin, quantity and light do not raise alerts, one device lives on the place, and an alert can be closed. `DECISIONS.md` has the short reason for each choice.

A second practice company is optional. With the practice database already running, from `web` run:

```text
node scripts/seed-demo.mjs
```

That adds Demo Cold Store. It does not delete Fresh Market, Ali, Sam, or the dairy record. Sign in as `demo-owner@coldsense.test` with the same password as the other practice accounts.

If PowerShell blocks `npm`, use `npm.cmd` as above, or:

```text
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

The Firestore emulator needs Java 21 or newer installed on the computer.
