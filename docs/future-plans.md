# Future plans

Ideas agreed for later. Nothing here is built yet.

## School management, students and parents (coming weeks)

Mindspark grows from a student app into a school management app.

- Students, parents and schools can each sign up.
- A parent account can link several children in different levels: JSS, SSS and university.
- Each child keeps their own profile and progress, and the parent sees all of them.

The two features below are the first steps toward this.

## Printable progress report

A one-page report per student, printable or saved as PDF:

- mastery by subject;
- predicted UTME score range, for SS2 and SS3;
- weak topics to work on next;
- time studied and streak.

Parents and schools value a paper report. Later the same report becomes the parent view: one report per linked child.

## Classroom mode

A teacher sets a test on a laptop:

- subject and topics;
- number of questions;
- time limit.

Students take it on their own profiles. The teacher then sees the class results (scores, the questions most students got wrong, and who needs help) and can print them.

This is the smallest real step toward school management. It brings in the ideas of a teacher, a class and an assignment, which the school app will need.

## Not planned yet

- **Hosting online.** Mindspark runs offline on laptops for now. Real authentication and a database (Clerk, Postgres via Drizzle and Neon) wait until it is hosted; see `CLAUDE.md`, "Auth and persistence".
- **Set novel pack.** It stays marked `checkedAgainstBook: false` until a person checks it against a copy of the book.
