import type {
  ForwardRefNode,
  NodeAttributeKey,
  NodeAttributesObject,
  NodeModel,
  Port,
} from '@ts-graphviz/common';
import { AttributesGroup } from './AttributesGroup.js';
import { DotObject } from './DotObject.js';

/**
 * DOT object class representing a node.
 * @group Models
 * @example
 * ```ts
 * import { Node } from '@ts-graphviz/core';
 *
 * const node = new Node('a', { shape: 'record', label: '<p1> Start' });
 * const withPort = node.port({ port: 'p1', compass: 'n' });
 * ```
 */
export class Node extends DotObject implements NodeModel {
  public get $$type(): 'Node' {
    return 'Node';
  }
  public comment?: string;

  public readonly attributes: AttributesGroup<NodeAttributeKey>;

  constructor(
    public readonly id: string,
    attributes?: NodeAttributesObject,
  ) {
    super();
    this.attributes = new AttributesGroup(attributes);
  }

  public port(port: string | Partial<Port>): ForwardRefNode {
    if (typeof port === 'string') {
      return { id: this.id, port };
    }
    return { id: this.id, ...port };
  }
}
