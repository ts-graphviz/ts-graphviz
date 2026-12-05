import { digraph, fromDot, toDot } from 'ts-graphviz';
import { describe, expect, it } from 'vitest';

describe('ports and compass points', { tags: ['SM-2'] }, () => {
  it("rejects a port containing ':' instead of writing DOT Graphviz reads differently", () => {
    const g = digraph((g) => {
      g.edge([{ id: 'a', port: 'p:q' }, 'b']);
    });
    expect(() => toDot(g)).toThrow(
      expect.objectContaining({
        name: 'TypeError',
        code: 'TSG_ERR_INVALID_PORT',
      }),
    );
    const grouped = digraph((g) => {
      g.edge(['a', [{ id: 'b', port: 'x:' }]]);
    });
    expect(() => toDot(grouped)).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_INVALID_PORT' }),
    );
  });

  it('reads an empty compass point as none, as `dot -Tcanon` writes it', () => {
    const g = fromDot('digraph { a:p:"" -> b; c:p:ne -> d; }');
    const [first, second] = g.getEdges();
    expect(first.targets[0]).toStrictEqual({ id: 'a', port: 'p' });
    expect(second.targets[0]).toMatchObject({ port: 'p', compass: 'ne' });
  });

  it('rejects a compass point that is not a keyword when reading DOT', () => {
    expect(() => fromDot('digraph { a -> b:q:nx }')).toThrow(
      expect.objectContaining({ code: 'TSG_ERR_INVALID_EDGE_TARGETS' }),
    );
  });
});
