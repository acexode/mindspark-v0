/** Runs one of the server's own jobs (copy, restore, password: scripts/hub.ts) with this computer's settings. */
const path = require("node:path");
const { PROGRAM, settingsOf } = require("./run.cjs");

Object.assign(process.env, settingsOf().env);
process.chdir(path.join(PROGRAM, "app"));
require(path.join(PROGRAM, "app", "hub.cjs"));
