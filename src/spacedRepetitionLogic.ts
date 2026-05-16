export interface BaseSpacedItem {
  interval: number;
  repetition: number;
  easeFactor: number;
  nextReviewDate: number;
}

export interface Flashcard extends BaseSpacedItem {
  id: string;
  front: string;
  back: string;
  subject: string;
}

export interface ErrorLedgerItem extends BaseSpacedItem {
  id: string;
  concept: string;
  dateAdded: string;
}

export type ReviewGrade = 1 | 2 | 3 | 4; // 1 = Again, 2 = Hard, 3 = Good, 4 = Easy

// SuperMemo-2 (SM-2) algorithm simplified
export function calculateNextReview<T extends BaseSpacedItem>(item: T, grade: ReviewGrade): T {
  let { interval, repetition, easeFactor } = item;

  if (grade >= 3) {
    if (repetition === 0) {
      interval = 1;
    } else if (repetition === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetition++;
  } else {
    repetition = 0;
    interval = 1;
  }

  // Adjust ease factor
  easeFactor = easeFactor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;

  const now = Date.now();
  // Next review date: now + interval in days
  const nextReviewDate = now + interval * 24 * 60 * 60 * 1000;

  return {
    ...item,
    interval,
    repetition,
    easeFactor,
    nextReviewDate
  };
}

export function getItemsToReview<T extends BaseSpacedItem>(items: T[]): T[] {
  const now = Date.now();
  return items.filter(c => c.nextReviewDate <= now);
}
