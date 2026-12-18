# Exploring the APIs

Ready-made requests to see everything IGDB, PlayStation and OpenCritic return, not just the
fields the app uses. They run in VS Code with the **REST Client** extension (humao.rest-client).

1. Run `npm run explore:tokens`. It writes `explore/.env` (git-ignored) from the root `.env`:
   a Twitch token for IGDB (about two months), a PlayStation token (one hour) and the OpenCritic
   key. Run it again when a request answers 401.
2. Open a `.http` file and click **Send Request** above a request. The answer opens beside it.
3. Change the variables at the top of a file (`@game = …`) to look at something else.

| File               | What's in it                                                                                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `igdb.http`        | Games, time to beat, store ids, characters, popularity, companies, events, releases; not used yet: editions, console models, regional titles, languages, alternative names, webhooks                               |
| `playstation.http` | Your profile, trophy level, trophy lists, played games and playtime, a game's trophies; not used yet: online status, friends, account search, and (logged-in account only) recently played, bought games, consoles |
| `opencritic.http`  | A game in full, search, reviews, popular, upcoming, Hall of Fame                                                                                                                                                   |

Limits: OpenCritic's free plan is 200 requests and 25 searches a day, shared with the app.
PlayStation calls use the spare account the app's sync relies on, so go easy.
