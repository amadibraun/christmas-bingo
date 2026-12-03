# Christmas Bingo (live)

Live bingo for the team meeting. Players join on their phones, the host runs it from an admin screen, and a big screen shows the calls.

- Players: `https://<you>.github.io/christmas-bingo/`
- Big screen (projector or Teams share): add `#screen`
- Host admin: add `#admin`

## One-time setup

1. **Firebase**: create a project at console.firebase.google.com.
   - Build > Authentication > Get started > Sign-in method > **Anonymous** > Enable.
   - Build > Realtime Database > Create database (any location).
   - Realtime Database > **Rules** tab: paste the contents of `database.rules.json` and Publish.
   - Project settings > Your apps > Web (`</>`) > register the app, then copy the `firebaseConfig` values into `config.js`.
2. **GitHub Pages**: push these files to the repo, then Settings > Pages > Deploy from branch `main` / root.
3. Open `#admin` straight away and enter a passphrase (8+ characters). **The first passphrase entered becomes the passphrase.**

## Running the game

1. Put `#screen` on the projector. Players scan the QR, read the instructions, enter their name and wait.
2. In admin, pick the shape and prize, then **Start game**. Everyone's card appears.
3. **Call next** (or Space, or auto-call). Calls are random: a letter plus a square.
4. Players hit BINGO when they match the shape. The win is checked against the real calls and shows on the big screen.
5. **Next round** keeps everyone's card and clears the calls. **New game** deals new cards.

Square edits apply on the next **Start game**. Without a Firebase config the app runs in single-browser test mode (`?mock`).
