import { describe, it, expect } from 'vitest';
import { dueHint, splitProduct, formatOrderId, formatDate, todayInFactory } from '../format.js';

describe('format helpers', () => {
  const today = '2026-12-01';

  it('describes how far away the due date is', () => {
    expect(dueHint({ dueDate: '2026-12-02', status: 'Pending' }, today)).toEqual({ text: 'in 1 day', overdue: false });
    expect(dueHint({ dueDate: '2026-12-04', status: 'Pending' }, today)).toEqual({ text: 'in 3 days', overdue: false });
    expect(dueHint({ dueDate: today, status: 'In Progress' }, today)).toEqual({ text: 'due today', overdue: false });
  });

  it('marks only open orders as overdue', () => {
    expect(dueHint({ dueDate: '2026-11-28', status: 'In Progress' }, today)).toEqual({ text: '3 days overdue', overdue: true });
    expect(dueHint({ dueDate: '2026-11-28', status: 'Completed' }, today)).toEqual({ text: '3 days ago', overdue: false });
  });

  it('splits the SKU code from the product name when there is one', () => {
    expect(splitProduct('PKG-C1208 Corrugated Carton 12x10x8')).toEqual({ sku: 'PKG-C1208', name: 'Corrugated Carton 12x10x8' });
    expect(splitProduct('Custom gift box')).toEqual({ sku: '', name: 'Custom gift box' });
  });

  it('formats IDs and dates the way the design shows them', () => {
    expect(formatOrderId(7)).toBe('#0007');
    expect(formatDate('2026-12-04')).toBe('4 Dec 2026');
  });

  it('uses the Malaysian calendar date for today', () => {
    expect(todayInFactory(new Date('2026-11-30T23:00:00Z'))).toBe('2026-12-01');
  });
});
