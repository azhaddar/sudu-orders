// Priority score: a points scorecard, the same idea as a hospital early-warning
// score. Each factor gets points from a fixed band, the points are added up,
// and the total becomes High, Medium or Low. It is a set of rules, not a
// learned model, so anyone can check a score by hand.
//
// The bands live in these three tables so they can be tuned without touching
// any logic. Two places read them: priority() below, which works out the score
// shown for each order, and the repository, which turns the same tables into
// SQL so the database can sort every order by priority. Change a number here
// and both follow.

// Checked top to bottom; the first band the order fits wins. Later than
// 14 days scores 0.
export const DUE_DATE_POINTS = [
  { upToDays: -1, points: 70 }, // overdue
  { upToDays: 0, points: 60 },  // due today
  { upToDays: 2, points: 50 },
  { upToDays: 7, points: 25 },
  { upToDays: 14, points: 15 },
];

// Under 1,000 scores 0.
export const QUANTITY_POINTS = [
  { atLeast: 10_000, points: 30 },
  { atLeast: 5_000, points: 20 },
  { atLeast: 1_000, points: 10 },
];

// Below 25 is Low.
export const PRIORITY_LABELS = [
  { atLeast: 50, label: 'High' },
  { atLeast: 25, label: 'Medium' },
];

// Returns null for Completed orders: finished work has no priority.
// The points behind the score are returned too, so the screen can show
// why an order got its label.
export function priority({ status, dueDate, quantity }, today) {
  if (status === 'Completed') return null;

  const daysLeft = Math.round((Date.parse(dueDate) - Date.parse(today)) / 86_400_000);
  const dueDatePoints = DUE_DATE_POINTS.find((band) => daysLeft <= band.upToDays)?.points ?? 0;
  const quantityPoints = QUANTITY_POINTS.find((band) => quantity >= band.atLeast)?.points ?? 0;
  const score = dueDatePoints + quantityPoints;
  const label = PRIORITY_LABELS.find((band) => score >= band.atLeast)?.label ?? 'Low';

  return { score, label, points: { dueDate: dueDatePoints, quantity: quantityPoints } };
}
