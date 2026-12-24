# Family Bingo

Bingo for a room full of people. The TV has the cage and calls the numbers, and every phone is a card.

One laptop runs the whole game over your own Wi-Fi. Nobody installs an app or makes an account.

![A pull of the lever: the cage spins, a ball drops through the glass pipe and the number appears](docs/pull.gif)

## Play tonight

You need [Node 24](https://nodejs.org) on the laptop.

```sh
git clone https://github.com/joaovictor3g/family-bingo.git
cd family-bingo
npm install
npm start
```

1. The terminal prints the caller's link. On a Mac it also opens by itself. Put that window on the TV and press <kbd>F</kbd> for full screen.
2. Everyone scans the QR code on the TV, types a name and gets a random card. Phones must be on the same Wi-Fi as the laptop.
3. Click the page once so the browser allows sound, then pull the lever.

The caller's link has a key in it, so players can't draw numbers. The game is saved as you go: if the laptop restarts, run `npm start` again and carry on.

## What happens on screen

**A real cage.** 75 balls tumble in 3D. Pull the lever and one drops into the pipe, rolls out and gets called out loud.

**Music that follows the game.** It stays calm in the background, gets tense when someone is one number away, and turns into a party when they win.

**Streaks.** When the last two, three or more numbers in a row were all on someone's card, their name crosses the screen and the balls hop.

![Ana's card had the last three numbers](docs/streak.png)

**Lines in every direction.** Rows, columns and both diagonals count. The winning line lights up on the card and shoots across the screen the way it was made.

![Ana wins with a diagonal](docs/win.png)

**On the phones**, tap a number to mark it, or let the phone mark for you. The game checks every BINGO, so nobody wins by mistake.

![Three phones: four in a row, one to go, and a finished diagonal](docs/phones.png)

## Rules

- Classic 75-ball bingo with 5 × 5 cards and a free centre.
- A round is played for a line first, then goes on to the full card. You can also choose full card only before the first number.
- If two people finish on the same number, both can win.
- Up to 60 players.

## Caller shortcuts

| Key | What it does |
| --- | --- |
| <kbd>Space</kbd> or <kbd>↓</kbd> | Pull the lever |
| <kbd>R</kbd> | Say the number again |
| <kbd>C</kbd> | Keep going after a win |
| <kbd>N</kbd> | New round, with new cards |
| <kbd>1</kbd> <kbd>2</kbd> | Before starting: line first, or full card only |
| <kbd>S</kbd> | All sound on or off |
| <kbd>M</kbd> | Music on or off |
| <kbd>F</kbd> | Full screen |
| <kbd>?</kbd> | Show this list |

A presentation clicker works too: its "next" button pulls the lever.

The game speaks Brazilian Portuguese by default. Switch to English at the bottom of any screen.

## If something goes wrong

- **A phone can't open the page.** Check that it is on the same Wi-Fi, not on mobile data or a guest network. Also check that the laptop's firewall allows Node.
- **The address on the TV is wrong.** Start with the right one: `BINGO_HOST=192.168.0.10 npm start`
- **Port 2412 is busy.** The game may already be open in another window. To use another port: `PORT=3000 npm start`
- **You want to start from zero.** Stop the game and delete `.game.json`. This also makes a new caller's link.

## How it is made

Plain JavaScript, [three.js](https://threejs.org) for the cage, Tailwind CSS v4, Vite, and a small Node server that pushes every change to the phones with server-sent events.

| Where | What |
| --- | --- |
| `game.js` | The rules, with no network or screen |
| `server.js`, `server/` | The server and the saved game |
| `src/host.js`, `src/player.js` | The TV and the phone |
| `src/cage.js` | The cage, balls, lever and pipe |
| `src/soundtrack.js`, `src/moments.js` | Music, voice, streaks and wins |
| `scripts/audio/` | Makes every sound file from scratch |

Run the tests with `npm test`. To change the music or the voice, edit `scripts/audio/` and run `sh scripts/audio/build.sh`. It needs `uv` and `ffmpeg`.

There is also a version for Vercel with a Neon database in `api/`. It has never been deployed, so treat it as a starting point.

## Credits

- The music was written for this game and is played with [GeneralUser GS](https://github.com/mrbumpy409/GeneralUser-GS) by S. Christian Collins.
- The voices are made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).
- The typeface is [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) (SIL Open Font License).

The code is under the [MIT license](LICENSE).
