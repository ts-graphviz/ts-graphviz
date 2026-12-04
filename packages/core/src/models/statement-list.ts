import {
  type AttributeAssignmentModel,
  isAttributeAssignmentModel,
} from '@ts-graphviz/common';

// Every statement of a graph was added as a model of its kind.
const isAssignment = isAttributeAssignmentModel as (
  statement: object,
) => statement is AttributeAssignmentModel;

/**
 * The statements of a graph, in their order, each once, and the attribute
 * assignments among them by key, so that the graph's attribute methods
 * answer without a scan of the statements.
 *
 * The statements change only through the methods here, and each keeps the
 * assignments by key right or forgets them (they are then read again from
 * the statements): no method of a graph can leave them stale.
 */
export class StatementList {
  /**
   * The statements, in two parts: `#head` then `#body`. `#head` holds only
   * assignments, so that one is put after the leading assignments without
   * the statements that follow being moved.
   */
  #head = new Set<object>();
  #body = new Set<object>();

  /**
   * The assignments of each key, in the order of the statements; the keys,
   * in the order each is first assigned. `undefined` when a change left it
   * unknown: the next read fills it from the statements.
   */
  #byKey: Map<string, AttributeAssignmentModel[]> | undefined = new Map();

  get size(): number {
    return this.#head.size + this.#body.size;
  }

  toArray(): object[] {
    // Spreading two sets is two to three times slower than `Array.from` of
    // one, and most graphs have no assignment in `#head`.
    if (this.#head.size === 0) return Array.from(this.#body);
    return [...this.#head, ...this.#body];
  }

  /** Add a statement after the others, unless it is one of them. */
  add(statement: object): void {
    if (this.#head.has(statement)) return;
    const size = this.#body.size;
    this.#body.add(statement);
    if (this.#body.size === size) return;
    if (this.#byKey === undefined || !isAssignment(statement)) {
      return;
    }
    // The last statement: after the assignments of its key, and its key,
    // if new, after the other keys.
    const same = this.#byKey.get(statement.key);
    if (same === undefined) this.#byKey.set(statement.key, [statement]);
    else same.push(statement);
  }

  /**
   * Add an assignment of a key that has none after the leading assignments.
   */
  addAfterLeadingAssignments(assignment: AttributeAssignmentModel): void {
    for (const statement of this.#body) {
      if (!isAssignment(statement)) break;
      this.#body.delete(statement);
      this.#head.add(statement);
    }
    const byKey = this.#byKey;
    this.#byKey = undefined;
    this.#head.add(assignment);
    if (byKey === undefined) return;
    // Its key comes after the keys first assigned in the leading
    // assignments and before the others.
    const leading = (same: AttributeAssignmentModel[]): boolean =>
      same[0] !== undefined && this.#head.has(same[0]);
    const entries = Array.from(byKey);
    let at = entries.length;
    while (at > 0 && !leading((entries[at - 1] as (typeof entries)[0])[1])) {
      at--;
    }
    if (at === entries.length) {
      byKey.set(assignment.key, [assignment]);
      this.#byKey = byKey;
      return;
    }
    entries.splice(at, 0, [assignment.key, [assignment]]);
    this.#byKey = new Map(entries);
  }

  /**
   * Remove a statement.
   * @returns Whether it was one of the statements.
   */
  delete(statement: object): boolean {
    if (!this.#head.delete(statement) && !this.#body.delete(statement)) {
      return false;
    }
    const byKey = this.#byKey;
    if (byKey === undefined || !isAssignment(statement)) {
      return true;
    }
    this.#byKey = undefined;
    const same = byKey.get(statement.key);
    const at = same?.indexOf(statement) ?? -1;
    // Not filed under its key (the key was changed, against its type), or
    // the first of several of its key, which then is first assigned further
    // on: the keys and their order are read again.
    if (same === undefined || at === -1 || (at === 0 && same.length > 1)) {
      return true;
    }
    if (same.length === 1) byKey.delete(statement.key);
    else same.splice(at, 1);
    this.#byKey = byKey;
    return true;
  }

  /** Put a statement in the place of another. */
  replace(replaced: object, statement: object): void {
    this.#byKey = undefined;
    const swap = (s: object): object => (s === replaced ? statement : s);
    // One part: the statement put in may not be an assignment.
    this.#body = new Set(this.toArray().map(swap));
    this.#head = new Set();
  }

  /** The assignments of a key, in the order of the statements. */
  assignmentsOf(key: string): ReadonlyArray<AttributeAssignmentModel> {
    return this.#assignments().get(key) ?? [];
  }

  /** The keys assigned, in the order each is first assigned. */
  assignedKeys(): string[] {
    return Array.from(this.#assignments().keys());
  }

  #assignments(): Map<string, AttributeAssignmentModel[]> {
    if (this.#byKey !== undefined) return this.#byKey;
    const byKey = new Map<string, AttributeAssignmentModel[]>();
    for (const part of [this.#head, this.#body]) {
      for (const statement of part) {
        if (!isAssignment(statement)) continue;
        const same = byKey.get(statement.key);
        if (same === undefined) byKey.set(statement.key, [statement]);
        else same.push(statement);
      }
    }
    this.#byKey = byKey;
    return byKey;
  }
}
