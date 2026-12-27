<img src="assets/icon.png" width="96" alt="">

# Thumba

An Android app that shows all your money in one place, asks what each payment was for, and turns plans you cannot afford yet into goals. Made for Malawi: Airtel Money, TNM Mpamba and the banks.

It needs Android 10 or newer. It goes online for one thing only: `Mailbox.kt` reads bank emails from Gmail when the owner connects it. Nothing is uploaded. Reading SMS is native code, so Expo Go cannot run it.

## Install it

**[Download Thumba.apk](https://github.com/calyxchisiza-cloud/thumba/releases/latest/download/Thumba.apk)** (about 60 MB, Android 10 or newer)

1. Open this page on your phone and tap the download link.
2. Open the downloaded file. If Android asks, allow your browser to install apps, then go back and tap **Install**.
3. Open Thumba and follow the steps.
4. To add National Bank emails, open Settings > Bank emails in Gmail. This is optional.

This is an early version. Only download Thumba from this page. If somebody sends you the file in a chat, do not install it, because it may have been changed.

### If Android blocks it

Google Play Protect may say **"App blocked to protect your device"**. It does this because Thumba reads SMS, and dishonest apps ask for the same access. You have two choices.

**Use a computer (safest, Play Protect stays on)**

1. On the phone, open Settings > About phone and tap **Build number** seven times. Then turn on **USB debugging** in Developer options.
2. On the computer, download Google's [platform tools](https://developer.android.com/tools/releases/platform-tools) and `Thumba.apk`, and put them in the same folder.
3. Connect the phone with a USB cable, open a terminal in that folder and run `adb install Thumba.apk`. Accept the question on the phone.
4. Turn USB debugging off again.

**Turn Play Protect off for a moment**

1. Open the Play Store, tap your picture, then **Play Protect**, then **Settings**.
2. Turn off **Scan apps with Play Protect**.
3. Install Thumba.
4. **Go back and turn it on again straight away.** It protects you from harmful apps, and Google recommends keeping it on.

> **Stop if somebody on a call or in a chat is telling you to do this.** Scammers use the same steps to put harmful apps on phones.

### If a permission is greyed out

Open Settings > Apps > Thumba, tap the three dots at the top, then **Allow restricted settings**.

### Check the file (optional)

`apksigner verify --print-certs Thumba.apk` must show this SHA-256 certificate:

```
8ec7ad235c9899304983e69f2d8258669c24f88edc6fcdbf1707c450d830fbd5
```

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
