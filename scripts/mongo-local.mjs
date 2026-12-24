// MongoDB lokal khusus development TitikLapak v2.
// Menjalankan replica set 1 node di 127.0.0.1:27017 (Prisma MongoDB
// membutuhkan replica set untuk transaksi), data tersimpan persisten
// di folder .mongo-local (sudah masuk .gitignore).
// Manual:  npm.cmd run db:local   (berhenti dengan Ctrl+C)
// Service: node scripts/mongo-local.mjs --service
//          (dipakai Scheduled Task TitikLapakV2Mongo; Ctrl+C dari
//          terminal lain diabaikan, dan proses keluar dengan kode
//          error bila mongod mati agar Task Scheduler me-restart-nya)
// Database ini terpisah dari database live.
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { appendFileSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serviceMode = process.argv.includes("--service");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = path.join(root, ".mongo-local");
mkdirSync(dbPath, { recursive: true });
const logFile = path.join(dbPath, "server.log");

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  try {
    appendFileSync(logFile, line + "\n");
  } catch {
    // abaikan kegagalan menulis log
  }
}

log(`Menyiapkan MongoDB lokal${serviceMode ? " (mode service)" : ""}...`);
const replSet = await MongoMemoryReplSet.create({
  binary: { version: "7.0.14" },
  replSet: { count: 1, dbName: "titiklapak-v2", storageEngine: "wiredTiger" },
  instanceOpts: [{ port: 27017, dbPath, storageEngine: "wiredTiger" }],
});

log("MongoDB lokal siap di 127.0.0.1:27017 (replica set testset).");
log("Database: titiklapak-v2 · Data: .mongo-local");
if (!serviceMode) {
  console.log(
    "Biarkan terminal ini terbuka, lalu jalankan npm.cmd run dev di terminal lain."
  );
  console.log("Tekan Ctrl+C untuk berhenti.");
}

let stopping = false;
async function stop(signal) {
  if (stopping) return;
  stopping = true;
  log(`Menghentikan MongoDB lokal (${signal})...`);
  await replSet.stop({ doCleanup: false });
  process.exit(0);
}

if (serviceMode) {
  // Ctrl+C saat menghentikan dev server di terminal lain tidak boleh
  // ikut mematikan database.
  process.on("SIGINT", () => log("SIGINT diabaikan (mode service)."));
} else {
  process.on("SIGINT", () => stop("SIGINT"));
}
process.on("SIGTERM", () => stop("SIGTERM"));

// Watchdog: bila mongod mati diam-diam, keluar dengan kode error
// supaya Scheduled Task me-restart proses ini.
let failedChecks = 0;
setInterval(() => {
  if (stopping) return;
  const socket = net.connect(27017, "127.0.0.1");
  socket.setTimeout(3000);
  socket.on("connect", () => {
    failedChecks = 0;
    socket.destroy();
  });
  const onFail = () => {
    socket.destroy();
    failedChecks += 1;
    log(`Watchdog: port 27017 tidak merespons (${failedChecks}/3).`);
    if (failedChecks >= 3) {
      log("Watchdog: mongod dianggap mati, keluar agar di-restart.");
      process.exit(1);
    }
  };
  socket.on("error", onFail);
  socket.on("timeout", onFail);
}, 15000);

// Jaga proses tetap hidup
setInterval(() => {}, 1 << 30);
