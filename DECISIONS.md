# Decisions

These are the short reasons behind the current website.

## companyId on every record

Every place, food record, reading, alert, and person carries `companyId`. A query has to match the signed-in person's company. That is what stops one market from reading another market's trucks.

## Rule-based severity

The website does not guess. Inside the saved range is OK. Outside the saved range and still inside the safe limit is Minor. Past the safe limit is Critical. The worse food at that place wins. Light and quantity are saved and do not raise alerts.

## The saved range stands in for AI

The owner types the range the food should stay in. That range is the stand-in until a real model exists. The safe limit still comes from the food type, so a typed range cannot sit outside it.

## Firebase instead of a custom server

Auth, the database, and the rules live in Firebase. The practice copy runs on this computer. A custom server would mean another machine to secure and keep running before December.

## The owner is the admin

There is no separate admin role. The person who creates the company can add places, food, and staff. Staff and drivers only see the places they were given.

## Alerts can be closed

An alert starts as `new`. The owner can set it to `closed`, and nothing else on that alert can change. Closing it lets the next real problem create one new alert. Repeats stay quiet while a `new` alert of the same severity is still open.

## Defense answers

**How does a reading become an alert?** The website saves the reading. The practice database then judges it against the food at that place. OK does not write an alert. Minor or Critical writes one alert, unless the same severity is already open for that place.

**How is a driver kept out of another truck?** The driver record lists truck ids. The database rules allow a read only when the place id is in that list and the company matches.

**Why does creating staff not sign the owner out?** The team form opens a second, temporary Firebase app that keeps its login in memory only. That app creates the new person's email and password. The owner's own session then writes the person document (`users/{new id}`). Finally the temporary app signs out and is deleted, so the owner's login is never replaced. If the document cannot be written, the code deletes the new login so no half-made account is left.

**What does Remove do?** Remove deletes the person's document from the browser. A trigger (`onTeamMemberDeleted`) then deletes their login, but only while the functions emulator is running. If it isn't running, the login stays and that email can't be reused.

**What about that login on a real project?** The free Spark plan cannot deploy Cloud Functions. Firebase's pricing page, updated 18 November 2026, says you cannot deploy a new or existing function on Spark. `onTeamMemberDeleted` therefore does not run on a real free project. Removed people keep their logins, and those emails stay locked. The choices are: keep the demo on this computer, where the emulator runs the trigger; deploy that trigger on the Blaze plan, which asks for a billing account and then includes a no-cost monthly allowance before any charge; or delete the leftover login by hand in the Firebase console. This website stays as it is.

**What does companyId protect?** It is the wall between companies. Staff and drivers also need their place id, so they cannot read a place in their own company that they were not given.

**What will the real AI do later?** It will suggest the saved range. The safe limit and the Minor or Critical rule stay. Until that call exists, the owner types the range by hand. That call needs a paid Firebase plan, so it waits.
