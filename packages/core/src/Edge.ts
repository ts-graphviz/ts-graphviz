import {
  type AttributesGroupModel,
  type EdgeAttributeKey,
  type EdgeAttributesObject,
  type EdgeModel,
  type EdgeTargetTuple,
  isNodeRefLike,
} from '@ts-graphviz/common';
import { AttributesGroup } from './AttributesGroup.js';
import { DotObject } from './DotObject.js';

/**
 * DOT object class representing an edge between two or more nodes.
 * @group Models
 * @example
 * ```ts
 * import { Node, Edge } from '@ts-graphviz/core';
 *
 * const a = new Node('a');
 * const b = new Node('b');
 * const edge = new Edge([a, b], { label: 'connects', color: 'blue' });
 * ```
 */
export class Edge extends DotObject implements EdgeModel {
  public get $$type(): 'Edge' {
    return 'Edge';
  }

  public comment?: string;

  public readonly attributes: AttributesGroupModel<EdgeAttributeKey>;

  constructor(
    public readonly targets: EdgeTargetTuple,
    attributes?: EdgeAttributesObject,
  ) {
    super();
    if (
      targets.length < 2 &&
      (isNodeRefLike(targets[0]) && isNodeRefLike(targets[1])) === false
    ) {
      throw Error(
        'The element of Edge target is missing or not satisfied as Edge target.',
      );
    }
    this.attributes = new AttributesGroup(attributes);
  }
}
