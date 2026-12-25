# Family Bingo

Bingo for a room full of people. The TV has the cage and calls the numbers, and every phone is a card.

One laptop runs the whole game over your own Wi-Fi. Nobody installs an app or makes an account.

![A pull of the lever: the cage spins, a ball drops through the glass pipe and the number appears](docs/pull.gif)

**[Install](#install)** · **[Play](#play)** · **[Rules](#rules)** · **[Shortcuts](#caller-shortcuts)** · **[Problems](#if-something-goes-wrong)** · **[Dev mode](#dev-mode)** · **[Releases](https://github.com/joaovictor3g/family-bingo/releases)**

## What you need

- A laptop with macOS, Windows or Linux. It runs the game, and only it needs anything installed.
- A TV or big screen connected to it. The laptop's own screen works too.
- A phone for each player, with any modern browser.
- One Wi-Fi network that everybody is on. Once the game is installed, it works without internet.

## Install

**1. Install Node 24.** Download the installer from [nodejs.org](https://nodejs.org/dist/latest-v24.x/) (`.pkg` for macOS, `.msi` for Windows), or use a package manager:

| System | Command |
| --- | --- |
| macOS, with [Homebrew](https://brew.sh) | `brew install node@24`, then the `PATH` line it prints at the end |
| Windows | `winget install --id OpenJS.NodeJS.24 -e` |
| macOS or Linux, with [nvm](https://github.com/nvm-sh/nvm) | `nvm install 24` |

Check it with `node -v`, which should print `v24` and something.

**2. Get the game.** With Git:

```sh
git clone https://github.com/joaovictor3g/family-bingo.git
cd family-bingo
```

Without Git, download the "Source code (zip)" of the [latest release](https://github.com/joaovictor3g/family-bingo/releases/latest), unzip it, and open a terminal in that folder.

**3. Install what it uses.** Only needed once:

```sh
npm install
```

**To update later**, run `git pull` and `npm install` again.

## Play

```sh
npm start
```

1. The terminal prints the caller's link. On a Mac it also opens by itself; elsewhere, open it in a browser on the laptop. Put that window on the TV and press <kbd>F</kbd> for full screen.
2. Click the page once, so that the browser allows sound.
3. Everyone scans the QR code on the TV, types a name and gets a random card.
4. Pull the lever, or press <kbd>Space</kbd>.

Keep the terminal open while you play, and press <kbd>Ctrl</kbd>+<kbd>C</kbd> there to stop. The game is saved as you go: if the laptop restarts, run `npm start` again and carry on.

The caller's link has a key in it, so players can't draw numbers. The terminal also prints one for calling from a phone.

## What happens on screen

**A real cage.** 75 balls tumble in 3D. Pull the lever and one drops into the pipe, rolls out and gets called out loud.

**Music that follows the game.** It stays calm in the background, gets tense when someone is one number away, and turns into a party when they win.

**Streaks.** When the last numbers in a row were all on someone's card, their name crosses the screen with the balls that did it, and five in a row gets a parade. The more people play, the longer a streak has to be, so it stays special.

![Ana's card had the last three numbers](docs/streak.png)

**One to go.** The room sees who needs one more and which number it is, circled on the board.

**Lines in every direction.** Rows, columns and both diagonals count. The winning line lights up on the card and shoots across the screen the way it was made.

![Ana wins with a diagonal](docs/win.png)

**Ties are settled on the spot.** The cage fills up again, each tied player pulls the lever from their phone, and the highest ball wins.

![A tie-break of four, with Bia ahead](docs/tie.png)

**On the phones**, tap a number to mark it, or let the phone mark for you. The game checks every BINGO, so nobody wins by mistake.

![Three phones: four in a row, one to go, and a win](docs/phones.png)

## Rules

- Classic 75-ball bingo with 5 × 5 cards and a free centre.
- A round is played for a line first, then goes on to the full card. You can also choose full card only before the first number.
- If several people finish on the same number, there is a tie-break: each draws a ball from a full cage, on their own phone, and the highest wins.
- Whoever joins after the first number waits for the next round, so nobody can shop for a lucky card.
- Up to 60 players.

## Caller shortcuts

| Key | What it does |
| --- | --- |
| <kbd>Space</kbd> or <kbd>↓</kbd> | Pull the lever, or break a tie |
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
- **The address on the TV is wrong.** Set the laptop's address yourself with `BINGO_HOST`, as shown below.
- **"Port 2412 is busy."** The game may already be open in another window. Otherwise choose another port with `PORT`.
- **There is no sound.** Click the page once. Then check <kbd>S</kbd> for all sound and <kbd>M</kbd> for the music.
- **`npm install` or `npm start` fails.** Check that `node -v` says 24.
- **You want to start from zero.** Stop the game and delete `.game.json`. This also makes a new caller's link.

### Settings

| Name | What it does | Normally |
| --- | --- | --- |
| `BINGO_HOST` | The laptop's address in the QR code | found by itself |
| `PORT` | The port the game runs on | `2412` |
| `BINGO_SAVE` | Where the game is saved | `.game.json` |
| `NO_OPEN` | `1` stops it from opening the browser on a Mac | off |

```sh
BINGO_HOST=192.168.0.10 PORT=3000 npm start                      # macOS and Linux
```

```powershell
$env:BINGO_HOST="192.168.0.10"; $env:PORT="3000"; npm start      # Windows PowerShell
```

## How it is made

Plain JavaScript, [three.js](https://threejs.org) for the cage, Tailwind CSS v4, Vite, and a small Node server that pushes every change to the phones with server-sent events.

| Where | What |
| --- | --- |
| `game.js` | The rules, with no network or screen |
| `server.js`, `server/` | The server and the saved game |
| `src/host.js`, `src/player.js` | The TV and the phone |
| `src/cage.js` | The cage, balls, lever and pipe |
| `src/soundtrack.js`, `src/moments.js` | Music, voice, streaks and wins |
| `src/dev.js`, `server/dev.js` | Dev mode |
| `scripts/audio/` | Makes every sound file from scratch |
| `test/` | Tests of the rules and of every dev scene |

### Dev mode

```sh
npm run dev
```

It opens one page with the TV, two phones and a button for every situation: streaks, one to go, each kind of win, ties, the last ball, sleeping phones, lost Wi-Fi and more. A button sets the table and picks the next ball, then the real game plays it out. "Ver todas em sequência" plays them all.

![Dev mode: the TV and two phones on top, all the situations below](docs/dev.png)

Dev mode has its own port (2413), saved game and build, so it never touches a real game. The caller's shortcuts work there too, and real phones can join with the QR code. The situations are listed in `server/scenes.js`.

### Tests and sound

Run the tests with `npm test`. To change the music or the voice, edit `scripts/audio/` and run `sh scripts/audio/build.sh`. It needs `uv` and `ffmpeg`.

There is also a version for Vercel with a Neon database in `api/`. It has never been deployed, so treat it as a starting point.

### Lint and commits

`npm run lint` checks the code with [Biome](https://biomejs.dev). It only lints: the code is laid out by hand, so its formatter is off.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), such as `feat: add room codes` or `fix: keep the music playing`. `npm install` sets up Git hooks that check both on every commit.

### Releases

After a `feat:` or `fix:` commit reaches `main`, [release-please](https://github.com/googleapis/release-please) opens a pull request with the next version and its notes, and keeps it up to date. Merging that pull request tags the version and publishes the release.

## Credits

- The music was written for this game and is played with [GeneralUser GS](https://github.com/mrbumpy409/GeneralUser-GS) by S. Christian Collins.
- The voices are made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).
- The typefaces are [Lilita One](https://fonts.google.com/specimen/Lilita+One) and [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) (SIL Open Font License).

The code is under the [MIT license](LICENSE).
