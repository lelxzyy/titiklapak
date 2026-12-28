import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeStandStatus,
  formatIDR,
  formatRelativeTime,
} from "../src/lib/stand-status";

const DAY_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Indeks hari ini di Asia/Jakarta (0 = Minggu). */
function jakartaTodayIndex(): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
  }).format(new Date());
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
}

const base = {
  statusUpdatedAt: new Date(),
  openTime: "06:00",
  closeTime: "11:30",
};

test("status manual non-OPEN selalu menang dari jadwal", () => {
  const result = computeStandStatus({
    ...base,
    manualStatus: "TEMPORARILY_UNAVAILABLE",
    openDays: "Every day",
    openTime: "00:00",
    closeTime: "23:59",
  });
  assert.equal(result.status, "TEMPORARILY_UNAVAILABLE");
  assert.equal(result.isOpenNow, false);
  assert.equal(result.shortLabel, "Libur");
});

test("manual OPEN di hari/jam sesuai jadwal tampil buka", () => {
  const result = computeStandStatus({
    ...base,
    manualStatus: "OPEN",
    openDays: DAY_EN[jakartaTodayIndex()],
    openTime: "00:00",
    closeTime: "23:59",
  });
  assert.equal(result.status, "OPEN");
  assert.equal(result.isOpenNow, true);
});

test("manual OPEN di luar hari jadwal tampil tutup, bukan buka", () => {
  const tomorrow = DAY_EN[(jakartaTodayIndex() + 1) % 7];
  const result = computeStandStatus({
    ...base,
    manualStatus: "OPEN",
    openDays: tomorrow,
    openTime: "00:00",
    closeTime: "23:59",
  });
  assert.equal(result.status, "CLOSED");
  assert.equal(result.isOpenNow, false);
});

test("formatIDR memformat rupiah tanpa desimal", () => {
  assert.match(formatIDR(5000), /5\.000/);
  assert.match(formatIDR(12000), /12\.000/);
});

test("formatRelativeTime berbahasa Indonesia", () => {
  assert.equal(formatRelativeTime(new Date()), "baru saja");
  assert.equal(
    formatRelativeTime(new Date(Date.now() - 30 * 60 * 1000)),
    "30 menit lalu"
  );
  assert.equal(
    formatRelativeTime(new Date(Date.now() - 3 * 60 * 60 * 1000)),
    "3 jam lalu"
  );
});
