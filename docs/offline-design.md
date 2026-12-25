# Using Mindspark offline (round 20)

Three ways to study without a good connection, from one codebase:

1. **Saved topics, in the browser.** A student with a phone and little data saves topics once and then reads, practises and
   revises with no connection. Their answers are sent when they are back online.
2. **The school server.** One Windows computer in a school runs all of Mindspark for every phone and laptop on the school's
   own Wi-Fi. No internet is needed.
3. **The Windows package.** One folder on a USB stick that sets up either a student's laptop or a school server. The
   computer needs no Node, no npm and no internet.

**Not in this round:** copying records between a school server and the hosted app. There is no hosted app to copy to yet, so
it could not be tested. It follows hosting (plan §11.5, "Sync").

## 1. Which computer offers what

`MINDSPARK_MODE` is `hosted` (default), `hub` (a school server) or `desktop` (one laptop). `lib/server/mode.ts` is the only
place that reads it. Saved topics are for `hosted` only: on a laptop the app is already on the machine, and browsers allow
the offline worker only over https or on localhost, which a school server's address on the Wi-Fi is not.

## 2. Saved topics

**What is saved.** A *pack* is one topic: its lessons, the questions a device can mark by itself (multiple choice, true or
false, number, short answer) with their answers and explanations, the passages and figures they use, and the revision card.
A typical topic is about 11 KB to download and the largest 240 KB; all of Mathematics is under 1 MB.

**What never works offline:** mock and exam papers, the daily UTME set, class tests, placement checks, the Arena, the tutor
and anything that needs a model. The offline screen says so plainly.

**Answers on the device.** This relaxes "the key never leaves the server", for packs only (plan §11.4). A determined student
can read the keys of topics they saved. It cheats only themselves: practice already shows each answer once it is given, and
the server marks every answer again from its own key before anything counts.

**The server stays in charge.** The device keeps a queue of what happened (`OfflineEvent`), each with a number that only goes
up on that device. `POST /api/v1/offline/sync` applies the events the profile has not seen (`seq` above the device's last)
and stores the new last number in the same write, so sending twice counts once. The browser never says what was right, what
XP was earned or what was unlocked.

**Times.** An event counts for the day it happened, so days studied offline keep the streak. The time is taken from the
device but kept between the last time that device spoke to us and now.

**Whose phone it is.** Everything saved is marked with an owner: a one-way code for the profile, never the profile id itself
(for a guest that id is their key). Logging out sends what is waiting and removes the saved topics. Somebody else logging in
on the same phone never sees or sends the first student's work; unsent answers wait for their owner.

**No page is kept.** The worker never stores a page made for a student. It keeps the app's own files and one empty page,
`/offline`, fetched without cookies. When a page cannot be reached, that page is shown at the same address and fills itself
from the packs on the device.

**Locked topics** can be saved too, with the topic that opens them (`lockedBy`). On the device one opens when a whole-topic
practice there reaches the pass mark. The server decides again when the answers arrive.

## 3. The school server

A normal Mindspark in database mode (PGlite, one folder), started when the computer starts, on the school's network.

- **For the person who looks after it:** a page on that computer with the address and QR code for the wall, how many people
  are using it, when the last safety copy was made and how much room is left.
- **Safety copies** are made every night and before every update, kept for 14 days, and can go to a USB stick. A copy that
  has never been restored is not a safety copy: the restore is tested.
- **The school on it** is ready at once: it does not wait for our phone call, because the person who has the computer in
  front of them is the school.

## 4. The Windows package

`npm run package:windows` on our machine makes one folder: the built app, Node itself, the content and one set-up file. The
set-up asks one question (this student's laptop, or a server for the school), copies the app, makes a shortcut or a start-up
task, and keeps whatever was there. Running a newer package over an old one is the update.
