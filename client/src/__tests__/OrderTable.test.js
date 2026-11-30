// @vitest-environment jsdom
// (jsdom gives the test a fake browser page, so the component can be drawn
// and clicked without opening a real browser.)
import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import OrderTable from '../components/OrderTable.vue';

const ORDERS = [
  { id: 2, productName: 'LBL-T200 Thermal Shipping Label 100x150', quantity: 20000, status: 'Pending', dueDate: '2026-12-02' },
  { id: 4, productName: 'PKG-C1612 Corrugated Carton 16x12x12', quantity: 3000, status: 'In Progress', dueDate: '2026-11-28',
    priority: { score: 80, label: 'High', points: { dueDate: 70, quantity: 10 } } },
  { id: 7, productName: 'TAP-F48 Fragile Printed Tape 48mm', quantity: 1200, status: 'Completed', dueDate: '2026-11-25' },
];

function mountTable(props = {}) {
  return mount(OrderTable, {
    props: { orders: ORDERS, busyId: null, sort: 'dueDate', order: 'asc', today: '2026-12-01', ...props },
  });
}

// The component draws both the table and the mobile cards (CSS shows one
// of them), so every query here looks inside the <table> only.
describe('OrderTable', () => {
  it('shows one row per order with the design formatting', () => {
    const table = mountTable().find('table');
    const rows = table.findAll('tbody tr');
    expect(rows).toHaveLength(3);
    expect(rows[0].text()).toContain('#0002');
    expect(rows[0].text()).toContain('LBL-T200');
    expect(rows[0].text()).toContain('20,000');
    expect(rows[1].text()).toContain('3 days overdue');
    const badge = rows[1].findAll('span').find((s) => s.text() === 'High');
    expect(badge.attributes('title')).toBe('Due date 70 + quantity 10 = 80 of 100');
    expect(rows[2].text()).toContain('Final');
    expect(rows[2].findAll('button')).toHaveLength(0);
  });

  it('reports which order and which new status when a button is pressed', async () => {
    const wrapper = mountTable();
    const table = wrapper.find('table');

    await table.find('button[aria-label="Start order #0002"]').trigger('click');
    await table.find('button[aria-label="Complete order #0004"]').trigger('click');

    const events = wrapper.emitted('change-status');
    expect(events[0]).toEqual([expect.objectContaining({ id: 2 }), 'In Progress']);
    expect(events[1]).toEqual([expect.objectContaining({ id: 4 }), 'Completed']);
  });

  it('disables only the buttons of the order being saved', () => {
    const table = mountTable({ busyId: 4 }).find('table');
    expect(table.find('button[aria-label="Complete order #0004"]').attributes('disabled')).toBeDefined();
    expect(table.find('button[aria-label="Start order #0002"]').attributes('disabled')).toBeUndefined();
  });

  it('marks the sorted column for screen readers and asks to sort on header click', async () => {
    const wrapper = mountTable();
    const headers = wrapper.findAll('thead th');
    const dueHeader = headers.find((th) => th.text().includes('Due date'));
    expect(dueHeader.attributes('aria-sort')).toBe('ascending');
    expect(headers.filter((th) => th.attributes('aria-sort'))).toHaveLength(1);

    await headers.find((th) => th.text().includes('Qty')).find('button').trigger('click');
    expect(wrapper.emitted('sort')).toEqual([['quantity']]);
  });
});
