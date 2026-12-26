import { init, cleanup } from "../firebase/functions/core.mjs";
init(true);
async function sweep() {
  try {
    await cleanup();
  } catch (e) {
    console.error("Emulator cleanup failed", e.code || e.name);
  }
}
await sweep();
setInterval(sweep, 30 * 60 * 1000);
