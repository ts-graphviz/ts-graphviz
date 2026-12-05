import type {
  Compass,
  EdgeTarget,
  EdgeTargetTuple,
  ForwardRefNode,
} from '@ts-graphviz/common';
import { ownField } from '../../../../own-field.js';
import type {
  EdgeASTNode,
  NodeRefASTNode,
  SubgraphASTNode,
} from '../../../../types.js';
import { idFromLiteral } from '../../../literal.js';
import { nodeIdsOf } from './subgraph-nodes.js';

function toNodeRef(t: NodeRefASTNode): ForwardRefNode {
  const port = ownField(t, 'port');
  const compassLiteral = ownField(t, 'compass');
  const compass = compassLiteral ? idFromLiteral(compassLiteral) : undefined;
  const ref: { id: string; port?: string; compass?: Compass } = {
    id: idFromLiteral(t.id),
  };
  if (port) ref.port = idFromLiteral(port);
  // An empty compass point (`b:p:""`, as `dot -Tcanon` prints it) and `_`
  // ("any side") are what Graphviz takes when there is none. Any other is
  // kept for the edge to check: Graphviz only warns about one that is not
  // a compass point.
  if (compass !== undefined && compass !== '' && compass !== '_') {
    ref.compass = compass as Compass;
  }
  return ref;
}

/**
 * The ids of `{a b}` (an anonymous subgraph of plain node statements) as
 * written, so a model group comes back exactly as `fromModel` wrote it.
 */
function plainNodeIds(target: SubgraphASTNode): string[] | undefined {
  if (ownField(target, 'id') !== undefined) return undefined;
  const ids: string[] = [];
  for (const child of target.children) {
    if (child.type !== 'Node' || child.children.length > 0) return undefined;
    ids.push(idFromLiteral(child.id));
  }
  return ids;
}

/**
 * The model targets of an edge. A subgraph target becomes the group of its
 * nodes (without ports, which Graphviz ignores inside a subgraph); see
 * {@link nodeIdsOf}. `subgraphNodes` gives the nodes when the subgraph has
 * already been added to a graph, so a subgraph that is opened more than
 * once counts all of its nodes, as Graphviz does.
 */
export function convertToEdgeTargetTuple(
  edge: EdgeASTNode,
  subgraphNodes?: (index: number) => string[] | undefined,
): EdgeTargetTuple {
  // biome-ignore lint/suspicious/useIterableCallbackReturn: the switch is exhaustive over `t.type`, which TypeScript verifies via the `EdgeTarget` return type
  return edge.targets.map((t, i): EdgeTarget => {
    switch (t.type) {
      case 'NodeRef':
        return toNodeRef(t);
      case 'NodeRefList':
        return t.refs.map(toNodeRef);
      case 'Subgraph':
        return (subgraphNodes?.(i) ?? plainNodeIds(t) ?? nodeIdsOf(t)).map(
          (id) => ({ id }),
        );
    }
  }) as EdgeTargetTuple;
}
