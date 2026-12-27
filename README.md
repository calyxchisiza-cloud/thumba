# Thumba

An Android app that shows all your money in one place, asks what each payment was for, and turns plans you cannot afford yet into goals. Made for Malawi: Airtel Money, TNM Mpamba and the banks.

It needs Android 10 or newer. It goes online for one thing only: `Mailbox.kt` reads bank emails from Gmail when the owner connects it. Nothing is uploaded. Reading SMS is native code, so Expo Go cannot run it.

## How it works

- `modules/thumba-money` (Kotlin) reads messages, stores everything on the phone and shows notifications.
- `src/lib/money.ts` holds all the sums by fixed rules: the same messages always give the same answer. Amounts are whole tambala.
- `src/app` holds the screens.

| Money comes in from | How |
| --- | --- |
| SMS | Reads the inbox, then each new message. Ordinary phone numbers are ignored, because scammers send fake payment messages |
| Bank apps and new emails | Optional notification access. An email alert only works if the notification shows the amount |
| Gmail | Optional. Read-only IMAP with a Google app password, kept encrypted with a key from Android's key store. Fetches only emails from the addresses in `Provider.emails` |
| Any other text | Select the text, then "Add to Thumba" |
| By hand | The Add button |

A balance is the newest one a message or the owner stated, plus everything after it. The newest wins.

## Adding or fixing a message style

`Reader.kt` reads the messages and `Providers` lists sender names. Airtel Money, Mpamba, National Bank (SMS from 626626 and email), FDH and Kutchova were checked against real messages in December 2026; the other banks are still guesses. National Bank sends a payment and its fee as two debits with one reference, so `Store.joinFee` puts them together. Airtime from someone else is not money and is ignored. After changing the rules, raise `Reader.VERSION` so saved messages are read again. Put each real wording (with private details changed) in `ReaderTest.kt` first, then fix the reader until it passes.

## Checks

```sh
npm test            # the sums
npm run typecheck
npm run lint
```

## Not built yet

- "Sign in with Google" for Gmail in place of an app password, before a public release. It needs a Google Cloud project and Google's review.
- PDF statements.
- Google Play needs an approved SMS declaration, a privacy policy, and a proper signing key.

On Windows, build from a short folder with no spaces, or the C++ step fails. `package.json` leaves gesture-handler, reanimated and worklets out of the Android app because no screen uses them.

## License

All rights reserved. See [LICENSE](LICENSE).

Found a security problem? Report it privately from this repository's Security tab.
