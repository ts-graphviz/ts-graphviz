import { createRef } from 'react';
import type { EdgeModel } from 'ts-graphviz';
import { describe, expect, it } from 'vitest';
import { createRoot } from '../createRoot.js';
import { expectEdge } from '../test-utils/assertions.js';
import '../types.js';
import { elementToDot, render } from '../test-utils/render.js';
import { Digraph } from './Digraph.js';
import { Edge } from './Edge.js';
import { Node } from './Node.js';

describe('Edge Component', () => {
  describe('Basic Rendering', () => {
    it('renders edge between two nodes', async () => {
      const dot = await elementToDot(
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Edge targets={['A', 'B']} />
        </Digraph>,
      );
      expect(dot).toMatchInlineSnapshot(`
        "digraph {
          "A";
          "B";
          "A" -> "B";
        }"
      `);
    });

    it('renders edge with label attribute', async () => {
      const dot = await elementToDot(
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Edge targets={['A', 'B']} label="Test Edge" />
        </Digraph>,
      );
      expect(dot).toMatchInlineSnapshot(`
        "digraph {
          "A";
          "B";
          "A" -> "B" [
            label = "Test Edge";
          ];
        }"
      `);
    });

    it('renders edge with multiple attributes', async () => {
      const dot = await elementToDot(
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Edge
            targets={['A', 'B']}
            label="Styled Edge"
            color="red"
            style="dashed"
          />
        </Digraph>,
      );
      expect(dot).toMatchInlineSnapshot(`
        "digraph {
          "A";
          "B";
          "A" -> "B" [
            label = "Styled Edge";
            color = "red";
            style = "dashed";
          ];
        }"
      `);
    });
  });

  describe('Multi-target Edges', () => {
    it('renders edge with multiple targets', async () => {
      const dot = await elementToDot(
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Node id="C" />
          <Edge targets={['A', 'B', 'C']} />
        </Digraph>,
      );
      expect(dot).toMatchInlineSnapshot(`
        "digraph {
          "A";
          "B";
          "C";
          "A" -> "B" -> "C";
        }"
      `);
    });

    it('renders edge with port specifications', async () => {
      const dot = await elementToDot(
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Edge
            targets={[
              { id: 'A', port: 'e' },
              { id: 'B', port: 'w' },
            ]}
          />
        </Digraph>,
      );
      expect(dot).toMatchInlineSnapshot(`
        "digraph {
          "A";
          "B";
          "A":"e":"_" -> "B":"w":"_";
        }"
      `);
    });
  });

  describe('React Integration', () => {
    it('provides access to EdgeModel via createRef', async () => {
      const edgeRef = createRef<EdgeModel>();
      const root = createRoot();

      await render(
        root,
        <Digraph>
          <Node id="A" />
          <Node id="B" />
          <Edge targets={['A', 'B']} ref={edgeRef} label="Test Edge" />
        </Digraph>,
      );

      expect(edgeRef.current).not.toBeNull();
      if (edgeRef.current) {
        expectEdge(edgeRef.current);
        expect(edgeRef.current.targets).toHaveLength(2);
        expect(edgeRef.current.targets[0]).toMatchObject({ id: 'A' });
        expect(edgeRef.current.targets[1]).toMatchObject({ id: 'B' });
        expect(edgeRef.current.attributes.get('label')).toBe('Test Edge');
      }
    });

    it('provides access to EdgeModel via function ref', async () => {
      // Assigned in a callback, which TypeScript does not see.
      let edgeModel = null as EdgeModel | null;
      const root = createRoot();

      await render(
        root,
        <Digraph>
          <Node id="X" />
          <Node id="Y" />
          <Edge
            targets={['X', 'Y']}
            ref={(edge) => {
              edgeModel = edge;
            }}
            color="blue"
          />
        </Digraph>,
      );

      expect(edgeModel).not.toBeNull();
      if (edgeModel) {
        expectEdge(edgeModel);
        // After expectEdge, we know edgeModel is EdgeModel type
        const typedEdgeModel = edgeModel as EdgeModel;
        expect(typedEdgeModel.targets).toHaveLength(2);
        expect(typedEdgeModel.attributes.get('color')).toBe('blue');
      }
    });
  });
});
