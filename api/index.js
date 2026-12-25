// server/createApp.ts
import express from "express";
import fs2 from "fs";
import path2 from "path";
import zlib from "zlib";
import { z } from "zod";

// server/db.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";

// src/lib/calculations/calendar.ts
var HEAVENLY_STEMS = [
  "Gi\xE1p",
  "\u1EA4t",
  "B\xEDnh",
  "\u0110inh",
  "M\u1EADu",
  "K\u1EF7",
  "Canh",
  "T\xE2n",
  "Nh\xE2m",
  "Qu\xFD"
];
var EARTHLY_BRANCHES = [
  "T\xFD",
  "S\u1EEDu",
  "D\u1EA7n",
  "M\xE3o",
  "Th\xECn",
  "T\u1EF5",
  "Ng\u1ECD",
  "M\xF9i",
  "Th\xE2n",
  "D\u1EADu",
  "Tu\u1EA5t",
  "H\u1EE3i"
];
var STEM_ELEMENT = {
  0: "M\u1ED9c",
  1: "M\u1ED9c",
  2: "H\u1ECFa",
  3: "H\u1ECFa",
  4: "Th\u1ED5",
  5: "Th\u1ED5",
  6: "Kim",
  7: "Kim",
  8: "Th\u1EE7y",
  9: "Th\u1EE7y"
};
var STEM_POLARITY = {
  0: "D\u01B0\u01A1ng",
  1: "\xC2m",
  2: "D\u01B0\u01A1ng",
  3: "\xC2m",
  4: "D\u01B0\u01A1ng",
  5: "\xC2m",
  6: "D\u01B0\u01A1ng",
  7: "\xC2m",
  8: "D\u01B0\u01A1ng",
  9: "\xC2m"
};
var BRANCH_ELEMENT = {
  0: "Th\u1EE7y",
  1: "Th\u1ED5",
  2: "M\u1ED9c",
  3: "M\u1ED9c",
  4: "Th\u1ED5",
  5: "H\u1ECFa",
  6: "H\u1ECFa",
  7: "Th\u1ED5",
  8: "Kim",
  9: "Kim",
  10: "Th\u1ED5",
  11: "Th\u1EE7y"
};
var BRANCH_HIDDEN_STEMS = {
  0: [9],
  // Tý: Quý
  1: [5, 9, 7],
  // Sửu: Kỷ, Quý, Tân
  2: [0, 2, 4],
  // Dần: Giáp, Bính, Mậu
  3: [1],
  // Mão: Ất
  4: [4, 1, 9],
  // Thìn: Mậu, Ất, Quý
  5: [2, 6, 4],
  // Tỵ: Bính, Canh, Mậu
  6: [3, 5],
  // Ngọ: Đinh, Kỷ
  7: [5, 3, 1],
  // Mùi: Kỷ, Đinh, Ất
  8: [6, 8, 4],
  // Thân: Canh, Nhâm, Mậu
  9: [7],
  // Dậu: Tân
  10: [4, 7, 3],
  // Tuất: Mậu, Tân, Đinh
  11: [8, 0]
  // Hợi: Nhâm, Giáp
};
var NAP_AM_60 = [
  "H\u1EA3i Trung Kim",
  "L\u01B0 Trung H\u1ECFa",
  "\u0110\u1EA1i L\xE2m M\u1ED9c",
  "L\u1ED9 B\xE0ng Th\u1ED5",
  "Ki\u1EBFm Phong Kim",
  "S\u01A1n \u0110\u1EA7u H\u1ECFa",
  "Gi\u1EA3n H\u1EA1 Th\u1EE7y",
  "Th\xE0nh \u0110\u1EA7u Th\u1ED5",
  "B\u1EA1ch L\u1EA1p Kim",
  "D\u01B0\u01A1ng Li\u1EC5u M\u1ED9c",
  "Tuy\u1EC1n Trung Th\u1EE7y",
  "\u1ED0c Th\u01B0\u1EE3ng Th\u1ED5",
  "T\xEDch L\u1ECBch H\u1ECFa",
  "T\xF9ng B\xE1ch M\u1ED9c",
  "Tr\u01B0\u1EDDng L\u01B0u Th\u1EE7y",
  "Sa Trung Kim",
  "S\u01A1n H\u1EA1 H\u1ECFa",
  "B\xECnh \u0110\u1ECBa M\u1ED9c",
  "B\xEDch Th\u01B0\u1EE3ng Th\u1ED5",
  "Kim B\u1EA1ch Kim",
  "Ph\xFA \u0110\u0103ng H\u1ECFa",
  "Thi\xEAn H\xE0 Th\u1EE7y",
  "\u0110\u1EA1i Tr\u1EA1ch Th\u1ED5",
  "Thoa Xuy\u1EBFn Kim",
  "Tang \u0110\u1ED1 M\u1ED9c",
  "\u0110\u1EA1i Kh\xEA Th\u1EE7y",
  "Sa Trung Th\u1ED5",
  "Thi\xEAn Th\u01B0\u1EE3ng H\u1ECFa",
  "Th\u1EA1ch L\u1EF1u M\u1ED9c",
  "\u0110\u1EA1i H\u1EA3i Th\u1EE7y"
];
var PI = Math.PI;
function jdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}
function jdToDate(jd) {
  let a;
  let b;
  let c;
  if (jd > 2299160) {
    a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor(b * 146097 / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = b * 100 + d - 4800 + Math.floor(m / 10);
  return { day, month, year };
}
function getNewMoonDay(k, timeZone) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 241502075933e-5 + 29.53058868 * k + 1178e-7 * T2 - 155e-9 * T3;
  Jd1 += 33e-5 * Math.sin((166.56 + 132.87 * T - 9173e-6 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 333e-7 * T2 - 347e-8 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 1236e-8 * T3;
  const F = 21.2964 + 390.67050646 * k - 16528e-7 * T2 - 239e-8 * T3;
  let C1 = (0.1734 - 393e-6 * T) * Math.sin(M * dr) + 21e-4 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 4e-4 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 51e-4 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 74e-4 * Math.sin(dr * (M - Mpr)) + 4e-4 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 4e-4 * Math.sin(dr * (2 * F - M)) - 6e-4 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 1e-3 * Math.sin(dr * (2 * F - Mpr)) + 5e-4 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11 ? 1e-3 + 839e-6 * T + 2261e-7 * T2 - 845e-8 * T3 - 81e-9 * T * T3 : -278e-6 + 265e-6 * T + 262e-6 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}
function getSunLongitudeDeg(jdn, timeZone) {
  const T = (jdn - 24515455e-1 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 1559e-7 * T2 - 48e-8 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 3032e-7 * T2;
  let DL = (1.9146 - 4817e-6 * T - 14e-6 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 101e-6 * T) * Math.sin(dr * 2 * M) + 29e-5 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) % 360;
  if (L < 0) L += 360;
  return L;
}
function getSunLongitudeSector(dayNumber, timeZone) {
  return Math.floor(getSunLongitudeDeg(dayNumber, timeZone) / 360 * 12);
}
function getLunarMonth11(yy, timeZone) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}
function getLeapMonthOffset(a11, timeZone) {
  const k = Math.floor((a11 - 2415021076998695e-9) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}
function convertLunarToSolar(lunarDay, lunarMonth, lunarYear, lunarLeap, timeZone = 7) {
  let a11;
  let b11;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = Math.floor(0.5 + (a11 - 2415021076998695e-9) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth <= 0) leapMonth += 12;
    if (lunarLeap && lunarMonth !== leapMonth) {
      throw new Error(`Th\xE1ng ${lunarMonth} n\u0103m ${lunarYear} kh\xF4ng ph\u1EA3i th\xE1ng nhu\u1EADn.`);
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  } else if (lunarLeap) {
    throw new Error(`N\u0103m ${lunarYear} kh\xF4ng c\xF3 th\xE1ng nhu\u1EADn.`);
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}
function getStemBranchLabel(stemIdx, branchIdx) {
  const s = (stemIdx % 10 + 10) % 10;
  const b = (branchIdx % 12 + 12) % 12;
  return `${HEAVENLY_STEMS[s]} ${EARTHLY_BRANCHES[b]}`;
}
function getNapAm(stemIdx, branchIdx) {
  const s = (stemIdx % 10 + 10) % 10;
  const b = (branchIdx % 12 + 12) % 12;
  for (let i = 0; i < 60; i++) {
    if (i % 10 === s && i % 12 === b) {
      return NAP_AM_60[Math.floor(i / 2)];
    }
  }
  return NAP_AM_60[0];
}
function getHourBranchIndex(hour) {
  const h = (hour % 24 + 24) % 24;
  return Math.floor((h + 1) / 2) % 12;
}
function getSolarTermIndex(jd, timeZone = 7) {
  const deg = getSunLongitudeDeg(jd, timeZone);
  return Math.floor(deg / 15) % 24;
}
var SOLAR_TERM_NAMES = [
  "Xu\xE2n Ph\xE2n",
  "Thanh Minh",
  "C\u1ED1c V\u0169",
  "L\u1EADp H\u1EA1",
  "Ti\u1EC3u M\xE3n",
  "Mang Ch\u1EE7ng",
  "H\u1EA1 Ch\xED",
  "Ti\u1EC3u Th\u1EED",
  "\u0110\u1EA1i Th\u1EED",
  "L\u1EADp Thu",
  "X\u1EED Th\u1EED",
  "B\u1EA1ch L\u1ED9",
  "Thu Ph\xE2n",
  "H\xE0n L\u1ED9",
  "S\u01B0\u01A1ng Gi\xE1ng",
  "L\u1EADp \u0110\xF4ng",
  "Ti\u1EC3u Tuy\u1EBFt",
  "\u0110\u1EA1i Tuy\u1EBFt",
  "\u0110\xF4ng Ch\xED",
  "Ti\u1EC3u H\xE0n",
  "\u0110\u1EA1i H\xE0n",
  "L\u1EADp Xu\xE2n",
  "V\u0169 Th\u1EE7y",
  "Kinh Tr\u1EADp"
];
function getDayStemBranch(jd) {
  const stem = ((jd + 9) % 10 + 10) % 10;
  const branch = ((jd + 1) % 12 + 12) % 12;
  return { stem, branch };
}
function getMonthStemBranchFromLunar(yearStem, lunarMonth) {
  const branch = (lunarMonth + 1) % 12;
  const firstMonthStem = (yearStem % 5 * 2 + 2) % 10;
  const stem = (firstMonthStem + (lunarMonth - 1)) % 10;
  return { stem, branch };
}
function getHourStemBranch(dayStem, hour) {
  const branch = getHourBranchIndex(hour);
  const firstHourStem = dayStem % 5 * 2 % 10;
  const stem = (firstHourStem + branch) % 10;
  return { stem, branch };
}

// src/lib/calculations/battu.ts
var ELEMENT_ORDER = ["M\u1ED9c", "H\u1ECFa", "Th\u1ED5", "Kim", "Th\u1EE7y"];
function elementRelation(dayEl, targetEl) {
  const di = ELEMENT_ORDER.indexOf(dayEl);
  const ti = ELEMENT_ORDER.indexOf(targetEl);
  const diff = (ti - di + 5) % 5;
  if (diff === 0) return "same";
  if (diff === 1) return "produces";
  if (diff === 2) return "controls";
  if (diff === 3) return "controlledBy";
  return "producedBy";
}
function getTenGod(dayStemIdx, targetStemIdx) {
  if (dayStemIdx === targetStemIdx) return "T\u1EF7 Ki\xEAn";
  const dayEl = STEM_ELEMENT[dayStemIdx];
  const targetEl = STEM_ELEMENT[targetStemIdx];
  const samePol = STEM_POLARITY[dayStemIdx] === STEM_POLARITY[targetStemIdx];
  const rel = elementRelation(dayEl, targetEl);
  switch (rel) {
    case "same":
      return samePol ? "T\u1EF7 Ki\xEAn" : "Ki\u1EBFp T\xE0i";
    case "produces":
      return samePol ? "Th\u1EF1c Th\u1EA7n" : "Th\u01B0\u01A1ng Quan";
    case "controls":
      return samePol ? "Thi\xEAn T\xE0i" : "Ch\xEDnh T\xE0i";
    case "controlledBy":
      return samePol ? "Th\u1EA5t S\xE1t" : "Ch\xEDnh Quan";
    case "producedBy":
      return samePol ? "Thi\xEAn \u1EA4n" : "Ch\xEDnh \u1EA4n";
  }
}
function getSolarBatTuYear(day, month, year, tz) {
  const jd = jdFromDate(day, month, year);
  const sunLon = getSunLongitudeDeg(jd, tz);
  if (month === 1 || month === 2 && sunLon < 315 && sunLon > 270) {
    return year - 1;
  }
  return year;
}
function getSolarMonthBranch(sunLon) {
  const shifted = (sunLon - 315 + 360) % 360;
  const monthOffset = Math.floor(shifted / 30);
  return (2 + monthOffset) % 12;
}
function calculateBatTu(profile, referenceYear = (/* @__PURE__ */ new Date()).getFullYear()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar = profile.inputType === "lunar" ? convertLunarToSolar(
    profile.day,
    profile.month,
    profile.year,
    Boolean(profile.isLunarLeapMonth),
    tz
  ) : { day: profile.day, month: profile.month, year: profile.year };
  let jd = jdFromDate(solar.day, solar.month, solar.year);
  const adjustedSolar = { ...solar };
  if (profile.hour >= 23) {
    jd += 1;
  }
  const btYear = getSolarBatTuYear(solar.day, solar.month, solar.year, tz);
  const yearStem = ((btYear + 6) % 10 + 10) % 10;
  const yearBranch = ((btYear + 8) % 12 + 12) % 12;
  const sunLon = getSunLongitudeDeg(jd, tz);
  const monthBranch = getSolarMonthBranch(sunLon);
  const monthOrder = (monthBranch - 2 + 12) % 12;
  const firstMonthStem = (yearStem % 5 * 2 + 2) % 10;
  const monthStem = (firstMonthStem + monthOrder) % 10;
  const daySB = getDayStemBranch(jd);
  const hourSB = getHourStemBranch(daySB.stem, profile.hour);
  const dayMasterStem = daySB.stem;
  const dayMasterEl = STEM_ELEMENT[dayMasterStem];
  const makePillar = (key, labelVi, labelEn, stemIdx, branchIdx, isDay = false) => ({
    key,
    labelVi,
    labelEn,
    stemIdx,
    branchIdx,
    stemName: HEAVENLY_STEMS[stemIdx],
    branchName: EARTHLY_BRANCHES[branchIdx],
    canChi: getStemBranchLabel(stemIdx, branchIdx),
    stemElement: STEM_ELEMENT[stemIdx],
    branchElement: BRANCH_ELEMENT[branchIdx],
    polarity: STEM_POLARITY[stemIdx],
    napAm: getNapAm(stemIdx, branchIdx),
    hiddenStems: BRANCH_HIDDEN_STEMS[branchIdx].map((s) => HEAVENLY_STEMS[s]),
    tenGodVi: isDay ? "Nh\u1EADt Ch\u1EE7" : getTenGod(dayMasterStem, stemIdx)
  });
  const pillars = [
    makePillar("year", "Tr\u1EE5 N\u0103m", "Year Pillar", yearStem, yearBranch),
    makePillar("month", "Tr\u1EE5 Th\xE1ng", "Month Pillar", monthStem, monthBranch),
    makePillar("day", "Tr\u1EE5 Ng\xE0y", "Day Pillar", daySB.stem, daySB.branch, true),
    makePillar("hour", "Tr\u1EE5 Gi\u1EDD", "Hour Pillar", hourSB.stem, hourSB.branch)
  ];
  const dist = {
    M\u1ED9c: 0,
    H\u1ECFa: 0,
    Th\u1ED5: 0,
    Kim: 0,
    Th\u1EE7y: 0
  };
  pillars.forEach((p, idx) => {
    dist[p.stemElement] += 1;
    dist[p.branchElement] += idx === 1 ? 1.5 : 1;
    BRANCH_HIDDEN_STEMS[p.branchIdx].forEach((hs) => {
      dist[STEM_ELEMENT[hs]] += 0.25;
    });
  });
  Object.keys(dist).forEach((k) => {
    dist[k] = Number(dist[k].toFixed(2));
  });
  const totalEl = Object.values(dist).reduce((a, b) => a + b, 0) || 1;
  const di = ELEMENT_ORDER.indexOf(dayMasterEl);
  const resourceEl = ELEMENT_ORDER[(di + 4) % 5];
  const selfEl = dayMasterEl;
  const supportRatio = (dist[selfEl] + dist[resourceEl]) / totalEl * 100;
  const strengthScore = Math.round(Math.min(100, Math.max(0, supportRatio)));
  const strengthEstimate = strengthScore >= 48 ? "V\u01B0\u1EE3ng" : strengthScore >= 34 ? "C\xE2n b\u1EB1ng" : "Nh\u01B0\u1EE3c";
  const outputEl = ELEMENT_ORDER[(di + 1) % 5];
  const wealthEl = ELEMENT_ORDER[(di + 2) % 5];
  const officerEl = ELEMENT_ORDER[(di + 3) % 5];
  const favorableElements = strengthEstimate === "V\u01B0\u1EE3ng" ? [outputEl, wealthEl, officerEl] : [resourceEl, selfEl];
  const cautionElements = strengthEstimate === "V\u01B0\u1EE3ng" ? [resourceEl, selfEl] : [outputEl, officerEl];
  const isYangYear = yearStem % 2 === 0;
  const isForward = profile.genderConvention === "male" && isYangYear || profile.genderConvention === "female" && !isYangYear;
  const step = isForward ? 1 : -1;
  const degInTerm = (sunLon - 315 + 360) % 30;
  const distDeg = isForward ? 30 - degInTerm : degInTerm;
  const startAge = Math.max(1, Math.min(10, Math.round(distDeg / 3)));
  const luckPillars = Array.from({ length: 8 }, (_, idx) => {
    const offset = (idx + 1) * step;
    const s = ((monthStem + offset) % 10 + 10) % 10;
    const b = ((monthBranch + offset) % 12 + 12) % 12;
    const age = startAge + idx * 10;
    return {
      index: idx + 1,
      startAge: age,
      endAge: age + 9,
      startYear: btYear + age,
      canChi: getStemBranchLabel(s, b),
      stemElement: STEM_ELEMENT[s],
      branchElement: BRANCH_ELEMENT[b],
      tenGodVi: getTenGod(dayMasterStem, s)
    };
  });
  const now = /* @__PURE__ */ new Date();
  const todayJd = jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
  const todaySunLon = getSunLongitudeDeg(todayJd, tz);
  const curBtYear = getSolarBatTuYear(now.getDate(), now.getMonth() + 1, now.getFullYear(), tz);
  const activeRefYear = referenceYear === now.getFullYear() ? curBtYear : referenceYear;
  const curYearStem = ((activeRefYear + 6) % 10 + 10) % 10;
  const curYearBranch = ((activeRefYear + 8) % 12 + 12) % 12;
  const curMonthBranch = getSolarMonthBranch(todaySunLon);
  const curMonthOrder = (curMonthBranch - 2 + 12) % 12;
  const curMonth = curMonthOrder + 1;
  const curMonthStem = (curYearStem % 5 * 2 + 2 + curMonthOrder) % 10;
  const termIdx = getSolarTermIndex(jd, tz);
  const notes = [
    `Tr\u1EE5 th\xE1ng x\xE1c \u0111\u1ECBnh theo ti\u1EBFt kh\xED (kinh \u0111\u1ED9 M\u1EB7t Tr\u1EDDi ${sunLon.toFixed(2)}\xB0 \u2014 ${SOLAR_TERM_NAMES[termIdx]}).`,
    `\u0110\u1EA1i v\u1EADn kh\u1EDFi theo chi\u1EC1u ${isForward ? "Thu\u1EADn" : "Ngh\u1ECBch"} d\u1EF1a tr\xEAn n\u0103m ${isYangYear ? "D\u01B0\u01A1ng" : "\xC2m"} v\xE0 quy \u01B0\u1EDBc gi\u1EDBi t\xEDnh tr\u01B0\u1EDDng ph\xE1i T\u1EED B\xECnh.`,
    "Ph\xE2n t\xEDch c\xE2n b\u1EB1ng Ng\u0169 H\xE0nh s\u1EED d\u1EE5ng tr\u1ECDng s\u1ED1 minh b\u1EA1ch (Can 1.0 \xB7 Chi 1.0 \xB7 Nguy\u1EC7t L\u1EC7nh 1.5 \xB7 T\xE0ng Can 0.25) v\xE0 ch\u1EC9 mang t\xEDnh chi\xEAm nghi\u1EC7m bi\u1EC3u t\u01B0\u1EE3ng."
  ];
  if (profile.timeCertainty !== "exact") {
    notes.push("C\u1EA3nh b\xE1o: Gi\u1EDD sinh ch\u01B0a ch\u1EAFc ch\u1EAFn ch\xEDnh x\xE1c \u2014 Tr\u1EE5 Gi\u1EDD v\xE0 c\xE1c lu\u1EADn \u0111i\u1EC3m li\xEAn quan c\xF3 \u0111\u1ED9 b\u1EA5t \u0111\u1ECBnh cao.");
  }
  if (profile.hour >= 23) {
    notes.push("\xC1p d\u1EE5ng quy \u01B0\u1EDBc chuy\u1EC3n ng\xE0y t\u1EEB 23:00 (gi\u1EDD T\xFD mu\u1ED9n / D\u1EA1 T\xFD) cho Tr\u1EE5 Ng\xE0y.");
  }
  return {
    school: "T\u1EED B\xECnh C\u1ED5 \u0110i\u1EC3n (Ti\u1EBFt Kh\xED Thi\xEAn V\u0103n)",
    epistemicClass: "SYMBOLIC",
    solarDateLabel: `${String(adjustedSolar.day).padStart(2, "0")}/${String(adjustedSolar.month).padStart(2, "0")}/${adjustedSolar.year} ${String(profile.hour).padStart(2, "0")}:${String(profile.minute).padStart(2, "0")} (UTC${tz >= 0 ? "+" : ""}${tz})`,
    solarTermAtBirth: SOLAR_TERM_NAMES[termIdx],
    pillars,
    dayMaster: {
      stemIdx: dayMasterStem,
      stemName: HEAVENLY_STEMS[dayMasterStem],
      element: dayMasterEl,
      polarity: STEM_POLARITY[dayMasterStem],
      strengthEstimate,
      strengthScore,
      favorableElements,
      cautionElements
    },
    elementDistribution: dist,
    luckPillars,
    currentYearPillar: {
      year: activeRefYear,
      canChi: getStemBranchLabel(curYearStem, curYearBranch),
      tenGodVi: getTenGod(dayMasterStem, curYearStem)
    },
    currentMonthPillar: {
      month: curMonth,
      canChi: getStemBranchLabel(curMonthStem, curMonthBranch),
      tenGodVi: getTenGod(dayMasterStem, curMonthStem)
    },
    notes,
    ruleSource: "Quy \u01B0\u1EDBc T\u1EED B\xECnh chu\u1EA9n \xB7 Chuy\u1EC3n \u0111\u1ED5i Ti\u1EBFt Kh\xED theo Jean Meeus (Astronomical Algorithms)"
  };
}

// src/lib/calculations/astrology.ts
var ZODIAC_SIGNS = [
  { index: 0, nameVi: "B\u1EA1ch D\u01B0\u01A1ng", nameEn: "Aries", symbol: "\u2648", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 1, nameVi: "Kim Ng\u01B0u", nameEn: "Taurus", symbol: "\u2649", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 2, nameVi: "Song T\u1EED", nameEn: "Gemini", symbol: "\u264A", element: "Air", elementVi: "Kh\xED" },
  { index: 3, nameVi: "C\u1EF1 Gi\u1EA3i", nameEn: "Cancer", symbol: "\u264B", element: "Water", elementVi: "Th\u1EE7y" },
  { index: 4, nameVi: "S\u01B0 T\u1EED", nameEn: "Leo", symbol: "\u264C", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 5, nameVi: "X\u1EED N\u1EEF", nameEn: "Virgo", symbol: "\u264D", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 6, nameVi: "Thi\xEAn B\xECnh", nameEn: "Libra", symbol: "\u264E", element: "Air", elementVi: "Kh\xED" },
  { index: 7, nameVi: "B\u1ECD C\u1EA1p", nameEn: "Scorpio", symbol: "\u264F", element: "Water", elementVi: "Th\u1EE7y" },
  { index: 8, nameVi: "Nh\xE2n M\xE3", nameEn: "Sagittarius", symbol: "\u2650", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 9, nameVi: "Ma K\u1EBFt", nameEn: "Capricorn", symbol: "\u2651", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 10, nameVi: "B\u1EA3o B\xECnh", nameEn: "Aquarius", symbol: "\u2652", element: "Air", elementVi: "Kh\xED" },
  { index: 11, nameVi: "Song Ng\u01B0", nameEn: "Pisces", symbol: "\u2653", element: "Water", elementVi: "Th\u1EE7y" }
];
var DEG = Math.PI / 180;
var RAD = 180 / Math.PI;
function norm360(x) {
  let r = x % 360;
  if (r < 0) r += 360;
  return r;
}
function getJulianDayUT(year, month, day, utcHourDecimal) {
  const baseJD = jdFromDate(day, month, year) - 0.5;
  return baseJD + utcHourDecimal / 24;
}
function computeSunLongitude(d) {
  const L = norm360(280.46 + 0.9856474 * d);
  const g = norm360(357.528 + 0.9856003 * d) * DEG;
  return norm360(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
}
function computeMoonLongitude(d) {
  const L = norm360(218.316 + 13.176396 * d);
  const M = norm360(134.963 + 13.064993 * d) * DEG;
  const F = norm360(93.272 + 13.22935 * d) * DEG;
  const D = norm360(297.85 + 12.190749 * d) * DEG;
  const Ms = norm360(357.529 + 0.9856 * d) * DEG;
  return norm360(
    L + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(Ms) - 0.114 * Math.sin(2 * F)
  );
}
function helioXY(el, d) {
  const N = norm360(el.N0 + el.Nd * d) * DEG;
  const inc = (el.i0 + el.id * d) * DEG;
  const w = norm360(el.w0 + el.wd * d) * DEG;
  const a = el.a;
  const e = el.e0 + el.ed * d;
  const M = norm360(el.M0 + el.Md * d) * DEG;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let iter = 0; iter < 4; iter++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
  }
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(inc));
  const yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(inc));
  return { x: xh, y: yh };
}
function earthHelioXY(d) {
  const sunLon = computeSunLongitude(d) * DEG;
  const M = norm360(357.528 + 0.9856003 * d) * DEG;
  const r = 1.00014 - 0.01671 * Math.cos(M) - 14e-5 * Math.cos(2 * M);
  return { x: -r * Math.cos(sunLon), y: -r * Math.sin(sunLon) };
}
var PLANET_ELEMS = {
  mercury: { N0: 48.3313, Nd: 324587e-10, i0: 7.0047, id: 5e-8, w0: 29.1241, wd: 101444e-10, a: 0.387098, e0: 0.205635, ed: 559e-12, M0: 168.6562, Md: 4.0923344368 },
  venus: { N0: 76.6799, Nd: 24659e-9, i0: 3.3946, id: 275e-10, w0: 54.891, wd: 138374e-10, a: 0.72333, e0: 6773e-6, ed: -1302e-12, M0: 48.0052, Md: 1.6021302244 },
  mars: { N0: 49.5574, Nd: 211081e-10, i0: 1.8497, id: -178e-10, w0: 286.5016, wd: 292961e-10, a: 1.523688, e0: 0.093405, ed: 2516e-12, M0: 18.6021, Md: 0.5240207766 },
  jupiter: { N0: 100.4542, Nd: 276854e-10, i0: 1.303, id: -1557e-10, w0: 273.8777, wd: 164505e-10, a: 5.20256, e0: 0.048498, ed: 4469e-12, M0: 19.895, Md: 0.0830853001 },
  saturn: { N0: 113.6634, Nd: 23898e-9, i0: 2.4886, id: -1081e-10, w0: 339.3939, wd: 297661e-10, a: 9.55475, e0: 0.055546, ed: -9499e-12, M0: 316.967, Md: 0.0334442282 },
  uranus: { N0: 74.0005, Nd: 13978e-9, i0: 0.7733, id: 19e-9, w0: 96.6612, wd: 30565e-9, a: 19.18171, e0: 0.047318, ed: 745e-11, M0: 142.5905, Md: 0.011725806 },
  neptune: { N0: 131.7806, Nd: 30173e-9, i0: 1.77, id: -255e-9, w0: 272.8461, wd: -6027e-9, a: 30.05826, e0: 8606e-6, ed: 215e-11, M0: 260.2471, Md: 5995147e-9 },
  pluto: { N0: 110.299, Nd: 0, i0: 17.141, id: 0, w0: 113.834, wd: 0, a: 39.482, e0: 0.2488, ed: 0, M0: 14.53, Md: 3977e-6 }
};
function computeGeocentricLon(planetKey, d) {
  if (planetKey === "sun") return computeSunLongitude(d);
  if (planetKey === "moon") return computeMoonLongitude(d);
  const el = PLANET_ELEMS[planetKey];
  const p = helioXY(el, d);
  const e = earthHelioXY(d);
  return norm360(Math.atan2(p.y - e.y, p.x - e.x) * RAD);
}
function computeAscAndMC(jdUT, latitudeDeg, longitudeDeg) {
  const T = (jdUT - 2451545) / 36525;
  const gmst = norm360(
    280.46061837 + 360.98564736629 * (jdUT - 2451545) + 387933e-9 * T * T
  );
  const lst = norm360(gmst + longitudeDeg) * DEG;
  const eps = (23.4392911 - 0.0130042 * T) * DEG;
  const lat = latitudeDeg * DEG;
  const mcLon = norm360(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps)) * RAD);
  const ascLon = norm360(
    Math.atan2(
      Math.cos(lst),
      -(Math.sin(eps) * Math.tan(lat) + Math.cos(eps) * Math.sin(lst))
    ) * RAD
  );
  return { ascLon, mcLon };
}
function signFromLon(lon) {
  const normalized = norm360(lon);
  const signIdx = Math.floor(normalized / 30) % 12;
  return {
    sign: ZODIAC_SIGNS[signIdx],
    degreeInSign: Number((normalized % 30).toFixed(1))
  };
}
var PLANET_META = [
  { id: "sun", nameVi: "M\u1EB7t Tr\u1EDDi", nameEn: "Sun", symbol: "\u2609", meaning: "B\u1EA3n s\u1EAFc c\u1ED1t l\xF5i, \u0111\u1ED9ng l\u1EF1c s\xE1ng t\u1EA1o v\xE0 \xFD ch\xED bi\u1EC3u \u0111\u1EA1t." },
  { id: "moon", nameVi: "M\u1EB7t Tr\u0103ng", nameEn: "Moon", symbol: "\u263D", meaning: "\u0110\u1EDDi s\u1ED1ng c\u1EA3m x\xFAc, nhu c\u1EA7u an to\xE0n v\xE0 ph\u1EA3n x\u1EA1 tr\u1EF1c gi\xE1c." },
  { id: "mercury", nameVi: "Sao Th\u1EE7y", nameEn: "Mercury", symbol: "\u263F", meaning: "Phong c\xE1ch t\u01B0 duy, h\u1ECDc h\u1ECFi v\xE0 truy\u1EC1n \u0111\u1EA1t th\xF4ng tin." },
  { id: "venus", nameVi: "Sao Kim", nameEn: "Venus", symbol: "\u2640", meaning: "Gi\xE1 tr\u1ECB c\xE1 nh\xE2n, th\u1EA9m m\u1EF9 v\xE0 c\xE1ch x\xE2y d\u1EF1ng g\u1EAFn k\u1EBFt." },
  { id: "mars", nameVi: "Sao H\u1ECFa", nameEn: "Mars", symbol: "\u2642", meaning: "N\u0103ng l\u01B0\u1EE3ng h\xE0nh \u0111\u1ED9ng, quy\u1EBFt \u0111o\xE1n v\xE0 c\xE1ch x\u1EED l\xFD xung \u0111\u1ED9t." },
  { id: "jupiter", nameVi: "Sao M\u1ED9c", nameEn: "Jupiter", symbol: "\u2643", meaning: "T\u1EA7m nh\xECn m\u1EDF r\u1ED9ng, ni\u1EC1m tin v\xE0 khuynh h\u01B0\u1EDBng h\u1ECDc thu\u1EADt." },
  { id: "saturn", nameVi: "Sao Th\u1ED5", nameEn: "Saturn", symbol: "\u2644", meaning: "K\u1EF7 lu\u1EADt, tr\xE1ch nhi\u1EC7m d\xE0i h\u1EA1n v\xE0 b\xE0i h\u1ECDc tr\u01B0\u1EDFng th\xE0nh." },
  { id: "uranus", nameVi: "Sao Thi\xEAn V\u01B0\u01A1ng", nameEn: "Uranus", symbol: "\u2645", meaning: "Tinh th\u1EA7n \u0111\u1ED5i m\u1EDBi, \u0111\u1ED9c l\u1EADp v\xE0 \u0111\u1ED9t ph\xE1 t\u01B0 duy." },
  { id: "neptune", nameVi: "Sao H\u1EA3i V\u01B0\u01A1ng", nameEn: "Neptune", symbol: "\u2646", meaning: "Tr\xED t\u01B0\u1EDFng t\u01B0\u1EE3ng, l\xFD t\u01B0\u1EDFng v\xE0 c\u1EA3m nh\u1EADn tinh t\u1EBF." },
  { id: "pluto", nameVi: "Sao Di\xEAm V\u01B0\u01A1ng", nameEn: "Pluto", symbol: "\u2647", meaning: "Qu\xE1 tr\xECnh chuy\u1EC3n h\xF3a s\xE2u s\u1EAFc v\xE0 t\xE1i thi\u1EBFt n\u1ED9i l\u1EF1c." }
];
var ASPECT_DEFS = [
  { type: "Conjunction", typeVi: "Tr\xF9ng t\u1EE5", angle: 0, orb: 7, nature: "T\u1EADp trung" },
  { type: "Sextile", typeVi: "L\u1EE5c h\u1EE3p", angle: 60, orb: 5, nature: "H\xE0i h\xF2a" },
  { type: "Square", typeVi: "Vu\xF4ng g\xF3c", angle: 90, orb: 6, nature: "Th\u1EED th\xE1ch" },
  { type: "Trine", typeVi: "Tam h\u1EE3p", angle: 120, orb: 7, nature: "H\xE0i h\xF2a" },
  { type: "Opposition", typeVi: "\u0110\u1ED1i \u0111\u1EC9nh", angle: 180, orb: 7, nature: "Th\u1EED th\xE1ch" }
];
function calculateNatalChart(profile, referenceDate = /* @__PURE__ */ new Date()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar = profile.inputType === "lunar" ? convertLunarToSolar(profile.day, profile.month, profile.year, Boolean(profile.isLunarLeapMonth), tz) : { day: profile.day, month: profile.month, year: profile.year };
  const localHourDec = profile.hour + profile.minute / 60;
  const utcHourDec = localHourDec - tz;
  const jdUT = getJulianDayUT(solar.year, solar.month, solar.day, utcHourDec);
  const d = jdUT - 2451545;
  const { ascLon, mcLon } = computeAscAndMC(jdUT, profile.latitude ?? 10.7769, profile.longitude ?? 106.7009);
  const ascInfo = signFromLon(ascLon);
  const mcInfo = signFromLon(mcLon);
  const planets = PLANET_META.map((pm) => {
    const lon = computeGeocentricLon(pm.id, d);
    const { sign, degreeInSign } = signFromLon(lon);
    const house = (sign.index - ascInfo.sign.index + 12) % 12 + 1;
    return {
      id: pm.id,
      nameVi: pm.nameVi,
      nameEn: pm.nameEn,
      symbol: pm.symbol,
      longitude: Number(lon.toFixed(2)),
      sign,
      degreeInSign,
      house,
      meaning: pm.meaning
    };
  });
  const aspects = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      let diff = Math.abs(planets[i].longitude - planets[j].longitude);
      if (diff > 180) diff = 360 - diff;
      for (const ad of ASPECT_DEFS) {
        const orb = Math.abs(diff - ad.angle);
        if (orb <= ad.orb) {
          aspects.push({
            planetA: planets[i].nameVi,
            planetB: planets[j].nameVi,
            type: ad.type,
            typeVi: ad.typeVi,
            exactAngle: ad.angle,
            actualAngle: Number(diff.toFixed(1)),
            orb: Number(orb.toFixed(1)),
            nature: ad.nature
          });
          break;
        }
      }
    }
  }
  aspects.sort((a, b) => a.orb - b.orb);
  const refJD = getJulianDayUT(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth() + 1,
    referenceDate.getUTCDate(),
    referenceDate.getUTCHours()
  );
  const dRef = refJD - 2451545;
  const transitPlanets = ["sun", "mercury", "mars", "jupiter", "saturn"];
  const transitsNow = transitPlanets.map((pid) => {
    const meta = PLANET_META.find((p) => p.id === pid);
    const lon = computeGeocentricLon(pid, dRef);
    const { sign } = signFromLon(lon);
    const natalHouse = (sign.index - ascInfo.sign.index + 12) % 12 + 1;
    return {
      planet: meta.nameVi,
      currentSign: sign,
      natalHouse,
      note: `Qu\xE1 c\u1EA3nh t\u1EA1i cung ${sign.nameVi}, nh\xE0 s\u1ED1 ${natalHouse} (Whole Sign).`
    };
  });
  const elementBalance = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  planets.forEach((p) => {
    elementBalance[p.sign.element] += 1;
  });
  const sunSign = planets[0].sign;
  const moonSign = planets[1].sign;
  return {
    epistemicClass: "SYMBOLIC",
    zodiacSystem: "Tropical Zodiac (Ho\xE0ng \u0111\u1EA1o Nhi\u1EC7t \u0111\u1EDBi)",
    houseSystem: "Whole Sign Houses (H\u1EC7 nh\xE0 To\xE0n cung)",
    julianDayUT: Number(jdUT.toFixed(4)),
    sunSign,
    moonSign,
    ascendant: { longitude: Number(ascLon.toFixed(2)), sign: ascInfo.sign, degreeInSign: ascInfo.degreeInSign },
    midheaven: { longitude: Number(mcLon.toFixed(2)), sign: mcInfo.sign, degreeInSign: mcInfo.degreeInSign },
    planets,
    aspects: aspects.slice(0, 14),
    transitsNow,
    elementBalance,
    ephemerisNote: "T\xEDnh to\xE1n theo ph\u01B0\u01A1ng tr\xECnh qu\u1EF9 \u0111\u1EA1o Kepler J2000.0 (Jean Meeus / Schlyter), sai s\u1ED1 x\u1EA5p x\u1EC9 \u2264 0.5\xB0\u20131\xB0 cho h\xE0nh tinh ngo\xE0i. Mang \xFD ngh\u0129a bi\u1EC3u t\u01B0\u1EE3ng v\u0103n h\xF3a, kh\xF4ng d\xF9ng \u0111\u1EC3 kh\u1EB3ng \u0111\u1ECBnh s\u1EF1 ki\u1EC7n khoa h\u1ECDc ch\u1EAFc ch\u1EAFn."
  };
}

// src/lib/calculations/timingRadar.ts
var TIMING_MODE_META = {
  expand: {
    vi: "M\u1EDF r\u1ED9ng",
    en: "Expand",
    descVi: "Thu\u1EADn l\u1EE3i v\u1EC1 m\u1EB7t bi\u1EC3u t\u01B0\u1EE3ng \u0111\u1EC3 kh\u1EDFi x\u01B0\u1EDBng k\u1EBF ho\u1EA1ch m\u1EDBi, h\u1ECDc h\u1ECFi v\xE0 k\u1EBFt n\u1ED1i.",
    descEn: "Symbolic alignment favoring new initiatives, outreach, and learning.",
    color: "#E5C76B",
    badgeClass: "border-[#D4AF37]/45 bg-[#D4AF37]/15 text-[#F8E8B0]"
  },
  focus: {
    vi: "T\u1EADp trung",
    en: "Focus",
    descVi: "Nh\u1ECBp \u0111\u1ED9 c\xE2n b\u1EB1ng \u0111\u1EC3 \u0111\xE0o s\xE2u chuy\xEAn m\xF4n, ho\xE0n thi\u1EC7n c\xF4ng vi\u1EC7c tr\u1ECDng t\xE2m.",
    descEn: "Balanced rhythm for deep execution and focused skill building.",
    color: "#7DD3FC",
    badgeClass: "border-sky-400/35 bg-sky-400/10 text-sky-200"
  },
  consolidate: {
    vi: "C\u1EE7ng c\u1ED1",
    en: "Consolidate",
    descVi: "\u01AFu ti\xEAn r\xE0 so\xE1t ng\xE2n s\xE1ch, t\u1ED1i \u01B0u quy tr\xECnh, gi\u1EEF nh\u1ECBp \u1ED5n \u0111\u1ECBnh v\xE0 ki\u1EC3m tra gi\u1EA3 \u0111\u1ECBnh.",
    descEn: "Ideal for reviewing budgets, tightening processes, and testing assumptions.",
    color: "#C4B5FD",
    badgeClass: "border-violet-400/35 bg-violet-400/10 text-violet-200"
  },
  rest: {
    vi: "Ngh\u1EC9 ng\u01A1i",
    en: "Rest",
    descVi: "Nh\u1ECBp ch\u1EADm ph\xF9 h\u1EE3p \u0111\u1EC3 chi\xEAm nghi\u1EC7m, n\u1EA1p l\u1EA1i n\u0103ng l\u01B0\u1EE3ng v\xE0 \u0111i\u1EC1u ch\u1EC9nh m\u1EE5c ti\xEAu.",
    descEn: "Gentler pacing suited for reflection, recovery, and recalibrating goals.",
    color: "#94A3B8",
    badgeClass: "border-slate-400/35 bg-slate-400/10 text-slate-200"
  }
};
var PERSONAL_MONTH_THEMES = {
  1: {
    score: 82,
    vi: "Kh\u1EDFi \u0111\u1EA7u & Ch\u1EE7 \u0111\u1ED9ng",
    en: "Initiation & Ownership",
    promptVi: "Ch\u1ECDn m\u1ED9t \u01B0u ti\xEAn duy nh\u1EA5t \u0111\u1EC3 kh\u1EDFi \u0111\u1ED9ng r\xF5 r\xE0ng k\xE8m m\u1ED1c ki\u1EC3m ch\u1EE9ng.",
    promptEn: "Choose one clear initiative to launch with a measurable checkpoint."
  },
  2: {
    score: 52,
    vi: "H\u1EE3p t\xE1c & L\u1EAFng nghe",
    en: "Cooperation & Listening",
    promptVi: "D\xE0nh th\u1EDDi gian \u0111\u1ED3ng b\u1ED9 k\u1EF3 v\u1ECDng v\u1EDBi \u0111\u1ED1i t\xE1c v\xE0 ki\xEAn nh\u1EABn quan s\xE1t.",
    promptEn: "Align expectations with collaborators and practice patient observation."
  },
  3: {
    score: 78,
    vi: "Di\u1EC5n \u0111\u1EA1t & S\xE1ng t\u1EA1o",
    en: "Expression & Creativity",
    promptVi: "Chia s\u1EBB \xFD t\u01B0\u1EDFng, tr\xECnh b\xE0y k\u1EBFt qu\u1EA3 h\u1ECDc t\u1EADp ho\u1EB7c l\xE0m m\u1EDBi c\xE1ch giao ti\u1EBFp.",
    promptEn: "Share ideas, present learnings, or refresh how you communicate."
  },
  4: {
    score: 56,
    vi: "N\u1EC1n t\u1EA3ng & K\u1EF7 lu\u1EADt",
    en: "Structure & Discipline",
    promptVi: "H\u1EC7 th\u1ED1ng h\xF3a l\u1ECBch l\xE0m vi\u1EC7c, r\xE0 so\xE1t t\xE0i ch\xEDnh c\xE1 nh\xE2n v\xE0 quy tr\xECnh l\xF5i.",
    promptEn: "Systemize workflows, review personal finances, and reinforce core habits."
  },
  5: {
    score: 74,
    vi: "Linh ho\u1EA1t & \u0110\u1ED5i m\u1EDBi",
    en: "Agility & Adaptation",
    promptVi: "Th\u1EED nghi\u1EC7m nh\u1ECF c\xF3 ki\u1EC3m so\xE1t v\xE0 s\u1EB5n s\xE0ng \u0111i\u1EC1u ch\u1EC9nh khi b\u1ED1i c\u1EA3nh thay \u0111\u1ED5i.",
    promptEn: "Run small controlled experiments and adapt thoughtfully to change."
  },
  6: {
    score: 64,
    vi: "Tr\xE1ch nhi\u1EC7m & H\xE0i h\xF2a",
    en: "Responsibility & Harmony",
    promptVi: "Ch\u0103m ch\xFAt ch\u1EA5t l\u01B0\u1EE3ng cam k\u1EBFt, gia \u0111\xECnh v\xE0 m\xF4i tr\u01B0\u1EDDng l\xE0m vi\u1EC7c b\u1EC1n v\u1EEFng.",
    promptEn: "Nurture key commitments, family ties, and a sustainable environment."
  },
  7: {
    score: 42,
    vi: "Chi\xEAm nghi\u1EC7m & Ph\xE2n t\xEDch",
    en: "Reflection & Analysis",
    promptVi: "T\u1EA1m ch\u1EADm l\u1EA1i \u0111\u1EC3 \u0111\u1ECDc s\xE2u, ki\u1EC3m ch\u1EE9ng l\u1EA1i gi\u1EA3 \u0111\u1ECBnh v\xE0 gi\u1EEF kh\xF4ng gian y\xEAn t\u0129nh.",
    promptEn: "Slow down to study deeply, audit assumptions, and protect quiet focus."
  },
  8: {
    score: 80,
    vi: "\u0110i\u1EC1u ph\u1ED1i & Gi\xE1 tr\u1ECB th\u1EF1c",
    en: "Execution & Real Value",
    promptVi: "T\u1EADp trung v\xE0o ch\u1EC9 s\u1ED1 hi\u1EC7u qu\u1EA3 th\u1EF1c t\u1EBF, qu\u1EA3n tr\u1ECB ngu\u1ED3n l\u1EF1c v\xE0 ra quy\u1EBFt \u0111\u1ECBnh r\xF5 r\xE0ng.",
    promptEn: "Prioritize measurable outcomes, resource allocation, and crisp decisions."
  },
  9: {
    score: 48,
    vi: "Kh\xE9p l\u1EA1i & Tinh g\u1ECDn",
    en: "Completion & Simplifying",
    promptVi: "Ho\xE0n t\u1EA5t vi\u1EC7c t\u1ED3n \u0111\u1ECDng, bu\xF4ng b\u1EDBt cam k\u1EBFt k\xE9m hi\u1EC7u qu\u1EA3 tr\u01B0\u1EDBc chu k\u1EF3 m\u1EDBi.",
    promptEn: "Close open loops and prune low-value commitments before the next cycle."
  }
};
function sumDigits(n) {
  return String(Math.abs(Math.trunc(n))).split("").reduce((acc, ch) => acc + Number(ch), 0);
}
function reduceTo1to9(n) {
  let v = Math.abs(Math.trunc(n));
  if (v === 0) return 9;
  while (v > 9) v = sumDigits(v);
  return v;
}
function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}
function isSixHarmony(a, b) {
  const pairs = [
    [0, 1],
    [2, 11],
    [3, 10],
    [4, 9],
    [5, 8],
    [6, 7]
  ];
  return pairs.some(([x, y]) => a === x && b === y || a === y && b === x);
}
function getAspectScore(diffSigns) {
  const d = Math.min(diffSigns, 12 - diffSigns);
  switch (d) {
    case 0:
      return { score: 70, vi: "Tr\xF9ng t\u1EE5 (0\xB0)", en: "Conjunction (0\xB0)" };
    case 2:
      return { score: 78, vi: "L\u1EE5c h\u1EE3p (60\xB0)", en: "Sextile (60\xB0)" };
    case 3:
      return { score: 42, vi: "Vu\xF4ng g\xF3c (90\xB0)", en: "Square (90\xB0)" };
    case 4:
      return { score: 86, vi: "Tam h\u1EE3p (120\xB0)", en: "Trine (120\xB0)" };
    case 6:
      return { score: 46, vi: "\u0110\u1ED1i \u0111\u1EC9nh (180\xB0)", en: "Opposition (180\xB0)" };
    default:
      return { score: 58, vi: "G\xF3c chuy\u1EC3n ti\u1EBFp", en: "Transitional" };
  }
}
function computeTimingRadar12Months(params) {
  const { birth, batTu, natal, startYear, startMonth = 1 } = params;
  const tz = birth.timezoneOffsetHours ?? 7;
  const solarBirth = birth.inputType === "lunar" ? convertLunarToSolar(birth.day, birth.month, birth.year, Boolean(birth.isLunarLeapMonth), tz) : { day: birth.day, month: birth.month, year: birth.year };
  const dayBranch = batTu.pillars.find((p) => p.key === "day")?.branchIdx ?? 0;
  const favorableSet = new Set(batTu.dayMaster.favorableElements);
  const cautionSet = new Set(batTu.dayMaster.cautionElements);
  const months = [];
  const modeCounts = {
    expand: 0,
    focus: 0,
    consolidate: 0,
    rest: 0
  };
  const enMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = 0; i < 12; i += 1) {
    const absMonth = startMonth - 1 + i;
    const year = startYear + Math.floor(absMonth / 12);
    const month = absMonth % 12 + 1;
    const jdMid = jdFromDate(15, month, year);
    const sunLon = getSunLongitudeDeg(jdMid, tz);
    const termIdx = getSolarTermIndex(jdMid, tz);
    const solarTermVi = SOLAR_TERM_NAMES[termIdx] ?? "";
    const solarMonth = Math.floor((sunLon - 315 + 360) % 360 / 30) + 1;
    const solarYear = month <= 2 && sunLon >= 270 && sunLon < 315 ? year - 1 : year;
    const yearStemIdx = ((solarYear - 4) % 10 + 10) % 10;
    const monthSB = getMonthStemBranchFromLunar(yearStemIdx, solarMonth);
    const monthPillarCanChi = getStemBranchLabel(monthSB.stem, monthSB.branch);
    const monthStemElement = STEM_ELEMENT[monthSB.stem];
    const monthBranchElement = BRANCH_ELEMENT[monthSB.branch];
    let eScore = 58;
    const eNotesVi = [];
    const eNotesEn = [];
    if (favorableSet.has(monthStemElement)) {
      eScore += 15;
      eNotesVi.push(`Thi\xEAn can ${monthStemElement} thu\u1EADn D\u1EE5ng th\u1EA7n`);
      eNotesEn.push(`Stem ${monthStemElement} supports favorable balance`);
    } else if (cautionSet.has(monthStemElement)) {
      eScore -= 13;
      eNotesVi.push(`Thi\xEAn can ${monthStemElement} c\u1EA7n \u0111i\u1EC1u ti\u1EBFt`);
      eNotesEn.push(`Stem ${monthStemElement} invites mindful pacing`);
    }
    if (favorableSet.has(monthBranchElement)) {
      eScore += 10;
      eNotesVi.push(`\u0110\u1ECBa chi ${monthBranchElement} b\u1ED5 tr\u1EE3`);
      eNotesEn.push(`Branch ${monthBranchElement} adds support`);
    } else if (cautionSet.has(monthBranchElement)) {
      eScore -= 8;
      eNotesVi.push(`\u0110\u1ECBa chi ${monthBranchElement} n\xEAn th\u1EADn tr\u1ECDng`);
      eNotesEn.push(`Branch ${monthBranchElement} invites caution`);
    }
    if (isSixHarmony(monthSB.branch, dayBranch)) {
      eScore += 10;
      eNotesVi.push("L\u1EE5c h\u1EE3p v\u1EDBi chi ng\xE0y sinh");
      eNotesEn.push("Six-Harmony with natal day branch");
    } else if (Math.abs(monthSB.branch - dayBranch) === 6) {
      eScore -= 10;
      eNotesVi.push("L\u1EE5c xung v\u1EDBi chi ng\xE0y (\u01B0u ti\xEAn linh ho\u1EA1t)");
      eNotesEn.push("Branch opposition (favor flexibility)");
    }
    const easternScore = clamp(eScore);
    const transitSignIdx = Math.floor((sunLon % 360 + 360) % 360 / 30);
    const transitSign = ZODIAC_SIGNS[transitSignIdx] ?? ZODIAC_SIGNS[0];
    const sunDiff = (transitSignIdx - natal.sunSign.index + 12) % 12;
    const ascDiff = (transitSignIdx - natal.ascendant.sign.index + 12) % 12;
    const sunAspect = getAspectScore(sunDiff);
    const ascAspect = getAspectScore(ascDiff);
    const westernScore = clamp(sunAspect.score * 0.7 + ascAspect.score * 0.3);
    const personalYear = reduceTo1to9(
      sumDigits(solarBirth.day) + sumDigits(solarBirth.month) + sumDigits(year)
    );
    const personalMonth = reduceTo1to9(personalYear + month);
    const nTheme = PERSONAL_MONTH_THEMES[personalMonth] ?? PERSONAL_MONTH_THEMES[1];
    const numerologyScore = clamp(nTheme.score);
    const compositeScore = clamp(
      easternScore * 0.4 + westernScore * 0.35 + numerologyScore * 0.25
    );
    const mode = compositeScore >= 72 ? "expand" : compositeScore >= 58 ? "focus" : compositeScore >= 45 ? "consolidate" : "rest";
    modeCounts[mode] += 1;
    const spread = Math.max(easternScore, westernScore, numerologyScore) - Math.min(easternScore, westernScore, numerologyScore);
    const agreement = spread <= 18 ? "high" : spread <= 32 ? "moderate" : "divergent";
    months.push({
      index: i,
      year,
      month,
      labelVi: `Th${month}/${String(year).slice(-2)}`,
      labelEn: `${enMonthNames[month - 1]} ${String(year).slice(-2)}`,
      solarTermVi,
      monthPillarCanChi,
      monthStemElement,
      monthBranchElement,
      easternScore,
      easternNoteVi: eNotesVi.length > 0 ? eNotesVi.join(" \xB7 ") : "T\u01B0\u01A1ng t\xE1c ng\u0169 h\xE0nh trung h\xF2a",
      easternNoteEn: eNotesEn.length > 0 ? eNotesEn.join(" \xB7 ") : "Neutral elemental balance",
      transitSignVi: transitSign.nameVi,
      transitSignEn: transitSign.nameEn,
      transitSymbol: transitSign.symbol,
      transitAspectVi: sunAspect.vi,
      transitAspectEn: sunAspect.en,
      westernScore,
      personalYear,
      personalMonth,
      numerologyScore,
      numerologyThemeVi: nTheme.vi,
      numerologyThemeEn: nTheme.en,
      compositeScore,
      mode,
      agreement,
      promptVi: nTheme.promptVi,
      promptEn: nTheme.promptEn
    });
  }
  const peakMonth = months.reduce(
    (best, cur) => cur.compositeScore > best.compositeScore ? cur : best
  );
  const restMonth = months.reduce(
    (low, cur) => cur.compositeScore < low.compositeScore ? cur : low
  );
  return {
    epistemicClass: "SYMBOLIC",
    startYear,
    startMonth,
    months,
    peakMonth,
    restMonth,
    modeCounts
  };
}

// src/lib/forecast/metrics.ts
function clampProb(p) {
  return Math.min(1 - 1e-6, Math.max(1e-6, p));
}
function wilsonCI95(successes, total) {
  if (total <= 0) return null;
  const z2 = 1.959964;
  const p = successes / total;
  const z22 = z2 * z2;
  const denom = 1 + z22 / total;
  const center = (p + z22 / (2 * total)) / denom;
  const margin = z2 * Math.sqrt((p * (1 - p) + z22 / (4 * total)) / total) / denom;
  return [
    Number(Math.max(0, center - margin).toFixed(4)),
    Number(Math.min(1, center + margin).toFixed(4))
  ];
}
function evaluatePredictions(records) {
  const totalPredictions = records.length;
  let pendingCount = 0;
  let insufficientDataCount = 0;
  const verified = [];
  for (const r of records) {
    if (!r.outcome) {
      pendingCount += 1;
      continue;
    }
    if (r.outcome.status === "INSUFFICIENT_DATA") {
      insufficientDataCount += 1;
      continue;
    }
    if (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED") {
      verified.push({
        p: Math.min(1, Math.max(0, r.predictionProbability)),
        baseP: Math.min(1, Math.max(0, r.baselineProbability ?? 0.5)),
        y: r.outcome.status === "SUCCEEDED" ? 1 : 0
      });
    }
  }
  const verifiedCount = verified.length;
  const succeededCount = verified.filter((v) => v.y === 1).length;
  const failedCount = verifiedCount - succeededCount;
  const warnings = [];
  if (verifiedCount === 0) {
    warnings.push("Ch\u01B0a c\xF3 d\u1EF1 b\xE1o n\xE0o \u0111\u1EBFn h\u1EA1n v\xE0 \u0111\u01B0\u1EE3c x\xE1c minh th\u1EF1c t\u1EBF \u0111\u1EC3 t\xEDnh \u0111i\u1EC3m ch\xEDnh x\xE1c.");
  } else if (verifiedCount < 10) {
    warnings.push(
      `K\xEDch th\u01B0\u1EDBc m\u1EABu nh\u1ECF (n = ${verifiedCount}). C\xE1c ch\u1EC9 s\u1ED1 Brier Score, Log Loss v\xE0 Calibration ch\u1EC9 mang t\xEDnh tham kh\u1EA3o s\u01A1 b\u1ED9.`
    );
  }
  if (verifiedCount === 0) {
    return {
      totalPredictions,
      pendingCount,
      insufficientDataCount,
      verifiedCount: 0,
      succeededCount: 0,
      failedCount: 0,
      brierScore: null,
      baselineBrierScore: null,
      brierSkillScore: null,
      logLoss: null,
      expectedCalibrationError: null,
      precisionAt50: null,
      recallAt50: null,
      accuracyAt50: null,
      accuracyCI95: null,
      calibrationBins: buildEmptyBins(),
      warnings
    };
  }
  let brierSum = 0;
  let baselineBrierSum = 0;
  let logLossSum = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const item of verified) {
    brierSum += (item.p - item.y) ** 2;
    baselineBrierSum += (item.baseP - item.y) ** 2;
    const pc = clampProb(item.p);
    logLossSum += -(item.y * Math.log(pc) + (1 - item.y) * Math.log(1 - pc));
    const predPos = item.p >= 0.5 ? 1 : 0;
    if (predPos === 1 && item.y === 1) tp += 1;
    else if (predPos === 1 && item.y === 0) fp += 1;
    else if (predPos === 0 && item.y === 1) fn += 1;
    else tn += 1;
  }
  const brierScore = Number((brierSum / verifiedCount).toFixed(4));
  const baselineBrierScore = Number((baselineBrierSum / verifiedCount).toFixed(4));
  const brierSkillScore = baselineBrierScore > 0 ? Number((1 - brierScore / baselineBrierScore).toFixed(4)) : null;
  const logLoss = Number((logLossSum / verifiedCount).toFixed(4));
  const precisionAt50 = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(4)) : null;
  const recallAt50 = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(4)) : null;
  const accuracyAt50 = Number(((tp + tn) / verifiedCount).toFixed(4));
  const accuracyCI95 = wilsonCI95(tp + tn, verifiedCount);
  const calibrationBins = buildEmptyBins();
  for (const item of verified) {
    const idx = Math.min(4, Math.floor(item.p * 5));
    const bin = calibrationBins[idx];
    bin.count += 1;
    bin.meanPredicted += item.p;
    bin.observedFrequency += item.y;
  }
  let ece = 0;
  for (const bin of calibrationBins) {
    if (bin.count > 0) {
      bin.meanPredicted = Number((bin.meanPredicted / bin.count).toFixed(4));
      bin.observedFrequency = Number((bin.observedFrequency / bin.count).toFixed(4));
      ece += bin.count / verifiedCount * Math.abs(bin.meanPredicted - bin.observedFrequency);
    }
  }
  return {
    totalPredictions,
    pendingCount,
    insufficientDataCount,
    verifiedCount,
    succeededCount,
    failedCount,
    brierScore,
    baselineBrierScore,
    brierSkillScore,
    logLoss,
    expectedCalibrationError: Number(ece.toFixed(4)),
    precisionAt50,
    recallAt50,
    accuracyAt50,
    accuracyCI95,
    calibrationBins,
    warnings
  };
}
function buildEmptyBins() {
  return [
    { binLabel: "0\u201320%", rangeStart: 0, rangeEnd: 0.2, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "20\u201340%", rangeStart: 0.2, rangeEnd: 0.4, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "40\u201360%", rangeStart: 0.4, rangeEnd: 0.6, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "60\u201380%", rangeStart: 0.6, rangeEnd: 0.8, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "80\u2013100%", rangeStart: 0.8, rangeEnd: 1, count: 0, meanPredicted: 0, observedFrequency: 0 }
  ];
}
var CATEGORY_LABELS_VI = {
  career: "S\u1EF1 nghi\u1EC7p",
  finance: "T\xE0i ch\xEDnh c\xE1 nh\xE2n",
  learning: "H\u1ECDc t\u1EADp & K\u1EF9 n\u0103ng",
  habit: "Th\xF3i quen & K\u1EF7 lu\u1EADt",
  relationship: "M\u1ED1i quan h\u1EC7",
  project: "D\u1EF1 \xE1n m\u1EE5c ti\xEAu",
  other: "Kh\xE1c"
};

// src/lib/forecast/calibration.ts
var CATEGORY_LABELS_EN = {
  career: "Career",
  finance: "Personal Finance",
  learning: "Learning & Skills",
  habit: "Habits & Discipline",
  relationship: "Relationships",
  project: "Project Goals",
  other: "Other"
};
function classifyBias(verifiedCount, bias) {
  if (verifiedCount < 2 || bias === null) return "insufficient_data";
  if (bias > 0.08) return "overconfident";
  if (bias < -0.08) return "underconfident";
  return "calibrated";
}
function getTier(verifiedCount) {
  if (verifiedCount >= 20) {
    return {
      tier: "master",
      vi: "Nh\xE0 d\u1EF1 b\xE1o k\u1EF7 lu\u1EADt",
      en: "Disciplined Forecaster",
      next: null
    };
  }
  if (verifiedCount >= 5) {
    return {
      tier: "calibrator",
      vi: "Ng\u01B0\u1EDDi hi\u1EC7u chu\u1EA9n",
      en: "Active Calibrator",
      next: 20
    };
  }
  if (verifiedCount >= 1) {
    return {
      tier: "observer",
      vi: "Ng\u01B0\u1EDDi quan s\xE1t",
      en: "Observer",
      next: 5
    };
  }
  return {
    tier: "init",
    vi: "Kh\u1EDFi t\u1EA1o",
    en: "Initializing",
    next: 1
  };
}
function computeCalibrationPassport(records) {
  const summary = evaluatePredictions(records);
  const validSha256Count = records.filter((r) => /^[a-f0-9]{64}$/i.test(r.integrityHash || "")).length;
  const tierInfo = getTier(summary.verifiedCount);
  const verifiedItems = records.filter((r) => r.outcome && (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED")).map((r) => ({
    p: Math.min(1, Math.max(0, r.predictionProbability)),
    y: r.outcome.status === "SUCCEEDED" ? 1 : 0
  }));
  let meanPredictedVerified = null;
  let observedBaseRate = null;
  let bias = null;
  let sharpness = null;
  let resolution = null;
  if (verifiedItems.length > 0) {
    const n = verifiedItems.length;
    const sumP = verifiedItems.reduce((a, x) => a + x.p, 0);
    const sumY = verifiedItems.reduce((a, x) => a + x.y, 0);
    meanPredictedVerified = Number((sumP / n).toFixed(4));
    observedBaseRate = Number((sumY / n).toFixed(4));
    bias = Number((meanPredictedVerified - observedBaseRate).toFixed(4));
    const sharpSum = verifiedItems.reduce(
      (a, x) => a + (x.p - observedBaseRate) ** 2,
      0
    );
    sharpness = Number((sharpSum / n).toFixed(4));
    let resSum = 0;
    for (const bin of summary.calibrationBins) {
      if (bin.count > 0) {
        resSum += bin.count / n * (bin.observedFrequency - observedBaseRate) ** 2;
      }
    }
    resolution = Number(resSum.toFixed(4));
  }
  const byCat = /* @__PURE__ */ new Map();
  for (const r of records) {
    const list = byCat.get(r.predictionCategory) ?? [];
    list.push(r);
    byCat.set(r.predictionCategory, list);
  }
  const domains = [];
  for (const [category, list] of byCat.entries()) {
    const evalCat = evaluatePredictions(list);
    const vItems = list.filter(
      (r) => r.outcome && (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED")
    );
    const catMeanP = vItems.length > 0 ? Number(
      (vItems.reduce((a, r) => a + r.predictionProbability, 0) / vItems.length).toFixed(4)
    ) : null;
    const catObs = evalCat.verifiedCount > 0 ? Number((evalCat.succeededCount / evalCat.verifiedCount).toFixed(4)) : null;
    const catBias = catMeanP !== null && catObs !== null ? Number((catMeanP - catObs).toFixed(4)) : null;
    domains.push({
      category,
      labelVi: CATEGORY_LABELS_VI[category] ?? category,
      labelEn: CATEGORY_LABELS_EN[category] ?? category,
      total: list.length,
      verified: evalCat.verifiedCount,
      pending: evalCat.pendingCount,
      brierScore: evalCat.brierScore,
      baselineBrierScore: evalCat.baselineBrierScore,
      brierSkillScore: evalCat.brierSkillScore,
      meanPredicted: catMeanP,
      observedRate: catObs,
      bias: catBias,
      status: classifyBias(evalCat.verifiedCount, catBias)
    });
  }
  domains.sort((a, b) => b.verified - a.verified || b.total - a.total);
  const eligibleDomains = domains.filter((d) => d.verified >= 2 && d.bias !== null);
  const mostOverconfidentDomain = eligibleDomains.filter((d) => (d.bias ?? 0) > 0.08).sort((a, b) => (b.bias ?? 0) - (a.bias ?? 0))[0] ?? null;
  const bestCalibratedDomain = eligibleDomains.filter((d) => d.brierScore !== null).sort((a, b) => (a.brierScore ?? 1) - (b.brierScore ?? 1))[0] ?? null;
  return {
    summary,
    meanPredictedVerified,
    observedBaseRate,
    bias,
    biasStatus: classifyBias(summary.verifiedCount, bias),
    sharpness,
    resolution,
    passportTier: tierInfo.tier,
    tierLabelVi: tierInfo.vi,
    tierLabelEn: tierInfo.en,
    nextTierTarget: tierInfo.next,
    validSha256Count,
    domains,
    mostOverconfidentDomain,
    bestCalibratedDomain
  };
}

// src/lib/notifications/smartEngine.ts
var DEFAULT_NOTIFICATION_PREFERENCES = {
  pushEnabled: false,
  predictionDue: true,
  solarTerm: true,
  calibrationCheck: true,
  profileNudge: true,
  adminAnnouncements: true,
  quietHoursEnabled: true,
  quietStartHour: 22,
  quietEndHour: 7,
  preferredHour: 8,
  maxDailyAlerts: 3,
  updatedAt: (/* @__PURE__ */ new Date(0)).toISOString()
};
function isWithinQuietHours(hour, prefs) {
  if (!prefs.quietHoursEnabled) return false;
  const h = (Math.floor(hour) % 24 + 24) % 24;
  const start = (Math.floor(prefs.quietStartHour) % 24 + 24) % 24;
  const end = (Math.floor(prefs.quietEndHour) % 24 + 24) % 24;
  if (start === end) return false;
  if (start < end) {
    return h >= start && h < end;
  }
  return h >= start || h < end;
}
var PRIORITY_RANK = {
  high: 3,
  normal: 2,
  low: 1
};
function dayDiffUtc(fromIso, dueDateStr) {
  const parsed = Date.parse(dueDateStr);
  if (Number.isNaN(parsed)) return null;
  const startUtc = Date.UTC(fromIso.getUTCFullYear(), fromIso.getUTCMonth(), fromIso.getUTCDate());
  const due = new Date(parsed);
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  return Math.round((dueUtc - startUtc) / 864e5);
}
function buildPersonalizedNotifications(input) {
  const now = input.now ?? /* @__PURE__ */ new Date();
  const prefs = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...input.preferences ?? {}
  };
  const existing = input.existingDedupeKeys ?? /* @__PURE__ */ new Set();
  const nowIso = now.toISOString();
  const ymKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const candidates = [];
  const pushCandidate = (item) => {
    if (existing.has(item.dedupeKey)) return;
    candidates.push({
      ...item,
      userId: input.userId,
      createdAt: nowIso,
      readAt: null,
      dismissedAt: null,
      senderRole: "system"
    });
  };
  if (prefs.predictionDue) {
    for (const p of input.predictions) {
      if (p.outcome) continue;
      const daysLeft = dayDiffUtc(now, p.targetDueDate);
      if (daysLeft === null) continue;
      const shortEvent = p.targetEvent.length > 72 ? `${p.targetEvent.slice(0, 69)}\u2026` : p.targetEvent;
      if (daysLeft < 0) {
        pushCandidate({
          category: "prediction_due",
          priority: "high",
          titleVi: "D\u1EF1 b\xE1o \u0111\xE3 \u0111\u1EBFn h\u1EA1n x\xE1c minh",
          titleEn: "Forecast ready for verification",
          bodyVi: `"${shortEvent}" \u0111\xE3 qu\xE1 h\u1EA1n ${Math.abs(daysLeft)} ng\xE0y. H\xE3y x\xE1c minh k\u1EBFt qu\u1EA3 th\u1EADt trong S\u1ED5 c\xE1i \u0111\u1EC3 gi\u1EEF \u0111i\u1EC3m Brier ch\xEDnh x\xE1c.`,
          bodyEn: `"${shortEvent}" is ${Math.abs(daysLeft)} day(s) past due. Verify the real outcome in the Ledger.`,
          targetScreen: "ledger",
          dedupeKey: `pred-overdue:${p.predictionId}:${ymKey}`
        });
      } else if (daysLeft === 0) {
        pushCandidate({
          category: "prediction_due",
          priority: "high",
          titleVi: "H\xF4m nay \u0111\u1EBFn h\u1EA1n ki\u1EC3m ch\u1EE9ng d\u1EF1 b\xE1o",
          titleEn: "Forecast due today",
          bodyVi: `H\xF4m nay l\xE0 m\u1ED1c ki\u1EC3m ch\u1EE9ng cho "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          bodyEn: `Today is the verification date for "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          targetScreen: "ledger",
          dedupeKey: `pred-due-today:${p.predictionId}`
        });
      } else if (daysLeft <= 7) {
        pushCandidate({
          category: "prediction_due",
          priority: "normal",
          titleVi: `C\xF2n ${daysLeft} ng\xE0y \u0111\u1EBFn h\u1EA1n d\u1EF1 b\xE1o`,
          titleEn: `Forecast due in ${daysLeft} day(s)`,
          bodyVi: `Chu\u1EA9n b\u1ECB d\u1EEF ki\u1EC7n \u0111\u1ED1i chi\u1EBFu cho "${shortEvent}" (h\u1EA1n ${p.targetDueDate.slice(0, 10)}).`,
          bodyEn: `Prepare objective evidence for "${shortEvent}" (due ${p.targetDueDate.slice(0, 10)}).`,
          targetScreen: "ledger",
          dedupeKey: `pred-due-7d:${p.predictionId}`
        });
      }
    }
  }
  if (prefs.solarTerm && input.birth && input.batTu && input.natal) {
    const radar = computeTimingRadar12Months({
      birth: input.birth,
      batTu: input.batTu,
      natal: input.natal,
      startYear: now.getUTCFullYear(),
      startMonth: now.getUTCMonth() + 1
    });
    const cur = radar.months[0];
    if (cur) {
      const modeMeta = TIMING_MODE_META[cur.mode];
      pushCandidate({
        category: "solar_term",
        priority: "normal",
        titleVi: `Nh\u1ECBp th\xE1ng ${cur.month}/${cur.year}: ${modeMeta.vi}`,
        titleEn: `Monthly rhythm (${cur.labelEn}): ${modeMeta.en}`,
        bodyVi: `L\u01B0u nguy\u1EC7t ${cur.monthPillarCanChi} \xB7 Ti\u1EBFt ${cur.solarTermVi} \xB7 ${cur.transitSymbol} ${cur.transitSignVi} \xB7 Th\xE1ng c\xE1 nh\xE2n #${cur.personalMonth} (${cur.compositeScore}/100, l\u1EDBp bi\u1EC3u t\u01B0\u1EE3ng).`,
        bodyEn: `${cur.monthPillarCanChi} \xB7 ${cur.transitSymbol} ${cur.transitSignEn} \xB7 Personal Month #${cur.personalMonth} (${cur.compositeScore}/100, symbolic layer).`,
        targetScreen: "timing-radar",
        dedupeKey: `solar-rhythm:${cur.year}-${String(cur.month).padStart(2, "0")}`
      });
    }
  }
  if (prefs.calibrationCheck && input.predictions.length > 0) {
    const passport = computeCalibrationPassport(input.predictions);
    if (passport.summary.verifiedCount >= 2 && passport.biasStatus === "overconfident") {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: "calibration_check",
        priority: "normal",
        titleVi: "Ph\xE1t hi\u1EC7n xu h\u01B0\u1EDBng t\u1EF1 tin qu\xE1 m\u1EE9c",
        titleEn: "Overconfidence trend detected",
        bodyVi: `X\xE1c su\u1EA5t b\u1EA1n g\xE1n \u0111ang cao h\u01A1n th\u1EF1c t\u1EBF kho\u1EA3ng ${gap} \u0111i\u1EC3m %. M\u1EDF H\u1ED9 chi\u1EBFu Hi\u1EC7u chu\u1EA9n \u0111\u1EC3 xem l\u0129nh v\u1EF1c c\u1EA7n \u0111i\u1EC1u ch\u1EC9nh.`,
        bodyEn: `Your average forecast exceeds observed outcomes by ~${gap} pts. Review your Calibration Passport.`,
        targetScreen: "calibration",
        dedupeKey: `cal-overconf:${ymKey}:${passport.summary.verifiedCount}`
      });
    } else if (passport.summary.verifiedCount >= 2 && passport.biasStatus === "underconfident") {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: "calibration_check",
        priority: "normal",
        titleVi: "Xu h\u01B0\u1EDBng \u0111\xE1nh gi\xE1 th\u1EADn tr\u1ECDng qu\xE1 m\u1EE9c",
        titleEn: "Underconfidence trend detected",
        bodyVi: `T\u1EF7 l\u1EC7 th\xE0nh c\xF4ng th\u1EF1c t\u1EBF \u0111ang cao h\u01A1n d\u1EF1 b\xE1o kho\u1EA3ng ${gap} \u0111i\u1EC3m %. M\u1EDF H\u1ED9 chi\u1EBFu Hi\u1EC7u chu\u1EA9n \u0111\u1EC3 tinh ch\u1EC9nh.`,
        bodyEn: `Actual hit rate exceeds your forecasts by ~${gap} pts. Open Calibration Passport to refine.`,
        targetScreen: "calibration",
        dedupeKey: `cal-underconf:${ymKey}:${passport.summary.verifiedCount}`
      });
    }
  }
  if (prefs.profileNudge) {
    if (!input.birth) {
      pushCandidate({
        category: "profile_nudge",
        priority: "low",
        titleVi: "Ho\xE0n thi\u1EC7n d\u1EEF li\u1EC7u sinh \u0111\u1EC3 m\u1EDF Nh\u1ECBp 12 th\xE1ng",
        titleEn: "Add birth data to unlock Timing Radar",
        bodyVi: "Nh\u1EADp ng\xE0y gi\u1EDD v\xE0 n\u01A1i sinh th\u1EADt \u0111\u1EC3 h\u1EC7 th\u1ED1ng t\xEDnh ch\xEDnh x\xE1c B\xE1t T\u1EF1, T\u1EED Vi, Chi\xEAm tinh v\xE0 nh\u1EAFc ti\u1EBFt kh\xED c\xE1 nh\xE2n.",
        bodyEn: "Enter real birth details to compute accurate charts and monthly solar-term reminders.",
        targetScreen: "birth-input",
        dedupeKey: `nudge-birth:${ymKey}`
      });
    } else if (!input.hasBigFive) {
      pushCandidate({
        category: "profile_nudge",
        priority: "low",
        titleVi: "B\u1ED5 sung kh\u1EA3o s\xE1t t\xE2m l\xFD Big Five",
        titleEn: "Complete Big Five assessment",
        bodyVi: "Th\xEAm h\u1ED3 s\u01A1 t\xE2m l\xFD gi\xFAp t\u0103ng chi\u1EC1u s\xE2u \u0111\u1ED1i chi\u1EBFu gi\u1EEFa t\xEDnh c\xE1ch th\u1EF1c t\u1EBF v\xE0 c\xE1c h\u1EC7 th\u1ED1ng bi\u1EC3u t\u01B0\u1EE3ng.",
        bodyEn: "Adding Big Five traits deepens cross-system reflection accuracy.",
        targetScreen: "psychology",
        dedupeKey: `nudge-bigfive:${ymKey}`
      });
    }
  }
  const cap = Math.max(1, Math.min(5, Math.floor(prefs.maxDailyAlerts || 3)));
  return candidates.sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]).slice(0, cap);
}
function isValidPushEndpointUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.length > 2048) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (host === "::1" || host.startsWith("[") || host.startsWith("fe80:")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split(".").map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return false;
    if (parts[0] === 169 && parts[1] === 254) return false;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    if (parts[0] === 192 && parts[1] === 168) return false;
  }
  if (parsed.port && parsed.port !== "443") return false;
  return true;
}

// server/db.ts
var SYSTEM_ADMIN_EMAIL = "prof.toan@gmail.com";
function isSystemAdmin(user) {
  if (!user) return false;
  return user.role === "admin" && user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
}
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
var DATA_DIR = IS_SERVERLESS ? path.join("/tmp", "thien-menh-data") : path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DATA_DIR, "thien_menh_store.json");
var ephemeralSigningKey = null;
function getRawStableSecret() {
  return process.env.SESSION_SECRET?.trim() || process.env.VAPID_PRIVATE_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || null;
}
function hasStableSessionSecret() {
  return Boolean(getRawStableSecret());
}
function getSessionSigningKey() {
  const raw = getRawStableSecret();
  if (raw) {
    return crypto.createHash("sha256").update(`tm-session-v1:${raw}`).digest();
  }
  if (!ephemeralSigningKey) {
    ephemeralSigningKey = crypto.randomBytes(32);
  }
  return ephemeralSigningKey;
}
function signSessionToken(user, ttlMs = 7 * 24 * 3600 * 1e3) {
  const now = Date.now();
  const exp = now + ttlMs;
  const isAllowedAdmin = user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
  const payload = {
    sub: user.id,
    email: user.email.trim().toLowerCase(),
    fullName: user.fullName,
    role: isAllowedAdmin ? "admin" : "user",
    authProvider: user.authProvider ?? "password",
    emailVerified: Boolean(user.emailVerified),
    avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
    iat: now,
    exp,
    jti: crypto.randomUUID()
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto.createHmac("sha256", getSessionSigningKey()).update(`tm1.${bodyB64}`).digest("base64url");
  return {
    token: `tm1.${bodyB64}.${sigB64}`,
    expIso: new Date(exp).toISOString()
  };
}
function verifySignedSessionToken(rawToken) {
  if (!rawToken.startsWith("tm1.")) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [, bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac("sha256", getSessionSigningKey()).update(`tm1.${bodyB64}`).digest();
  let providedSig;
  try {
    providedSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, "base64url").toString("utf8"));
    if (typeof parsed.sub !== "string" || typeof parsed.email !== "string" || typeof parsed.exp !== "number" || typeof parsed.jti !== "string") {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    const emailNorm = parsed.email.trim().toLowerCase();
    const emailVerified = Boolean(parsed.emailVerified);
    const isAllowedAdmin = emailNorm === SYSTEM_ADMIN_EMAIL && emailVerified;
    return {
      sub: parsed.sub,
      email: emailNorm,
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : emailNorm.split("@")[0],
      role: isAllowedAdmin ? "admin" : "user",
      authProvider: parsed.authProvider === "google" ? "google" : "password",
      emailVerified,
      avatarUrl: sanitizeAvatarUrl(parsed.avatarUrl),
      iat: typeof parsed.iat === "number" ? parsed.iat : Date.now(),
      exp: parsed.exp,
      jti: parsed.jti
    };
  } catch {
    return null;
  }
}
function ensureEmptyState() {
  return {
    users: [],
    sessions: [],
    revokedTokenIds: [],
    birthProfiles: [],
    bigFive: {},
    behaviors: {},
    predictions: [],
    councilSessions: [],
    auditLogs: [],
    visitEvents: [],
    notifications: [],
    notificationPrefs: {},
    pushSubscriptions: []
  };
}
var stateCache = null;
function loadState() {
  if (stateCache) return stateCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      const loaded = {
        ...ensureEmptyState(),
        ...parsed
      };
      for (const u of loaded.users) {
        const isAllowedAdmin = u.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(u.emailVerified);
        u.role = isAllowedAdmin ? "admin" : "user";
        if (!u.status) u.status = "active";
      }
      stateCache = loaded;
      return stateCache;
    }
  } catch (err) {
    console.error("Failed to read store file, initializing clean state:", err);
  }
  stateCache = ensureEmptyState();
  return stateCache;
}
function saveState(state) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmpFile, DB_FILE);
  stateCache = state;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function computePredictionIntegrityHash(p) {
  const canonical = JSON.stringify({
    id: p.predictionId,
    u: p.userId,
    event: p.targetEvent,
    def: p.successDefinition,
    prob: Number(p.predictionProbability.toFixed(6)),
    base: Number(p.baselineProbability.toFixed(6)),
    due: p.targetDueDate,
    lockedAt: p.lockedAt,
    model: p.modelVersion
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}
function sanitizeAvatarUrl(url) {
  if (!url || typeof url !== "string") return void 0;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return void 0;
    return parsed.toString();
  } catch {
    return void 0;
  }
}
function toPublicUser(u) {
  const { passwordHash: _ignored, googleSub: _ignoredSub, ...rest } = u;
  return rest;
}
function logAudit(state, userId, action, entityType, entityId, summary) {
  state.auditLogs.unshift({
    id: crypto.randomUUID(),
    userId,
    action,
    entityType,
    entityId,
    summary,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (state.auditLogs.length > 500) {
    state.auditLogs = state.auditLogs.slice(0, 500);
  }
}
function createUser(email, password, fullName, consentAccepted = false) {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  if (normalized === SYSTEM_ADMIN_EMAIL) {
    throw new Error("RESERVED_ADMIN_EMAIL");
  }
  if (state.users.some((u) => u.email === normalized)) {
    throw new Error("EMAIL_EXISTS");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const storedUser = {
    id: crypto.randomUUID(),
    email: normalized,
    fullName: fullName.trim(),
    role: "user",
    status: "active",
    authProvider: "password",
    createdAt: now,
    lastActiveAt: now,
    preferredLanguage: "vi",
    passwordHash: hashPassword(password),
    consent: {
      storeBirthData: consentAccepted,
      storeAssessmentData: consentAccepted,
      personalIntelligenceMemory: consentAccepted,
      aiCouncilProcessing: consentAccepted,
      updatedAt: now
    }
  };
  state.users.push(storedUser);
  const { token: rawToken, expIso: exp } = signSessionToken(storedUser);
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: storedUser.id,
    createdAt: now,
    expiresAt: exp
  });
  logAudit(state, storedUser.id, "USER_REGISTERED", "user", storedUser.id, "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n ng\u01B0\u1EDDi d\xF9ng m\u1EDBi.");
  saveState(state);
  return { user: toPublicUser(storedUser), token: rawToken };
}
function loginUser(email, password) {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  const found = state.users.find((u) => u.email === normalized);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    return null;
  }
  if (found.status === "suspended") {
    throw new Error("ACCOUNT_SUSPENDED");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  found.lastActiveAt = now;
  found.role = found.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(found.emailVerified) ? "admin" : "user";
  const { token: rawToken, expIso: exp } = signSessionToken(found);
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp
  });
  logAudit(state, found.id, "USER_LOGIN", "user", found.id, "\u0110\u0103ng nh\u1EADp th\xE0nh c\xF4ng.");
  saveState(state);
  return { user: toPublicUser(found), token: rawToken };
}
function loginOrCreateGoogleUser(params) {
  const state = loadState();
  const normalized = params.email.trim().toLowerCase();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const safeAvatar = sanitizeAvatarUrl(params.avatarUrl);
  let found = state.users.find(
    (u) => u.googleSub && u.googleSub === params.googleSub || u.email === normalized
  );
  let isNewUser = false;
  const isAdminEmail = normalized === SYSTEM_ADMIN_EMAIL && params.emailVerified;
  if (!found) {
    isNewUser = true;
    const storedUser = {
      id: crypto.randomUUID(),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split("@")[0],
      role: isAdminEmail ? "admin" : "user",
      status: "active",
      authProvider: "google",
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      lastActiveAt: now,
      preferredLanguage: "vi",
      passwordHash: "",
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: now
      }
    };
    state.users.push(storedUser);
    found = storedUser;
    logAudit(
      state,
      storedUser.id,
      "USER_GOOGLE_REGISTERED",
      "user",
      storedUser.id,
      isAdminEmail ? "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng qua Google (Gmail) x\xE1c th\u1EF1c." : "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n b\u1EB1ng Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
    );
  } else {
    if (found.status === "suspended" && !isAdminEmail) {
      throw new Error("ACCOUNT_SUSPENDED");
    }
    found.authProvider = "google";
    found.googleSub = params.googleSub;
    found.emailVerified = params.emailVerified || found.emailVerified;
    found.role = isAdminEmail ? "admin" : "user";
    found.lastActiveAt = now;
    if (safeAvatar) {
      found.avatarUrl = safeAvatar;
    }
    if (!found.fullName && params.fullName.trim()) {
      found.fullName = params.fullName.trim();
    }
    logAudit(
      state,
      found.id,
      "USER_GOOGLE_LOGIN",
      "user",
      found.id,
      "\u0110\u0103ng nh\u1EADp tr\u1EF1c ti\u1EBFp b\u1EB1ng Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
    );
  }
  const { token: rawToken, expIso: exp } = signSessionToken(found);
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp
  });
  saveState(state);
  return { user: toPublicUser(found), token: rawToken, isNewUser };
}
function getUserByToken(rawToken) {
  if (!rawToken) return null;
  const state = loadState();
  if (rawToken.startsWith("tm1.")) {
    const payload = verifySignedSessionToken(rawToken);
    if (!payload) return null;
    const now = Date.now();
    const revoked = state.revokedTokenIds ?? [];
    if (revoked.some((r) => r.jti === payload.jti && r.exp > now)) {
      return null;
    }
    let user2 = state.users.find((u) => u.id === payload.sub || u.email === payload.email);
    if (user2) {
      if (user2.status === "suspended") return null;
      const isAllowedAdmin = user2.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user2.emailVerified);
      user2.role = isAllowedAdmin ? "admin" : "user";
      return toPublicUser(user2);
    }
    const nowIso = new Date(now).toISOString();
    const rehydrated = {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role,
      status: "active",
      authProvider: payload.authProvider,
      avatarUrl: payload.avatarUrl,
      emailVerified: payload.emailVerified,
      createdAt: new Date(payload.iat).toISOString(),
      lastActiveAt: nowIso,
      preferredLanguage: "vi",
      passwordHash: "",
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: nowIso
      }
    };
    state.users.push(rehydrated);
    saveState(state);
    return toPublicUser(rehydrated);
  }
  const th = hashToken(rawToken);
  const sess = state.sessions.find((s) => s.tokenHash === th);
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() <= Date.now()) {
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId);
  if (!user || user.status === "suspended") return null;
  return toPublicUser(user);
}
function logoutToken(rawToken) {
  if (!rawToken) return;
  const state = loadState();
  if (rawToken.startsWith("tm1.")) {
    const payload = verifySignedSessionToken(rawToken);
    if (payload) {
      const now = Date.now();
      const kept = (state.revokedTokenIds ?? []).filter((r) => r.exp > now);
      kept.push({ jti: payload.jti, exp: payload.exp });
      state.revokedTokenIds = kept.slice(-1e3);
    }
  }
  const th = hashToken(rawToken);
  state.sessions = state.sessions.filter((s) => s.tokenHash !== th);
  saveState(state);
}
function getUserWorkspace(userId) {
  const state = loadState();
  return {
    birthProfile: state.birthProfiles.find((b) => b.userId === userId) ?? null,
    bigFive: state.bigFive[userId] ?? null,
    behavior: state.behaviors[userId] ?? null,
    predictions: state.predictions.filter((p) => p.userId === userId),
    councilSessions: state.councilSessions.filter((c) => c.userId === userId),
    auditLogs: state.auditLogs.filter((a) => a.userId === userId).slice(0, 50)
  };
}
function upsertBirthProfile(userId, profile) {
  const state = loadState();
  const existingIdx = state.birthProfiles.findIndex((b) => b.userId === userId);
  const record = {
    ...profile,
    id: existingIdx >= 0 ? state.birthProfiles[existingIdx].id : crypto.randomUUID(),
    userId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (existingIdx >= 0) {
    state.birthProfiles[existingIdx] = record;
  } else {
    state.birthProfiles.push(record);
  }
  logAudit(state, userId, "BIRTH_PROFILE_SAVED", "birth_profile", record.id, `C\u1EADp nh\u1EADt h\u1ED3 s\u01A1 sinh (${record.day}/${record.month}/${record.year}).`);
  saveState(state);
  return record;
}
function saveBigFive(userId, scores) {
  const state = loadState();
  state.bigFive[userId] = scores;
  logAudit(state, userId, "BIG_FIVE_COMPLETED", "assessment", userId, "Ho\xE0n t\u1EA5t kh\u1EA3o s\xE1t Big Five (mini-15).");
  saveState(state);
  return scores;
}
function saveBehavior(userId, behavior) {
  const state = loadState();
  state.behaviors[userId] = behavior;
  logAudit(state, userId, "BEHAVIOR_UPDATED", "behavior", userId, "C\u1EADp nh\u1EADt h\u1ED3 s\u01A1 h\xE0nh vi & n\u0103ng l\u1EF1c.");
  saveState(state);
  return behavior;
}
function createLockedPrediction(userId, payload) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const predictionId = `PRED-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const integrityHash = computePredictionIntegrityHash({
    predictionId,
    userId,
    targetEvent: payload.targetEvent,
    successDefinition: payload.successDefinition,
    predictionProbability: payload.predictionProbability,
    baselineProbability: payload.baselineProbability,
    targetDueDate: payload.targetDueDate,
    lockedAt: now,
    modelVersion: payload.modelVersion
  });
  const record = {
    ...payload,
    predictionId,
    userId,
    createdAt: now,
    lockedAt: now,
    integrityHash
  };
  state.predictions.unshift(record);
  logAudit(
    state,
    userId,
    "PREDICTION_LOCKED",
    "prediction",
    predictionId,
    `Kh\xF3a d\u1EF1 b\xE1o b\u1EA5t bi\u1EBFn ${Math.round(record.predictionProbability * 100)}% (hash: ${integrityHash.slice(0, 12)}...).`
  );
  saveState(state);
  return record;
}
function verifyPredictionOutcome(userId, predictionId, outcomeInput) {
  const state = loadState();
  const pred = state.predictions.find((p) => p.predictionId === predictionId && p.userId === userId);
  if (!pred) {
    throw new Error("NOT_FOUND");
  }
  if (pred.outcome) {
    throw new Error("ALREADY_VERIFIED");
  }
  const outcome = {
    ...outcomeInput,
    outcomeId: `OUT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    predictionId,
    outcomeVerifiedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  pred.outcome = outcome;
  logAudit(
    state,
    userId,
    "PREDICTION_VERIFIED",
    "prediction_outcome",
    outcome.outcomeId,
    `X\xE1c minh k\u1EBFt qu\u1EA3 d\u1EF1 b\xE1o ${predictionId}: ${outcome.status}.`
  );
  saveState(state);
  return pred;
}
function saveCouncilSession(userId, session) {
  const state = loadState();
  state.councilSessions.unshift(session);
  if (state.councilSessions.length > 100) {
    state.councilSessions = state.councilSessions.slice(0, 100);
  }
  logAudit(
    state,
    userId,
    "COUNCIL_SESSION_CREATED",
    "agent_session",
    session.sessionId,
    `Ch\u1EA1y H\u1ED9i \u0111\u1ED3ng 7 AI Agent (${session.mode}).`
  );
  saveState(state);
  return session;
}
function updateUserConsent(userId, consent) {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw new Error("NOT_FOUND");
  user.consent = { ...consent, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  logAudit(state, userId, "CONSENT_UPDATED", "user_consent", userId, "C\u1EADp nh\u1EADt t\xF9y ch\u1ECDn \u0111\u1ED3ng \xFD l\u01B0u tr\u1EEF d\u1EEF li\u1EC7u.");
  saveState(state);
  return toPublicUser(user);
}
function deleteUserData(userId) {
  const state = loadState();
  state.birthProfiles = state.birthProfiles.filter((b) => b.userId !== userId);
  delete state.bigFive[userId];
  delete state.behaviors[userId];
  delete state.notificationPrefs[userId];
  state.predictions = state.predictions.filter((p) => p.userId !== userId);
  state.councilSessions = state.councilSessions.filter((c) => c.userId !== userId);
  state.notifications = state.notifications.filter((n) => n.userId !== userId);
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
  state.auditLogs = state.auditLogs.filter((a) => a.userId !== userId);
  state.sessions = state.sessions.filter((s) => s.userId !== userId);
  state.users = state.users.filter((u) => u.id !== userId);
  saveState(state);
}
function exportUserData(userId) {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) return null;
  return {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    user: toPublicUser(user),
    ...getUserWorkspace(userId),
    notifications: state.notifications.filter((n) => n.userId === userId),
    notificationPreferences: getUserNotificationPrefs(userId)
  };
}
function recordVisitEvent(params) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const sessionHash = crypto.createHash("sha256").update(params.sessionId.slice(0, 128)).digest("hex").slice(0, 16);
  state.visitEvents.unshift({
    id: crypto.randomUUID(),
    sessionHash,
    userId: params.userId ?? null,
    screen: params.screen.slice(0, 40),
    device: params.device,
    lang: params.lang,
    referrerHost: params.referrerHost ? params.referrerHost.slice(0, 120) : null,
    timestamp: now
  });
  if (state.visitEvents.length > 5e3) {
    state.visitEvents = state.visitEvents.slice(0, 5e3);
  }
  if (params.userId) {
    const u = state.users.find((usr) => usr.id === params.userId);
    if (u) u.lastActiveAt = now;
  }
  saveState(state);
}
function getUserNotificationPrefs(userId) {
  const state = loadState();
  return state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function saveUserNotificationPrefs(userId, prefs) {
  const state = loadState();
  const saved = {
    ...prefs,
    quietStartHour: Math.max(0, Math.min(23, Math.floor(prefs.quietStartHour))),
    quietEndHour: Math.max(0, Math.min(23, Math.floor(prefs.quietEndHour))),
    preferredHour: Math.max(0, Math.min(23, Math.floor(prefs.preferredHour))),
    maxDailyAlerts: Math.max(1, Math.min(5, Math.floor(prefs.maxDailyAlerts))),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  state.notificationPrefs[userId] = saved;
  saveState(state);
  return saved;
}
function getUserNotifications(userId) {
  const state = loadState();
  return state.notifications.filter((n) => n.userId === userId && !n.dismissedAt).slice(0, 60);
}
function syncUserSmartNotifications(userId) {
  const state = loadState();
  const birth = state.birthProfiles.find((b) => b.userId === userId) ?? null;
  const batTu = birth ? calculateBatTu(birth) : null;
  const natal = birth ? calculateNatalChart(birth) : null;
  const predictions = state.predictions.filter((p) => p.userId === userId);
  const hasBigFive = Boolean(state.bigFive[userId]);
  const preferences = state.notificationPrefs[userId] ?? DEFAULT_NOTIFICATION_PREFERENCES;
  const existingDedupeKeys = new Set(
    state.notifications.filter((n) => n.userId === userId).map((n) => n.dedupeKey)
  );
  const candidates = buildPersonalizedNotifications({
    userId,
    birth,
    batTu,
    natal,
    predictions,
    hasBigFive,
    preferences,
    existingDedupeKeys
  });
  const created = candidates.map((c) => ({
    ...c,
    id: crypto.randomUUID()
  }));
  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2e3) {
      state.notifications = state.notifications.slice(0, 2e3);
    }
    saveState(state);
  }
  return {
    created,
    notifications: state.notifications.filter((n) => n.userId === userId && !n.dismissedAt).slice(0, 60)
  };
}
function markNotificationRead(userId, notifId) {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return null;
  if (!item.readAt) {
    item.readAt = (/* @__PURE__ */ new Date()).toISOString();
    saveState(state);
  }
  return item;
}
function markAllNotificationsRead(userId) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let updated = 0;
  for (const n of state.notifications) {
    if (n.userId === userId && !n.readAt && !n.dismissedAt) {
      n.readAt = now;
      updated += 1;
    }
  }
  if (updated > 0) saveState(state);
  return updated;
}
function dismissNotification(userId, notifId) {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return false;
  item.dismissedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveState(state);
  return true;
}
function upsertPushSubscription(userId, subscription, userAgent) {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    throw new Error("INVALID_PUSH_ENDPOINT");
  }
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = state.pushSubscriptions.find(
    (s) => s.userId === userId && s.subscription.endpoint === subscription.endpoint
  );
  if (existing) {
    existing.subscription = subscription;
    existing.updatedAt = now;
    existing.userAgent = userAgent.slice(0, 180);
  } else {
    state.pushSubscriptions.unshift({
      id: crypto.randomUUID(),
      userId,
      subscription,
      userAgent: userAgent.slice(0, 180),
      createdAt: now,
      updatedAt: now
    });
    const userSubs = state.pushSubscriptions.filter((s) => s.userId === userId);
    if (userSubs.length > 5) {
      const keepIds = new Set(userSubs.slice(0, 5).map((s) => s.id));
      state.pushSubscriptions = state.pushSubscriptions.filter(
        (s) => s.userId !== userId || keepIds.has(s.id)
      );
    }
  }
  const prefs = state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    updatedAt: now
  };
  prefs.pushEnabled = true;
  prefs.updatedAt = now;
  state.notificationPrefs[userId] = prefs;
  saveState(state);
}
function removePushSubscription(userId, endpoint) {
  const state = loadState();
  if (endpoint) {
    state.pushSubscriptions = state.pushSubscriptions.filter(
      (s) => !(s.userId === userId && s.subscription.endpoint === endpoint)
    );
  } else {
    state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
  }
  const stillHas = state.pushSubscriptions.some((s) => s.userId === userId);
  if (!stillHas && state.notificationPrefs[userId]) {
    state.notificationPrefs[userId].pushEnabled = false;
    state.notificationPrefs[userId].updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  saveState(state);
}
function removeExpiredPushSubscription(endpoint) {
  const state = loadState();
  state.pushSubscriptions = state.pushSubscriptions.filter(
    (s) => s.subscription.endpoint !== endpoint
  );
  saveState(state);
}
function getUserPushSubscriptions(userId) {
  const state = loadState();
  return state.pushSubscriptions.filter((s) => s.userId === userId).map((s) => s.subscription);
}
function escapeCsvCell(value) {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
function getAdminOverview(vapidMode, geminiConfigured) {
  const state = loadState();
  const now = Date.now();
  const dayMs = 864e5;
  const todayStr = new Date(now).toISOString().slice(0, 10);
  const active24h = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= dayMs;
  }).length;
  const active7d = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  }).length;
  const visits7d = state.visitEvents.filter((v) => {
    const t = Date.parse(v.timestamp);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  });
  const dailyMap = /* @__PURE__ */ new Map();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * dayMs).toISOString().slice(0, 10);
    dailyMap.set(d, { visits: 0, sessions: /* @__PURE__ */ new Set() });
  }
  const screenCounts = /* @__PURE__ */ new Map();
  const deviceSplit = { mobile: 0, desktop: 0, tablet: 0 };
  const languageSplit = { vi: 0, en: 0 };
  let todayVisits = 0;
  for (const v of state.visitEvents) {
    const day = v.timestamp.slice(0, 10);
    if (day === todayStr) todayVisits += 1;
    const bucket = dailyMap.get(day);
    if (bucket) {
      bucket.visits += 1;
      bucket.sessions.add(v.sessionHash);
    }
    screenCounts.set(v.screen, (screenCounts.get(v.screen) ?? 0) + 1);
    deviceSplit[v.device] += 1;
    languageSplit[v.lang] += 1;
  }
  const dailyVisits14d = Array.from(dailyMap.entries()).map(([date, info]) => ({
    date,
    visits: info.visits,
    uniqueSessions: info.sessions.size
  }));
  const topScreens = Array.from(screenCounts.entries()).map(([screen, count]) => ({ screen, count })).sort((a, b) => b.count - a.count).slice(0, 8);
  const uniquePushUsers = new Set(state.pushSubscriptions.map((s) => s.userId)).size;
  return {
    generatedAt: new Date(now).toISOString(),
    adminEmail: SYSTEM_ADMIN_EMAIL,
    totals: {
      users: state.users.length,
      verifiedGoogleUsers: state.users.filter((u) => u.authProvider === "google" && u.emailVerified).length,
      activeUsers24h: active24h,
      activeUsers7d: active7d,
      suspendedUsers: state.users.filter((u) => u.status === "suspended").length,
      totalVisits: state.visitEvents.length,
      todayVisits,
      uniqueSessions7d: new Set(visits7d.map((v) => v.sessionHash)).size,
      predictionsTotal: state.predictions.length,
      predictionsVerified: state.predictions.filter((p) => Boolean(p.outcome)).length,
      councilSessionsTotal: state.councilSessions.length,
      pushSubscribers: uniquePushUsers,
      notificationsSent: state.notifications.length,
      notificationsRead: state.notifications.filter((n) => Boolean(n.readAt)).length
    },
    dailyVisits14d,
    topScreens,
    deviceSplit,
    languageSplit,
    recentAudit: state.auditLogs.slice(0, 40),
    vapidMode,
    geminiConfigured
  };
}
function listAdminUsers(search = "", filter = "all") {
  const state = loadState();
  const q = search.trim().toLowerCase();
  const rows = state.users.map((u) => {
    const preds = state.predictions.filter((p) => p.userId === u.id);
    const verifiedCount = preds.filter((p) => Boolean(p.outcome)).length;
    const councilCount = state.councilSessions.filter((c) => c.userId === u.id).length;
    const visitCount = state.visitEvents.filter((v) => v.userId === u.id).length;
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      status: u.status ?? "active",
      authProvider: u.authProvider ?? "password",
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt ?? null,
      hasBirthProfile: state.birthProfiles.some((b) => b.userId === u.id),
      hasBigFive: Boolean(state.bigFive[u.id]),
      predictionCount: preds.length,
      verifiedCount,
      councilCount,
      pushSubscribed: state.pushSubscriptions.some((s) => s.userId === u.id),
      visitCount
    };
  });
  return rows.filter((r) => {
    if (q && !r.email.toLowerCase().includes(q) && !r.fullName.toLowerCase().includes(q)) {
      return false;
    }
    if (filter === "google") return r.authProvider === "google";
    if (filter === "password") return r.authProvider === "password";
    if (filter === "suspended") return r.status === "suspended";
    if (filter === "has-birth") return r.hasBirthProfile;
    if (filter === "push") return r.pushSubscribed;
    return true;
  }).sort((a, b) => Date.parse(b.lastActiveAt || b.createdAt) - Date.parse(a.lastActiveAt || a.createdAt));
}
function setAdminUserStatus(adminId, targetUserId, status) {
  const state = loadState();
  const target = state.users.find((u) => u.id === targetUserId);
  if (!target) return null;
  if (target.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL) {
    throw new Error("CANNOT_SUSPEND_ADMIN");
  }
  target.status = status;
  if (status === "suspended") {
    state.sessions = state.sessions.filter((s) => s.userId !== targetUserId);
  }
  logAudit(
    state,
    adminId,
    status === "suspended" ? "ADMIN_SUSPENDED_USER" : "ADMIN_REACTIVATED_USER",
    "user",
    targetUserId,
    `${status === "suspended" ? "T\u1EA1m kh\xF3a" : "M\u1EDF kh\xF3a"} t\xE0i kho\u1EA3n ${target.email}.`
  );
  saveState(state);
  return listAdminUsers("", "all").find((r) => r.id === targetUserId) ?? null;
}
function createAdminBroadcast(params) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const batchKey = `admin-msg:${Date.now()}`;
  const recipients = state.users.filter((u) => {
    if (u.status === "suspended") return false;
    const prefs = state.notificationPrefs[u.id] ?? DEFAULT_NOTIFICATION_PREFERENCES;
    if (params.audience !== "single" && !prefs.adminAnnouncements) return false;
    if (params.audience === "single") return u.id === params.targetUserId;
    if (params.audience === "pending_predictions") {
      return state.predictions.some((p) => p.userId === u.id && !p.outcome);
    }
    if (params.audience === "missing_birth") {
      return !state.birthProfiles.some((b) => b.userId === u.id);
    }
    if (params.audience === "push_only") {
      return state.pushSubscriptions.some((s) => s.userId === u.id);
    }
    return true;
  });
  const created = [];
  const pushTargets = [];
  for (const u of recipients) {
    const item = {
      id: crypto.randomUUID(),
      userId: u.id,
      category: "admin_message",
      priority: params.priority,
      titleVi: params.titleVi.trim(),
      titleEn: params.titleEn?.trim() || params.titleVi.trim(),
      bodyVi: params.bodyVi.trim(),
      bodyEn: params.bodyEn?.trim() || params.bodyVi.trim(),
      targetScreen: params.targetScreen,
      dedupeKey: `${batchKey}:${u.id}`,
      createdAt: now,
      readAt: null,
      dismissedAt: null,
      senderRole: "admin"
    };
    created.push(item);
    const subs = state.pushSubscriptions.filter((s) => s.userId === u.id);
    for (const sub of subs) {
      pushTargets.push({
        userId: u.id,
        subscription: sub.subscription,
        title: u.preferredLanguage === "en" ? item.titleEn : item.titleVi,
        body: u.preferredLanguage === "en" ? item.bodyEn : item.bodyVi,
        tag: batchKey,
        targetScreen: item.targetScreen
      });
    }
  }
  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2e3) {
      state.notifications = state.notifications.slice(0, 2e3);
    }
  }
  logAudit(
    state,
    params.adminId,
    "ADMIN_SENT_NOTIFICATION",
    "notification",
    batchKey,
    `G\u1EEDi th\xF4ng b\xE1o "${params.titleVi.slice(0, 60)}" t\u1EDBi ${created.length} ng\u01B0\u1EDDi d\xF9ng (${params.audience}).`
  );
  saveState(state);
  return { count: created.length, pushTargets };
}
function getAdminAuditLogs(limit = 100) {
  const state = loadState();
  return state.auditLogs.slice(0, Math.max(10, Math.min(300, limit)));
}

// server/pushService.ts
import * as webPush from "web-push";
var vapidConfig = null;
var DEFAULT_VAPID_SUBJECT = "mailto:prof.toan@gmail.com";
function normalizeVapidSubject(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }
  return DEFAULT_VAPID_SUBJECT;
}
function ensureVapid() {
  if (vapidConfig) return vapidConfig;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
  if (envPub && envPriv) {
    vapidConfig = { publicKey: envPub, privateKey: envPriv, subject, mode: "env" };
  } else {
    const generated = webPush.generateVAPIDKeys();
    vapidConfig = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject,
      mode: "ephemeral"
    };
  }
  webPush.setVapidDetails(vapidConfig.subject, vapidConfig.publicKey, vapidConfig.privateKey);
  return vapidConfig;
}
function getVapidPublicInfo() {
  const cfg = ensureVapid();
  return { publicKey: cfg.publicKey, mode: cfg.mode };
}
async function sendWebPushMessage(subscription, payload) {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    return { ok: false, error: "INVALID_ENDPOINT" };
  }
  ensureVapid();
  try {
    await webPush.sendNotification(
      {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth
        }
      },
      JSON.stringify({
        title: payload.title.slice(0, 120),
        body: payload.body.slice(0, 320),
        tag: payload.tag.slice(0, 80),
        targetScreen: payload.targetScreen
      }),
      { TTL: 86400 }
    );
    return { ok: true };
  } catch (err) {
    const statusCode = err.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      return { ok: false, expired: true, error: `HTTP_${statusCode}` };
    }
    return { ok: false, error: err.message || "PUSH_FAILED" };
  }
}

// server/geminiCouncil.ts
import crypto2 from "crypto";
import { GoogleGenAI } from "@google/genai";
var COUNCIL_MODEL = "gemini-helium";
function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}
var COUNCIL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    overallStatus: { type: "string", enum: ["COMPLETED", "INSUFFICIENT_DATA"] },
    dataQualityNote: { type: "string" },
    agents: {
      type: "array",
      items: {
        type: "object",
        properties: {
          agentId: {
            type: "string",
            enum: [
              "EASTERN_METAPHYSICS",
              "WESTERN_ASTROLOGY",
              "HUMAN_PSYCHOLOGY",
              "DATA_INTELLIGENCE",
              "FORECASTING",
              "CRITICAL_THINKING",
              "SUPREME_SYNTHESIS"
            ]
          },
          agentName: { type: "string" },
          roleTitle: { type: "string" },
          status: { type: "string", enum: ["COMPLETED", "INSUFFICIENT_DATA"] },
          epistemicClass: {
            type: "string",
            enum: ["VERIFIED", "PROBABILISTIC", "SYMBOLIC", "HYPOTHESIS", "UNKNOWN"]
          },
          summary: { type: "string" },
          arguments: { type: "array", items: { type: "string" } },
          evidenceSources: { type: "array", items: { type: "string" } },
          assumptions: { type: "array", items: { type: "string" } },
          limitations: { type: "array", items: { type: "string" } },
          contradictionsFound: { type: "array", items: { type: "string" } },
          actionableGuidance: { type: "array", items: { type: "string" } }
        },
        required: [
          "agentId",
          "agentName",
          "roleTitle",
          "status",
          "epistemicClass",
          "summary",
          "arguments",
          "evidenceSources",
          "assumptions",
          "limitations",
          "contradictionsFound",
          "actionableGuidance"
        ]
      }
    },
    synthesis: {
      type: "object",
      properties: {
        coreInsight: { type: "string" },
        convergences: { type: "array", items: { type: "string" } },
        divergences: { type: "array", items: { type: "string" } },
        verifiedFacts: { type: "array", items: { type: "string" } },
        symbolicThemes: { type: "array", items: { type: "string" } },
        hypotheses: { type: "array", items: { type: "string" } },
        unknowns: { type: "array", items: { type: "string" } },
        recommendedActions: { type: "array", items: { type: "string" } },
        ethicsReminder: { type: "string" }
      },
      required: [
        "coreInsight",
        "convergences",
        "divergences",
        "verifiedFacts",
        "symbolicThemes",
        "hypotheses",
        "unknowns",
        "recommendedActions",
        "ethicsReminder"
      ]
    }
  },
  required: ["overallStatus", "dataQualityNote", "agents", "synthesis"]
};
async function runLiveGeminiCouncil(params) {
  if (!isGeminiConfigured()) {
    const err = new Error("GEMINI_API_KEY_NOT_CONFIGURED");
    err.code = "GEMINI_API_KEY_NOT_CONFIGURED";
    throw err;
  }
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const langLabel = params.language === "en" ? "English" : "Ti\u1EBFng Vi\u1EC7t";
  const systemInstruction = [
    `You are the Multi-Agent Destiny Council orchestrator for Thi\xEAn M\u1EC7nh AI (Omni Destiny Intelligence).`,
    `Respond STRICTLY in ${langLabel}. Output valid JSON conforming to the provided schema.`,
    `Generate EXACTLY 7 distinct agent outputs in order:`,
    `1. EASTERN_METAPHYSICS (T\u1EED Vi, B\xE1t T\u1EF1, Kinh D\u1ECBch - ALWAYS classify as SYMBOLIC)`,
    `2. WESTERN_ASTROLOGY (Tropical Natal Chart & Transits - ALWAYS classify as SYMBOLIC)`,
    `3. HUMAN_PSYCHOLOGY (Big Five, behavior, resilience - HYPOTHESIS unless clinically verified)`,
    `4. DATA_INTELLIGENCE (data quality audit, measurable variables, sample sizes - VERIFIED/UNKNOWN)`,
    `5. FORECASTING (probabilistic scenario framing, uncertainty - PROBABILISTIC; NEVER invent arbitrary percentages without empirical basis)`,
    `6. CRITICAL_THINKING (detects Barnum effect, confirmation bias, missing evidence, contradictions)`,
    `7. SUPREME_SYNTHESIS (integrates clearly separating VERIFIED, PROBABILISTIC, SYMBOLIC, HYPOTHESIS, UNKNOWN)`,
    `Ethics & Legal Compliance rules (NON-NEGOTIABLE, Vietnam Decree 147/2024/N\u0110-CP & Penal Code Art. 320):`,
    `- Frame ALL Eastern/Western metaphysics strictly as cultural reflection and philosophical symbolism \u2014 never superstition ("m\xEA t\xEDn d\u1ECB \u0111oan").`,
    `- Never predict death, lifespan, severe illness, disaster, guaranteed wealth, or betrayal.`,
    `- Never recommend rituals, talismans, "gi\u1EA3i h\u1EA1n", "c\xFAng sao", "b\xF9a ng\u1EA3i", or paid fortune-fixing.`,
    `- Never label other people as dangerous/toxic/ti\u1EC3u nh\xE2n based on birth date or zodiac.`,
    `- Never advise stopping medical treatment, taking debt, gambling, or divorcing based on astrology/metaphysics.`,
    `- Never use fear-mongering language or claim certainty over fate.`,
    `- Never reveal hidden chain-of-thought; only provide auditable arguments, assumptions, sources, and limitations.`,
    `- If context data is insufficient to answer a specific factual claim, explicitly set status to INSUFFICIENT_DATA.`
  ].join("\n");
  const inputPayload = JSON.stringify(
    {
      question: params.question,
      domain: params.domain,
      providedContext: params.contextSnapshot
    },
    null,
    2
  );
  const interaction = await ai.interactions.create({
    model: COUNCIL_MODEL,
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
    generation_config: {
      thinking_level: "low"
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: COUNCIL_RESPONSE_SCHEMA
    }
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("EMPTY_GEMINI_RESPONSE");
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("INVALID_JSON_FROM_GEMINI");
  }
  if (!Array.isArray(parsed.agents) || parsed.agents.length !== 7 || !parsed.synthesis) {
    throw new Error("INVALID_COUNCIL_STRUCTURE");
  }
  const sanitizedAgents = parsed.agents.map((ag) => {
    if (ag.agentId === "EASTERN_METAPHYSICS" || ag.agentId === "WESTERN_ASTROLOGY") {
      return { ...ag, epistemicClass: "SYMBOLIC" };
    }
    return ag;
  });
  return {
    sessionId: `CS-${crypto2.randomBytes(4).toString("hex").toUpperCase()}`,
    userId: params.userId,
    question: params.question,
    domain: params.domain,
    mode: "LIVE_GEMINI",
    modelVersion: COUNCIL_MODEL,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...parsed,
    agents: sanitizedAgents
  };
}

// server/createApp.ts
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxHits, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip || "unknown"}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= maxHits) {
      res.status(429).json({
        error: "RATE_LIMITED",
        message: "Qu\xE1 nhi\u1EC1u y\xEAu c\u1EA7u trong th\u1EDDi gian ng\u1EAFn. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
      });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    if (rateBuckets.size > 2e3) {
      for (const [bucketKey, timestamps] of rateBuckets.entries()) {
        if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > windowMs) {
          rateBuckets.delete(bucketKey);
        }
      }
    }
    next();
  };
}
function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
function requireAuth(req, res, next) {
  const token = extractBearer(req);
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({
      error: "UNAUTHORIZED",
      message: "Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
    });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}
function requireAdmin(req, res, next) {
  if (!req.authUser || !isSystemAdmin(req.authUser)) {
    res.status(403).json({
      error: "FORBIDDEN_ADMIN_ONLY",
      message: "Khu v\u1EF1c n\xE0y ch\u1EC9 d\xE0nh ri\xEAng cho t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng \u0111\xE3 x\xE1c th\u1EF1c."
    });
    return;
  }
  next();
}
function readFirebaseConfig() {
  const envApiKey = process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envOAuthClientId = process.env.FIREBASE_OAUTH_CLIENT_ID?.trim() || process.env.VITE_FIREBASE_OAUTH_CLIENT_ID?.trim();
  if (envApiKey && envOAuthClientId) {
    return { apiKey: envApiKey, projectId: envProjectId, oAuthClientId: envOAuthClientId };
  }
  try {
    const cfgPath = path2.resolve(process.cwd(), "firebase-applet-config.json");
    if (!fs2.existsSync(cfgPath)) return null;
    return JSON.parse(fs2.readFileSync(cfgPath, "utf-8"));
  } catch {
    return null;
  }
}
var registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  consentAccepted: z.literal(true)
});
var loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128)
});
var googleAuthSchema = z.object({
  idToken: z.string().min(20).max(4096)
});
var birthProfileSchema = z.object({
  label: z.string().min(1).max(80).default("H\u1ED3 s\u01A1 ch\xEDnh"),
  fullName: z.string().min(1).max(120),
  inputType: z.enum(["solar", "lunar"]),
  year: z.number().int().min(1900).max(2100),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  isLunarLeapMonth: z.boolean().optional(),
  timeCertainty: z.enum(["exact", "approximate", "unknown"]),
  genderConvention: z.enum(["male", "female"]),
  birthPlace: z.string().min(1).max(160),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezoneOffsetHours: z.number().min(-12).max(14),
  timezoneIana: z.string().min(1).max(80),
  currentGoals: z.array(z.string().max(200)).max(10)
});
var bigFiveSchema = z.object({
  openness: z.number().min(0).max(100),
  conscientiousness: z.number().min(0).max(100),
  extraversion: z.number().min(0).max(100),
  agreeableness: z.number().min(0).max(100),
  neuroticism: z.number().min(0).max(100),
  itemCount: z.number().int().min(5).max(120)
});
var behaviorSchema = z.object({
  decisionStyle: z.enum(["analytical", "intuitive", "balanced", "cautious"]),
  financialHabit: z.enum(["conservative", "balanced", "growth", "opportunistic"]),
  disciplineScore: z.number().int().min(1).max(10),
  resilienceScore: z.number().int().min(1).max(10),
  primarySkills: z.array(z.string().max(80)).max(15),
  socialBoundaryStyle: z.enum(["open", "selective", "structured"])
});
var scenarioSchema = z.object({
  label: z.enum(["OPTIMISTIC", "BASELINE", "ADVERSE"]),
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  probabilityShare: z.number().min(0).max(100),
  triggers: z.array(z.string().max(160)).max(6)
});
var predictionSchema = z.object({
  predictionCategory: z.enum(["career", "finance", "learning", "habit", "relationship", "project", "other"]),
  targetEvent: z.string().min(8).max(400),
  successDefinition: z.string().min(5).max(400),
  predictionProbability: z.number().min(0.01).max(0.99),
  baselineProbability: z.number().min(0.01).max(0.99).default(0.5),
  forecastHorizonDays: z.number().int().min(1).max(1825),
  targetDueDate: z.string().min(8).max(32),
  evidenceSnapshot: z.string().min(3).max(800),
  assumptions: z.array(z.string().max(240)).max(10),
  uncertaintyFactors: z.array(z.string().max(240)).max(10),
  verificationMethod: z.string().min(3).max(240),
  scenarios: z.array(scenarioSchema).length(3).refine(
    (arr) => {
      const sum = arr.reduce((a, b) => a + b.probabilityShare, 0);
      return Math.abs(sum - 100) <= 1;
    },
    { message: "T\u1ED5ng t\u1EF7 tr\u1ECDng 3 k\u1ECBch b\u1EA3n ph\u1EA3i b\u1EB1ng 100%." }
  )
});
var verifyOutcomeSchema = z.object({
  status: z.enum(["SUCCEEDED", "FAILED", "INSUFFICIENT_DATA"]),
  observedResult: z.string().min(3).max(600),
  verificationMethod: z.string().min(2).max(200),
  verifierNote: z.string().max(500).default("")
});
var councilSchema = z.object({
  question: z.string().min(8).max(800),
  domain: z.string().min(2).max(120),
  language: z.enum(["vi", "en"]).default("vi"),
  contextSnapshot: z.record(z.string(), z.unknown()).default({})
});
var consentSchema = z.object({
  storeBirthData: z.boolean(),
  storeAssessmentData: z.boolean(),
  personalIntelligenceMemory: z.boolean(),
  aiCouncilProcessing: z.boolean()
});
var visitTelemetrySchema = z.object({
  sessionId: z.string().min(6).max(128),
  screen: z.string().min(1).max(40),
  device: z.enum(["mobile", "desktop", "tablet"]).default("desktop"),
  lang: z.enum(["vi", "en"]).default("vi"),
  referrerHost: z.string().max(120).optional().nullable()
});
var notificationPrefsSchema = z.object({
  pushEnabled: z.boolean(),
  predictionDue: z.boolean(),
  solarTerm: z.boolean(),
  calibrationCheck: z.boolean(),
  profileNudge: z.boolean(),
  adminAnnouncements: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietStartHour: z.number().int().min(0).max(23),
  quietEndHour: z.number().int().min(0).max(23),
  preferredHour: z.number().int().min(0).max(23),
  maxDailyAlerts: z.number().int().min(1).max(5)
});
var pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(16).max(256),
    auth: z.string().min(8).max(128)
  })
});
var adminUserStatusSchema = z.object({
  status: z.enum(["active", "suspended"])
});
var ALLOWED_SCREENS = /* @__PURE__ */ new Set([
  "landing",
  "auth",
  "dashboard",
  "profile",
  "birth-input",
  "birth-chart",
  "synthesis",
  "tu-vi",
  "bat-tu",
  "kinh-dich",
  "numerology",
  "astrology",
  "psychology",
  "career-wealth",
  "relationships",
  "council",
  "timing-radar",
  "forecast",
  "ledger",
  "calibration",
  "report",
  "settings",
  "admin"
]);
var adminBroadcastSchema = z.object({
  audience: z.enum(["all", "pending_predictions", "missing_birth", "push_only", "single"]),
  targetUserId: z.string().max(120).optional(),
  titleVi: z.string().min(3).max(120),
  bodyVi: z.string().min(5).max(500),
  titleEn: z.string().max(120).optional(),
  bodyEn: z.string().max(500).optional(),
  targetScreen: z.string().default("dashboard"),
  priority: z.enum(["high", "normal", "low"]).default("normal")
});
function createApiApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "512kb" }));
  app2.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app2.use((req, res, next) => {
    const accept = req.headers["accept-encoding"] || "";
    if (!accept.includes("gzip") || req.method === "HEAD") {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = (body) => {
      const raw = Buffer.from(JSON.stringify(body));
      if (raw.length < 1024 || res.headersSent) {
        return origJson(body);
      }
      zlib.gzip(raw, (err, compressed) => {
        if (err || res.headersSent) {
          origJson(body);
          return;
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader("Content-Length", String(compressed.length));
        res.end(compressed);
      });
      return res;
    };
    next();
  });
  app2.get("/api/status", (_req, res) => {
    const fb = readFirebaseConfig();
    res.json({
      geminiConfigured: isGeminiConfigured(),
      googleAuthEnabled: Boolean(fb?.apiKey && fb?.oAuthClientId),
      webPushConfigured: true,
      storageMode: IS_SERVERLESS ? "SERVERLESS_TMP_STORE" : "SERVER_JSON_STORE",
      schemaExportAvailable: fs2.existsSync(path2.resolve(process.cwd(), "database/supabase_schema.sql")),
      authMode: hasStableSessionSecret() ? "STATELESS_HMAC_SHA256" : "SESSION_BEARER_MEMORY",
      version: "1.2.1",
      modelName: COUNCIL_MODEL
    });
  });
  app2.get("/api/schema/supabase", (_req, res) => {
    const schemaPath = path2.resolve(process.cwd(), "database/supabase_schema.sql");
    if (!fs2.existsSync(schemaPath)) {
      res.status(404).json({ error: "NOT_FOUND", message: "Schema file missing." });
      return;
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(fs2.readFileSync(schemaPath, "utf-8"));
  });
  app2.post("/api/auth/register", rateLimit(15, 6e4), (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Vui l\xF2ng \u0111i\u1EC1n \u0111\u1EE7 th\xF4ng tin (m\u1EADt kh\u1EA9u \u2265 8 k\xFD t\u1EF1) v\xE0 \u0111\u1ED3ng \xFD Ch\xEDnh s\xE1ch b\u1EA3o v\u1EC7 d\u1EEF li\u1EC7u c\xE1 nh\xE2n (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    try {
      const result = createUser(
        parsed.data.email,
        parsed.data.password,
        parsed.data.fullName,
        parsed.data.consentAccepted
      );
      res.status(201).json(result);
    } catch (e) {
      const code = e.message;
      if (code === "RESERVED_ADMIN_EMAIL") {
        res.status(403).json({
          error: "RESERVED_ADMIN_EMAIL",
          message: "Email qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng ch\u1EC9 cho ph\xE9p \u0111\u0103ng nh\u1EADp qua Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
        });
        return;
      }
      if (code === "EMAIL_EXISTS") {
        res.status(409).json({ error: "EMAIL_EXISTS", message: "Email n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c \u0111\u0103ng k\xFD." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 t\u1EA1o t\xE0i kho\u1EA3n." });
    }
  });
  app2.post("/api/auth/login", rateLimit(20, 6e4), (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      const result = loginUser(parsed.data.email, parsed.data.password);
      if (!result) {
        res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng ch\xEDnh x\xE1c." });
        return;
      }
      res.json(result);
    } catch (e) {
      if (e.message === "ACCOUNT_SUSPENDED") {
        res.status(403).json({
          error: "ACCOUNT_SUSPENDED",
          message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang t\u1EA1m b\u1ECB kh\xF3a b\u1EDFi Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng."
        });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 \u0111\u0103ng nh\u1EADp." });
    }
  });
  app2.post("/api/auth/google", rateLimit(20, 6e4), async (req, res) => {
    const fb = readFirebaseConfig();
    if (!fb?.apiKey || !fb?.oAuthClientId) {
      res.status(503).json({
        error: "GOOGLE_AUTH_NOT_CONFIGURED",
        message: "\u0110\u0103ng nh\u1EADp Google ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh tr\xEAn m\xE1y ch\u1EE7."
      });
      return;
    }
    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "M\xE3 x\xE1c th\u1EF1c Google kh\xF4ng h\u1EE3p l\u1EC7."
      });
      return;
    }
    try {
      const verifyRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: parsed.data.idToken })
        }
      );
      if (!verifyRes.ok) {
        res.status(401).json({
          error: "INVALID_GOOGLE_TOKEN",
          message: "Phi\xEAn x\xE1c th\u1EF1c Google kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
        });
        return;
      }
      const data = await verifyRes.json();
      const gUser = data.users?.[0];
      const googleProvider = gUser?.providerUserInfo?.find((p) => p.providerId === "google.com");
      if (!gUser?.email || !gUser.localId || !googleProvider) {
        res.status(401).json({
          error: "NOT_GOOGLE_ACCOUNT",
          message: "T\xE0i kho\u1EA3n n\xE0y ch\u01B0a \u0111\u01B0\u1EE3c x\xE1c th\u1EF1c tr\u1EF1c ti\u1EBFp qua Google."
        });
        return;
      }
      if (!gUser.emailVerified) {
        res.status(403).json({
          error: "EMAIL_NOT_VERIFIED",
          message: "\u0110\u1ECBa ch\u1EC9 Gmail ch\u01B0a \u0111\u01B0\u1EE3c Google x\xE1c minh."
        });
        return;
      }
      const result = loginOrCreateGoogleUser({
        email: gUser.email,
        fullName: gUser.displayName || gUser.email.split("@")[0],
        googleSub: googleProvider.federatedId || gUser.localId,
        avatarUrl: gUser.photoUrl || googleProvider.photoUrl,
        emailVerified: true
      });
      res.json(result);
    } catch (err) {
      if (err.message === "ACCOUNT_SUSPENDED") {
        res.status(403).json({
          error: "ACCOUNT_SUSPENDED",
          message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang t\u1EA1m b\u1ECB kh\xF3a b\u1EDFi Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng."
        });
        return;
      }
      console.error("Google token verification failed:", err);
      res.status(502).json({
        error: "GOOGLE_VERIFY_FAILED",
        message: "Kh\xF4ng th\u1EC3 x\xE1c minh phi\xEAn \u0111\u0103ng nh\u1EADp v\u1EDBi Google l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i."
      });
    }
  });
  app2.post("/api/auth/logout", (req, res) => {
    logoutToken(extractBearer(req));
    res.json({ ok: true });
  });
  app2.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.authUser });
  });
  app2.get("/api/workspace", requireAuth, (req, res) => {
    res.json(getUserWorkspace(req.authUser.id));
  });
  app2.put("/api/birth-profile", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeBirthData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u sinh trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = birthProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "D\u1EEF li\u1EC7u ng\xE0y gi\u1EDD sinh ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = upsertBirthProfile(req.authUser.id, parsed.data);
    res.json({ birthProfile: saved });
  });
  app2.put("/api/assessments/big-five", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeAssessmentData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u kh\u1EA3o s\xE1t t\xE2m l\xFD trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = bigFiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "\u0110i\u1EC3m kh\u1EA3o s\xE1t Big Five ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveBigFive(req.authUser.id, {
      ...parsed.data,
      completedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.json({ bigFive: saved });
  });
  app2.put("/api/assessments/behavior", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeAssessmentData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u kh\u1EA3o s\xE1t h\xE0nh vi trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = behaviorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "D\u1EEF li\u1EC7u h\xE0nh vi ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveBehavior(req.authUser.id, {
      ...parsed.data,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.json({ behavior: saved });
  });
  app2.post("/api/predictions", requireAuth, (req, res) => {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Th\xF4ng tin d\u1EF1 b\xE1o ch\u01B0a \u0111\u1EA7y \u0111\u1EE7 ho\u1EB7c sai \u0111\u1ECBnh d\u1EA1ng." });
      return;
    }
    const record = createLockedPrediction(req.authUser.id, {
      ...parsed.data,
      modelVersion: "ODF-Forecast-v1.0",
      epistemicClass: "PROBABILISTIC"
    });
    res.status(201).json({ prediction: record });
  });
  app2.post("/api/predictions/:id/verify", requireAuth, (req, res) => {
    const parsed = verifyOutcomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "K\u1EBFt qu\u1EA3 x\xE1c minh ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      const updated = verifyPredictionOutcome(req.authUser.id, String(req.params.id), parsed.data);
      res.json({ prediction: updated });
    } catch (e) {
      const msg = e.message;
      if (msg === "NOT_FOUND") {
        res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y d\u1EF1 b\xE1o n\xE0y." });
        return;
      }
      if (msg === "ALREADY_VERIFIED") {
        res.status(409).json({ error: "ALREADY_VERIFIED", message: "D\u1EF1 b\xE1o n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c x\xE1c minh v\xE0 kh\xF4ng th\u1EC3 s\u1EEDa \u0111\u1ED5i." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 l\u01B0u k\u1EBFt qu\u1EA3 x\xE1c minh." });
    }
  });
  app2.put("/api/predictions/:id", requireAuth, (_req, res) => {
    res.status(403).json({
      error: "IMMUTABLE_LEDGER",
      message: "D\u1EF1 b\xE1o \u0111\xE3 kh\xF3a v\xE0o S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng kh\xF4ng th\u1EC3 ch\u1EC9nh s\u1EEDa n\u1ED9i dung g\u1ED1c."
    });
  });
  app2.delete("/api/predictions/:id", requireAuth, (_req, res) => {
    res.status(403).json({
      error: "IMMUTABLE_LEDGER",
      message: "Kh\xF4ng \u0111\u01B0\u1EE3c ph\xE9p x\xF3a d\u1EF1 b\xE1o (bao g\u1ED3m c\u1EA3 d\u1EF1 b\xE1o sai) kh\u1ECFi S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng."
    });
  });
  app2.post("/api/council/analyze", requireAuth, rateLimit(8, 6e4), async (req, res) => {
    if (!req.authUser.consent.aiCouncilProcessing) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD g\u1EEDi ng\u1EEF c\u1EA3nh t\u1EDBi H\u1ED9i \u0111\u1ED3ng AI trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: "GEMINI_NOT_CONFIGURED",
        message: "Bi\u1EBFn m\xF4i tr\u01B0\u1EDDng GEMINI_API_KEY ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh tr\xEAn m\xE1y ch\u1EE7. H\xE3y th\xEAm kh\xF3a trong c\u1EA5u h\xECnh m\xF4i tr\u01B0\u1EDDng."
      });
      return;
    }
    const parsed = councilSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "C\xE2u h\u1ECFi t\u1ED1i thi\u1EC3u 8 k\xFD t\u1EF1." });
      return;
    }
    try {
      const session = await runLiveGeminiCouncil({
        userId: req.authUser.id,
        ...parsed.data
      });
      saveCouncilSession(req.authUser.id, session);
      res.status(201).json({ session });
    } catch (err) {
      console.error("Gemini Council error:", err);
      res.status(502).json({
        error: "UPSTREAM_AI_ERROR",
        message: "Kh\xF4ng th\u1EC3 nh\u1EADn ph\u1EA3n h\u1ED3i h\u1EE3p l\u1EC7 t\u1EEB d\u1ECBch v\u1EE5 Gemini l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i ho\u1EB7c ki\u1EC3m tra GEMINI_API_KEY."
      });
    }
  });
  app2.put("/api/user/consent", requireAuth, (req, res) => {
    const parsed = consentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "T\xF9y ch\u1ECDn quy\u1EC1n ri\xEAng t\u01B0 ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const updated = updateUserConsent(req.authUser.id, parsed.data);
    res.json({ user: updated });
  });
  app2.get("/api/user/export", requireAuth, (req, res) => {
    const payload = exportUserData(req.authUser.id);
    res.setHeader("Content-Disposition", 'attachment; filename="thien-menh-ai-export.json"');
    res.json(payload);
  });
  app2.delete("/api/user/account", requireAuth, (req, res) => {
    deleteUserData(req.authUser.id);
    res.json({ ok: true });
  });
  app2.post("/api/telemetry/visit", rateLimit(120, 6e4), (req, res) => {
    const parsed = visitTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR" });
      return;
    }
    const maybeUser = getUserByToken(extractBearer(req));
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.screen) ? parsed.data.screen : "dashboard";
    recordVisitEvent({
      sessionId: parsed.data.sessionId,
      userId: maybeUser?.id ?? null,
      screen: safeScreen,
      device: parsed.data.device,
      lang: parsed.data.lang,
      referrerHost: parsed.data.referrerHost ?? null
    });
    res.status(204).end();
  });
  app2.get("/api/notifications", requireAuth, (req, res) => {
    const notifications = getUserNotifications(req.authUser.id);
    const preferences = getUserNotificationPrefs(req.authUser.id);
    const pushSubscribed = getUserPushSubscriptions(req.authUser.id).length > 0;
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      preferences,
      pushSubscribed
    });
  });
  app2.post("/api/notifications/sync", requireAuth, rateLimit(20, 6e4), async (req, res) => {
    const { created, notifications } = syncUserSmartNotifications(req.authUser.id);
    const prefs = getUserNotificationPrefs(req.authUser.id);
    const subs = getUserPushSubscriptions(req.authUser.id);
    const clientHourRaw = Number(req.body?.localHour);
    const localHour = Number.isFinite(clientHourRaw) ? clientHourRaw : (/* @__PURE__ */ new Date()).getHours();
    const canPushNow = prefs.pushEnabled && subs.length > 0 && !isWithinQuietHours(localHour, prefs);
    let pushAttempted = 0;
    let pushDelivered = 0;
    if (canPushNow && created.length > 0) {
      const topAlert = created[0];
      const isEn = req.authUser.preferredLanguage === "en";
      for (const sub of subs) {
        pushAttempted += 1;
        const result = await sendWebPushMessage(sub, {
          title: isEn ? topAlert.titleEn : topAlert.titleVi,
          body: isEn ? topAlert.bodyEn : topAlert.bodyVi,
          tag: topAlert.dedupeKey,
          targetScreen: topAlert.targetScreen
        });
        if (result.ok) pushDelivered += 1;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }
    res.json({
      createdCount: created.length,
      pushAttempted,
      pushDelivered,
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length
    });
  });
  app2.post("/api/notifications/:id/read", requireAuth, (req, res) => {
    const item = markNotificationRead(req.authUser.id, String(req.params.id));
    if (!item) {
      res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng b\xE1o." });
      return;
    }
    res.json({ notification: item });
  });
  app2.post("/api/notifications/read-all", requireAuth, (req, res) => {
    const count = markAllNotificationsRead(req.authUser.id);
    res.json({ updated: count });
  });
  app2.delete("/api/notifications/:id", requireAuth, (req, res) => {
    const ok = dismissNotification(req.authUser.id, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng b\xE1o." });
      return;
    }
    res.json({ ok: true });
  });
  app2.get("/api/notifications/preferences", requireAuth, (req, res) => {
    res.json({ preferences: getUserNotificationPrefs(req.authUser.id) });
  });
  app2.put("/api/notifications/preferences", requireAuth, (req, res) => {
    const parsed = notificationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "C\xE0i \u0111\u1EB7t th\xF4ng b\xE1o kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveUserNotificationPrefs(req.authUser.id, parsed.data);
    res.json({ preferences: saved });
  });
  app2.get("/api/push/public-key", (_req, res) => {
    res.json(getVapidPublicInfo());
  });
  app2.post("/api/push/subscribe", requireAuth, rateLimit(15, 6e4), (req, res) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "\u0110\u0103ng k\xFD th\xF4ng b\xE1o \u0111\u1EA9y kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      upsertPushSubscription(
        req.authUser.id,
        parsed.data,
        String(req.headers["user-agent"] || "")
      );
      res.status(201).json({ ok: true });
    } catch (e) {
      if (e.message === "INVALID_PUSH_ENDPOINT") {
        res.status(400).json({ error: "INVALID_ENDPOINT", message: "Endpoint th\xF4ng b\xE1o \u0111\u1EA9y kh\xF4ng an to\xE0n." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 \u0111\u0103ng k\xFD th\xF4ng b\xE1o \u0111\u1EA9y." });
    }
  });
  app2.delete("/api/push/unsubscribe", requireAuth, (req, res) => {
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : void 0;
    removePushSubscription(req.authUser.id, endpoint);
    res.json({ ok: true });
  });
  app2.post("/api/push/test", requireAuth, rateLimit(6, 6e4), async (req, res) => {
    const subs = getUserPushSubscriptions(req.authUser.id);
    if (subs.length === 0) {
      res.status(400).json({
        error: "NO_PUSH_SUBSCRIPTION",
        message: "Thi\u1EBFt b\u1ECB n\xE0y ch\u01B0a b\u1EADt quy\u1EC1n th\xF4ng b\xE1o \u0111\u1EA9y."
      });
      return;
    }
    let delivered = 0;
    let lastError;
    for (const sub of subs) {
      const result = await sendWebPushMessage(sub, {
        title: "Thi\xEAn M\u1EC7nh AI \xB7 Th\u1EED nghi\u1EC7m th\xE0nh c\xF4ng",
        body: "Th\xF4ng b\xE1o \u0111\u1EA9y th\xF4ng minh c\xE1 nh\xE2n h\xF3a \u0111\xE3 s\u1EB5n s\xE0ng ho\u1EA1t \u0111\u1ED9ng tr\xEAn thi\u1EBFt b\u1ECB n\xE0y.",
        tag: "tm-push-test",
        targetScreen: "dashboard"
      });
      if (result.ok) delivered += 1;
      else {
        lastError = result.error;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }
    res.json({ delivered, total: subs.length, lastError });
  });
  app2.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
    const vapid = getVapidPublicInfo();
    res.json(getAdminOverview(vapid.mode, isGeminiConfigured()));
  });
  app2.get("/api/admin/users", requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.q === "string" ? req.query.q : "";
    const filter = typeof req.query.filter === "string" ? req.query.filter : "all";
    res.json({ users: listAdminUsers(search, filter) });
  });
  app2.patch("/api/admin/users/:id/status", requireAuth, requireAdmin, (req, res) => {
    const parsed = adminUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Tr\u1EA1ng th\xE1i kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      const updated = setAdminUserStatus(req.authUser.id, String(req.params.id), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y ng\u01B0\u1EDDi d\xF9ng." });
        return;
      }
      res.json({ user: updated });
    } catch (e) {
      if (e.message === "CANNOT_SUSPEND_ADMIN") {
        res.status(403).json({
          error: "CANNOT_SUSPEND_ADMIN",
          message: "Kh\xF4ng th\u1EC3 t\u1EA1m kh\xF3a t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng g\u1ED1c."
        });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i t\xE0i kho\u1EA3n." });
    }
  });
  app2.get("/api/admin/audit", requireAuth, requireAdmin, (req, res) => {
    const limit = Number(req.query.limit || 100);
    res.json({ logs: getAdminAuditLogs(Number.isFinite(limit) ? limit : 100) });
  });
  app2.get("/api/admin/export-csv", requireAuth, requireAdmin, (_req, res) => {
    const rows = listAdminUsers("", "all");
    const header = [
      "email",
      "fullName",
      "role",
      "status",
      "authProvider",
      "emailVerified",
      "hasBirthProfile",
      "predictionCount",
      "verifiedCount",
      "councilCount",
      "pushSubscribed",
      "visitCount",
      "createdAt",
      "lastActiveAt"
    ];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...rows.map(
        (r) => [
          r.email,
          r.fullName,
          r.role,
          r.status,
          r.authProvider,
          r.emailVerified,
          r.hasBirthProfile,
          r.predictionCount,
          r.verifiedCount,
          r.councilCount,
          r.pushSubscribed,
          r.visitCount,
          r.createdAt,
          r.lastActiveAt ?? ""
        ].map(escapeCsvCell).join(",")
      )
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="thien-menh-users-report.csv"');
    res.send("\uFEFF" + lines.join("\r\n"));
  });
  app2.post("/api/admin/notifications/send", requireAuth, requireAdmin, rateLimit(20, 6e4), async (req, res) => {
    const parsed = adminBroadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "N\u1ED9i dung th\xF4ng b\xE1o ch\u01B0a \u0111\u1EA7y \u0111\u1EE7." });
      return;
    }
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.targetScreen) ? parsed.data.targetScreen : "dashboard";
    const { count, pushTargets } = createAdminBroadcast({
      adminId: req.authUser.id,
      audience: parsed.data.audience,
      targetUserId: parsed.data.targetUserId,
      titleVi: parsed.data.titleVi,
      bodyVi: parsed.data.bodyVi,
      titleEn: parsed.data.titleEn,
      bodyEn: parsed.data.bodyEn,
      targetScreen: safeScreen,
      priority: parsed.data.priority
    });
    let pushDelivered = 0;
    for (const target of pushTargets) {
      const result = await sendWebPushMessage(target.subscription, {
        title: target.title,
        body: target.body,
        tag: target.tag,
        targetScreen: target.targetScreen
      });
      if (result.ok) pushDelivered += 1;
      if (result.expired) removeExpiredPushSubscription(target.subscription.endpoint);
    }
    res.status(201).json({
      inAppSent: count,
      pushTargets: pushTargets.length,
      pushDelivered
    });
  });
  return app2;
}

// server/vercelEntry.ts
var app = createApiApp();
var vercelEntry_default = app;
export {
  vercelEntry_default as default
};
