# Mindspark on the school's own computer

One Windows computer in the school runs Mindspark for everybody. Students, teachers and the office open it on their phones and computers over the school's Wi-Fi. It needs no internet.

## What you need

**A computer that stays on.** Windows 10 or 11, plugged in, somewhere locked and dry.

- For one class of 60 at a time: four cores, 8 GB of memory, an SSD with 20 GB free.
- For several classes at once: six cores or more and 16 GB of memory.
- An SSD matters more than anything else. An old computer with a hard disk will feel slow.
- A small UPS (backup battery) keeps it going through short power cuts. A laptop has a battery already, but its lid must stay open.

**A Wi-Fi router.** An ordinary home router slows down past about 25 phones. For a class of 60, use two access points or one made for offices or schools. Join the computer to the router with a cable, not over Wi-Fi.

**The Mindspark folder**, on a memory stick.

**A second drive** for safety copies: a memory stick or USB disk of 32 GB or more.

## Setting it up (about 15 minutes)

1. Copy the whole Mindspark folder from the memory stick to the computer. Do not run it from the stick.
2. Double-click **Set up Mindspark**. If Windows says it protected your PC, choose *More info*, then *Run anyway*.
3. Type **2** (a server for the school) and press Enter. When Windows asks whether to allow changes, choose *Yes*.
4. The set-up may say Windows treats your network as public. Open *Settings, Network and internet*, choose your network, and set it to **Private**. Until you do, phones can't reach the computer.
5. The browser opens. Type the school's name and your own, and choose your password. You are now the school's first administrator.
6. Open **Server** in the menu. The address for students is there in large type, such as `http://192.168.1.20`.
7. Try it on a phone that is on the school's Wi-Fi: point its camera at the square code.
8. Choose **Print a sheet for the wall**, and put one in each classroom.
9. Plug in the second drive and choose it on the same page. Each night's safety copy then goes there too.

**Keep the address the same.** Routers sometimes give a computer a new address after a power cut. In the router's own settings, look for *address reservation* or *DHCP reservation*, and reserve the address for this computer. If the address does change, the Server page shows the new one: print new sheets.

## Every day

There is nothing to do. Mindspark starts with the computer, before anybody logs in. If the power goes, turn the computer back on and wait two minutes.

Look at the Server page once a week. It says if a safety copy is late or the disk is getting full.

## Safety copies

Mindspark makes a copy of everybody's work at 2 in the morning. If the computer was off, it makes one soon after it is next turned on. Copies are kept for 14 days.

A safety copy holds children's names, marks and work. Keep the drive locked away, and set a password for copies on the Server page. Write that password down somewhere safe: without it nobody can open them, and neither can we.

**To put one back:** on the server computer, open the Start menu, choose *Mindspark*, then *Put back a safety copy*, and follow the questions. Everything done after that copy goes. What was there before is kept in a folder of its own, in case you chose the wrong day.

**If the computer breaks:** set Mindspark up on another one, then put back a copy from the second drive. Everybody logs in with the same password as before.

## Bringing it up to date

Copy the new Mindspark folder to the computer and double-click **Set up Mindspark**. It makes a safety copy first and keeps everybody's work. If the new version does not start, it puts the old one back. Do it after school: Mindspark stops for a few minutes.

## When something goes wrong

| What you see | What to do |
|---|---|
| Phones say the page can't be reached | Is the phone on the school's Wi-Fi? Turn off its mobile data. Is the address the one on the Server page now? Is the network set to *Private* (step 4)? |
| It works on the computer but on no phone | Some routers keep phones apart. Turn off *AP isolation*, *client isolation* or *guest mode* in the router's settings. |
| The phone says "Not secure" | That is expected. The page stays inside the school and does not cross the internet. |
| It is slow when a whole class starts | Usually the Wi-Fi. Move half the class to another access point, or let them log in a row at a time. |
| Nothing opens on the computer either | Start menu, *Mindspark*, *Stop or start Mindspark*. If that does not help, restart the computer. |
| A teacher or administrator forgot their password | On the server computer: Start menu, *Mindspark*, *New password for a member of staff*. |
| A student forgot theirs | A teacher or administrator gives them a new one from the student's page. |
| The disk is full | Delete files that are not Mindspark's. Never delete anything in `C:\ProgramData\Mindspark`. |
| It still does not work | Send us the files in `C:\ProgramData\Mindspark\logs`. |

## The AI tutor

Without internet, the tutor answers from the lessons, and everything else works as usual. If the computer has internet and the school has a key for an online model, add it as `OPENAI_API_KEY=...` in `C:\ProgramData\Mindspark\settings.env` (open it as an administrator), then stop and start Mindspark. Only this computer needs the internet, not the phones.

## One student's laptop

Use the same folder and type **1**. Mindspark opens from its picture on the desktop and needs no internet. If the laptop had an earlier Mindspark, the student's progress is kept.
