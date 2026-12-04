import { describe, expect, it } from 'vitest';
import { AttributeAssignment } from './AttributeAssignment.js';
import { Node } from './Node.js';
import { StatementList } from './statement-list.js';

function keysAndValues(list: StatementList): [string, unknown[]][] {
  return list
    .assignedKeys()
    .map((key) => [key, list.assignmentsOf(key).map((a) => a.value)]);
}

describe('StatementList', () => {
  it('keeps each statement once, in the order added', () => {
    const list = new StatementList();
    const a = new AttributeAssignment('a', 1);
    const n = new Node('n');
    list.add(a);
    list.add(n);
    list.add(a);
    expect(list.toArray()).toStrictEqual([a, n]);
    expect(list.size).toBe(2);
    expect(keysAndValues(list)).toStrictEqual([['a', [1]]]);
  });

  it('puts an assignment after the leading ones, its key before those first assigned further on', () => {
    const list = new StatementList();
    const a = new AttributeAssignment('a', 1);
    const n = new Node('n');
    const b = new AttributeAssignment('b', 2);
    for (const s of [a, n, b]) list.add(s);
    expect(list.assignedKeys()).toStrictEqual(['a', 'b']);
    const c = new AttributeAssignment('c', 3);
    list.addAfterLeadingAssignments(c);
    expect(list.toArray()).toStrictEqual([a, c, n, b]);
    expect(list.assignedKeys()).toStrictEqual(['a', 'c', 'b']);
    // once the node is gone, `b` is a leading assignment too
    list.delete(n);
    const d = new AttributeAssignment('d', 4);
    list.addAfterLeadingAssignments(d);
    expect(list.toArray()).toStrictEqual([a, c, b, d]);
    expect(list.assignedKeys()).toStrictEqual(['a', 'c', 'b', 'd']);
  });

  it('orders the keys again when the first assignment of several of a key is removed', () => {
    const list = new StatementList();
    const a1 = new AttributeAssignment('a', 1);
    const b = new AttributeAssignment('b', 2);
    const a2 = new AttributeAssignment('a', 3);
    for (const s of [a1, b, a2]) list.add(s);
    expect(list.assignedKeys()).toStrictEqual(['a', 'b']);
    expect(list.delete(a1)).toBe(true);
    expect(list.delete(a1)).toBe(false);
    expect(keysAndValues(list)).toStrictEqual([
      ['b', [2]],
      ['a', [3]],
    ]);
  });

  it('replaces a statement in its place, a leading assignment too', () => {
    const list = new StatementList();
    const a = new AttributeAssignment('a', 1);
    const n = new Node('n');
    list.add(n);
    // `a` and `b` are the leading assignments
    list.addAfterLeadingAssignments(a);
    const b = new AttributeAssignment('b', 2);
    list.addAfterLeadingAssignments(b);
    expect(list.assignedKeys()).toStrictEqual(['a', 'b']);
    const m = new Node('m');
    list.replace(a, m);
    expect(list.toArray()).toStrictEqual([m, b, n]);
    expect(keysAndValues(list)).toStrictEqual([['b', [2]]]);
    // `b` no longer leads: a new assignment is the first statement
    const c = new AttributeAssignment('c', 3);
    list.addAfterLeadingAssignments(c);
    expect(list.toArray()).toStrictEqual([c, m, b, n]);
    expect(list.assignedKeys()).toStrictEqual(['c', 'b']);
  });
});
