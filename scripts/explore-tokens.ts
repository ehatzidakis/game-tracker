// Tokens for the request files in explore/ (VS Code's REST Client): run `npm run explore:tokens`.
// Reads the keys in the root .env and writes explore/.env (git-ignored), which the .http files
// read with {{$dotenv …}}: a Twitch token for IGDB (lasts about two months), a PlayStation token
// from the spare account's NPSSO (lasts an hour: run it again when PlayStation answers 401), and
// the OpenCritic (RapidAPI) key. REST Client only reads a .env beside the .http file, hence the copy.
import { writeFileSync } from 'node:fs';
import { exchangeAccessCodeForAuthTokens, exchangeNpssoForAccessCode } from 'psn-api';

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from .env`);
  return value;
};

async function twitchToken(): Promise<string> {
  const params = new URLSearchParams({
    client_id: env('TWITCH_CLIENT_ID'),
    client_secret: env('TWITCH_CLIENT_SECRET'),
    grant_type: 'client_credentials',
  });
  const res = await fetch(`https://id.twitch.tv/oauth2/token?${params}`, { method: 'POST' });
  if (!res.ok) throw new Error(`Twitch token failed with ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function psnToken(): Promise<string> {
  const code = await exchangeNpssoForAccessCode(env('PSN_NPSSO'));
  return (await exchangeAccessCodeForAuthTokens(code)).accessToken;
}

const [twitch, psn] = await Promise.all([
  twitchToken(),
  psnToken().catch((error: Error) => {
    console.warn(`PlayStation: ${error.message} (the NPSSO may need replacing: see PLAN.md)`);
    return '';
  }),
]);

writeFileSync(
  'explore/.env',
  [
    `TWITCH_CLIENT_ID=${env('TWITCH_CLIENT_ID')}`,
    `TWITCH_TOKEN=${twitch}`,
    `PSN_TOKEN=${psn}`,
    `RAPIDAPI_KEY=${process.env['RAPIDAPI_KEY'] ?? ''}`,
    '',
  ].join('\n'),
);
console.log(
  `explore/.env written: IGDB ready${psn ? ', PlayStation ready (for an hour)' : ''}` +
    `${process.env['RAPIDAPI_KEY'] ? ', OpenCritic ready' : ''}.`,
);
