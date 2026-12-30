import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeStandStatus,
  formatIDR,
  formatOpenDaysSelection,
  formatRelativeTime,
  parseOpenDays,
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

test("parseOpenDays menolak teks ngawur seperti 'zzz' dan tidak lagi menganggap buka setiap hari", () => {
  assert.equal(parseOpenDays("zzz").valid, false);
  assert.equal(parseOpenDays("").valid, false);
  assert.equal(parseOpenDays("Sunday, zzz").valid, false);

  const weekend = parseOpenDays("Sabtu, Minggu");
  assert.equal(weekend.valid, true);
  assert.deepEqual(weekend.days, [0, 6]);
  assert.equal(weekend.normalized, "Sunday, Saturday");

  const daily = parseOpenDays("Setiap hari");
  assert.equal(daily.valid, true);
  assert.equal(daily.isDaily, true);
  assert.equal(daily.normalized, "Every day");

  assert.equal(formatOpenDaysSelection([0, 6]), "Sunday, Saturday");
  assert.equal(formatOpenDaysSelection([0, 1, 2, 3, 4, 5, 6]), "Every day");

  const bogusStand = computeStandStatus({
    ...base,
    manualStatus: "OPEN",
    openDays: "zzz",
    openTime: "00:00",
    closeTime: "23:59",
  });
  assert.equal(bogusStand.status, "CLOSED");
  assert.equal(bogusStand.isOpenNow, false);
});
