# Decisions

These are the short reasons behind the current website. The database, access rules, and server functions named here are in `supabase/` in [ColdSense_prj](https://github.com/jorgebigbosshero/ColdSense_prj).

## Supabase as the backend

The website began on Firebase and moved to Supabase. The website, the mobile app, and the sensor now share one database and one set of access rules. The data is also relational: a company has places, a place has devices and food, and a device has readings and alerts. Supabase runs PostgreSQL, so those links are real foreign keys.

## The database decides who sees what

The website talks to the database directly, so hiding a button is not security. Row Level Security is on for the tables, and the database checks each row against the signed-in person. The website filters as well, but only to keep the screens tidy.

## Rule-based severity

The website does not guess. Inside the saved range is OK. Outside the saved range and still inside the safe limit is Minor. Past the safe limit is Critical. The worst food at that place wins.

## The saved range and the safe limit are separate

The owner chooses the range the food should stay in. The safe limit comes from the food type. A saved range cannot go outside the safe limit, so a typing mistake cannot make unsafe food look fine.

## The owner is the admin

There is no separate admin role. The person who creates the company can add places, food, and staff. Staff and drivers only see the places they were given.

## Practice sensor uses the real path

Practice sensor signs in as the place's device and calls the same function as the ESP32. A demo without hardware therefore still tests the login, the saving, and the alert.

## Defense answers

**How does a reading become an alert?** The sender compares the reading with the range and sends a level: 0, 1, or 2. For a practice reading, the sender is the website. Saving the reading starts a database trigger, `process_reading`. Level 0 creates no alert. Level 1 creates a Minor alert and level 2 a Critical one. The website never writes to the alerts table.

**Why does the device judge the reading, and not the database?** The device has to sound its own alarm even when the internet is down. The cost is that the database trusts the level it receives. Only a signed-in device can send one, and only for itself.

**Why don't repeated readings fill the alert list?** The database remembers one open problem of each kind for each device. More bad readings update that alert. If Minor becomes Critical, the same alert is raised.

**How does an alert close?** The next normal reading from that device marks it resolved, and the website shows it as Closed. This website has no button to close one by hand.

**How is a driver kept out of another truck?** `location_assignments` lists the places each person was given. The rules in `003_rls.sql` return a place, and its devices, readings, and alerts, only when it is on that list. A driver who changes the website's code still gets nothing back for another truck.

**What keeps two companies apart?** Every place and device has an `owner_id`. The rules compare it with the signed-in person, so one owner cannot read another's rows.

**The Supabase key is visible in the browser. Is that a problem?** No. The anon key only says which project to talk to. What a person can read depends on their login and the access rules. The `service_role` key does skip the rules, and it stays on the server.

**Can a driver make themselves an owner?** No. The database lets people change their name, company, and phone, but not `role` or `owner_id`.

**Why does creating staff not sign the owner out?** The website asks a server function, `manage-account`, to create the login. The function checks that the caller is an owner and creates the account on the server, so the owner's own session is never touched.

**What does Remove do?** The same function checks that the person belongs to that owner, then deletes their login. They cannot sign in again.

**Where is the AI?** Not in this website, where the owner types the range. The shared backend has a function, `negotiate-range`, that suggests one. The safe limit still applies to a suggested range.
