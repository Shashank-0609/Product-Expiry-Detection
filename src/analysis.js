const MONTHS = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const FRUIT_WORDS = [
  "apple",
  "banana",
  "berry",
  "cherry",
  "citrus",
  "coconut",
  "date",
  "fig",
  "grape",
  "kiwi",
  "lemon",
  "lime",
  "mango",
  "melon",
  "orange",
  "papaya",
  "peach",
  "pear",
  "pineapple",
  "plum",
  "pomegranate",
  "strawberry",
  "watermelon",
];

const VEGETABLE_WORDS = [
  "artichoke",
  "asparagus",
  "aubergine",
  "broccoli",
  "cabbage",
  "carrot",
  "cauliflower",
  "celery",
  "cucumber",
  "eggplant",
  "lettuce",
  "mushroom",
  "onion",
  "pepper",
  "potato",
  "pumpkin",
  "radish",
  "spinach",
  "squash",
  "tomato",
  "turnip",
  "zucchini",
];

const CATEGORY_WORDS = [
  ["Fruits", FRUIT_WORDS],
  ["Vegetables", VEGETABLE_WORDS],
  ["Dairy", ["cheese", "cream", "dairy", "milk", "yogurt", "yoghurt", "ice cream"]],
  [
    "Beverages",
    ["beverage", "bottle", "coffee", "drink", "espresso", "juice", "mug", "tea", "water", "wine"],
  ],
  [
    "Snacks",
    [
      "biscuit",
      "candy",
      "chocolate",
      "cookie",
      "cracker",
      "crisps",
      "doughnut",
      "french loaf",
      "ice lolly",
      "lollipop",
      "popcorn",
      "pretzel",
      "snack",
    ],
  ],
];

function validDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

function normalizeYear(value) {
  const year = Number(value);
  if (value.length === 2) {
    return year >= 70 ? 1900 + year : 2000 + year;
  }
  return year;
}

function dateCandidate(year, month, day, raw, start, end, precision = "day") {
  const normalized = validDate(year, month, day);
  if (!normalized) return null;
  return { date: normalized, raw, start, end, precision };
}

function expiryContextScore(text, start, end) {
  const context = text.slice(Math.max(0, start - 45), start).toUpperCase();
  const markers = /\b(EXP(?:IRY|IRES|DATE|\s*DATE)?|USE\s*BY|BEST\s*BEFORE|BBE|MFG(?:DATE|\s*DATE)?|MFD(?:DATE|\s*DATE)?|MANUFACTURED|PROD(?:UCTION)?|PACKED\s*ON)\b/g;
  const lastMarker = [...context.matchAll(markers)].at(-1)?.[0];
  if (lastMarker && /^(EXP|EXPIRY|EXPIRES|USE|BEST|BBE)/.test(lastMarker)) return 3;
  if (lastMarker) return -2;
  return 0;
}

export function findDateCandidates(text) {
  const matches = [];
  const occupied = [];

  const addMatch = (candidate) => {
    if (!candidate || occupied.some(([start, end]) => candidate.start < end && candidate.end > start)) {
      return;
    }
    matches.push({ ...candidate, score: expiryContextScore(text, candidate.start, candidate.end) });
    occupied.push([candidate.start, candidate.end]);
  };

  const monthPattern = Object.keys(MONTHS).join("|");
  const namedPatterns = [
    new RegExp(
      `\\b(\\d{1,2})[\\s./-]+(${monthPattern})[a-z]*[,.\\s/'’\`-]+(\\d{2,4})\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(${monthPattern})[a-z]*[\\s./-]+(\\d{1,2})(?:st|nd|rd|th)?[,.\\s/'’\`-]+(\\d{2,4})\\b`,
      "gi",
    ),
  ];

  for (const [patternIndex, pattern] of namedPatterns.entries()) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const raw = match[0];
      const [day, month, year] =
        patternIndex === 0
          ? [Number(match[1]), MONTHS[match[2].slice(0, 3).toUpperCase()], normalizeYear(match[3])]
          : [Number(match[2]), MONTHS[match[1].slice(0, 3).toUpperCase()], normalizeYear(match[3])];
      addMatch(dateCandidate(year, month, day, raw, start, start + raw.length));
    }
  }

  const isoPattern = /\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g;
  for (const match of text.matchAll(isoPattern)) {
    const start = match.index;
    addMatch(
      dateCandidate(
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        match[0],
        start,
        start + match[0].length,
      ),
    );
  }

  const numericPattern = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g;
  for (const match of text.matchAll(numericPattern)) {
    const start = match.index;
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = normalizeYear(match[3]);
    let day = first;
    let month = second;
    if (first <= 12 && second > 12) {
      day = second;
      month = first;
    }
    const parsed = dateCandidate(year, month, day, match[0], start, start + match[0].length);
    addMatch(
      parsed && first <= 12 && second <= 12
        ? { ...parsed, ambiguous: true }
        : parsed,
    );
  }

  const monthYearPattern = /(?<![\d./-])(0?[1-9]|1[0-2])[./-](\d{2,4})(?![./-]\d)\b/g;
  for (const match of text.matchAll(monthYearPattern)) {
    const start = match.index;
    const end = start + match[0].length;
    if (occupied.some(([occupiedStart, occupiedEnd]) => start < occupiedEnd && end > occupiedStart)) {
      continue;
    }
    const year = normalizeYear(match[2]);
    const month = Number(match[1]);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    addMatch(dateCandidate(year, month, lastDay, match[0], start, end, "month"));
  }

  return matches.sort((a, b) => b.score - a.score || a.start - b.start);
}

export function classifyLabel(label) {
  const normalized = label.toLowerCase();
  for (const [category, words] of CATEGORY_WORDS) {
    if (
      words.some((word) =>
        new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(
          normalized,
        ),
      )
    ) {
      return category;
    }
  }
  return "Other / uncertain";
}

export function describeDateStatus(date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const parsed = new Date(`${date}T00:00:00`);
  if (parsed < today) return "Past date";
  if (parsed.getTime() === today.getTime()) return "Date is today";
  return "Date is in the future";
}
