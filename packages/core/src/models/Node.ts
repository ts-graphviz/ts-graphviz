import type {
  AttributesGroupModel,
  CommentModel,
  CommentOptions,
  EmptySchema,
  ForwardRefNode,
  HasSchema,
  NodeAttributeKey,
  NodeAttributesObject,
  NodeModel,
  Port,
  Schema,
  SchemaAttributeTypes,
} from '@ts-graphviz/common';
import { AttributesBase } from '../attributes/AttributesBase.js';
import { AttributesView } from '../attributes/AttributesView.js';
import { CommentList, STATEMENT_POSITIONS } from './comment-list.js';

// The schema of the models, for the types only (`HasSchema`): an interface
// merged with the class adds the member with nothing at run time.
export interface Node<S extends Schema = EmptySchema> extends HasSchema<S> {}

/**
 * DOT object class representing a node.
 *
 * @typeParam S - The schema of the models, which types the attributes;
 * none by default.
 * @group Models
 * @example
 * ```ts
 * import { Node } from '@ts-graphviz/core';
 *
 * const node = new Node('a', { shape: 'record', label: '<p1> Start' });
 * const withPort = node.port({ port: 'p1', compass: 'n' });
 * ```
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: the interface above has a type-only member
export class Node<S extends Schema = EmptySchema>
  extends AttributesBase<NodeAttributeKey, SchemaAttributeTypes<S, 'node'>>
  implements NodeModel<S>
{
  public get $$type(): 'Node' {
    return 'Node';
  }
  readonly #comments: CommentList = new CommentList(STATEMENT_POSITIONS);

  /** The comments attached to the node, in the order they were added. */
  public get comments(): ReadonlyArray<CommentModel> {
    return this.#comments.items;
  }

  /**
   * Attach a comment (`leading` | `trailing`).
   * @returns The comment, to remove it later.
   */
  public addComment(
    text: string,
    options?: CommentOptions<'leading' | 'trailing'>,
  ): CommentModel {
    return this.#comments.add(text, options);
  }

  /** Remove a comment that was attached to the node. */
  public removeComment(comment: CommentModel): void {
    this.#comments.remove(comment);
  }

  /**
   * The text of the first leading comment: setting replaces it (keeping its
   * kind) or adds one, and `undefined` removes it.
   * @deprecated Use `comments`, `addComment` and `removeComment`. Removed in
   * v5.
   */
  public get comment(): string | undefined {
    return this.#comments.firstLeading;
  }

  public set comment(text: string | undefined) {
    this.#comments.setFirstLeading(text);
  }

  #attributes?: AttributesView<
    NodeAttributeKey,
    SchemaAttributeTypes<S, 'node'>
  >;

  /**
   * A view of the node's attributes: every method goes to the node itself, so
   * `node.attributes.set(...)` and `node.setAttribute(...)` change the same
   * attributes.
   * @deprecated Call `getAttribute`, `setAttribute` and the others on the
   * node. Removed in v5.
   */
  public get attributes(): AttributesGroupModel<
    NodeAttributeKey,
    SchemaAttributeTypes<S, 'node'>
  > {
    this.#attributes ??= new AttributesView(this);
    return this.#attributes;
  }

  constructor(
    public readonly id: string,
    attributes?: NodeAttributesObject<S>,
  ) {
    super();
    // Once `id` is set, for an overridden `setAttribute`.
    if (attributes !== undefined) this.setAttributes(attributes);
  }

  public port(port: string | Partial<Port>): ForwardRefNode {
    if (typeof port === 'string') {
      return { id: this.id, port };
    }
    return { id: this.id, ...port };
  }
}
