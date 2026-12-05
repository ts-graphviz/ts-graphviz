import {
  type AttributeKey,
  checkAttributeValue,
  type DotValue,
  isEscString,
  isHTMLLike,
  type ReadonlyAttributes,
} from '@ts-graphviz/common';
import type { CreateElement } from '../../../../builder/types.js';
import type { AttributeASTNode } from '../../../../types.js';
import { literalFromKey, literalFromValue } from '../../../literal.js';

/**
 * Converts an attribute key-value pair into an {@link AttributeASTNode}.
 *
 * A `string` value is literal text and is escaped completely; an
 * {@link EscStringValue} is written as is; an {@link HTMLLikeValue} becomes
 * an HTML string; numbers and booleans are written unquoted. The key is
 * written bare when it is a DOT identifier and quoted otherwise.
 *
 * The value is checked as a model checks it when it is set, since a model
 * built by hand or a class that overrides `setAttribute` can skip that.
 *
 * @param createElement - The createElement function to use.
 * @param key - The attribute key.
 * @param value - The attribute value associated with {@link key}.
 * @returns An {@link AttributeASTNode} representing the attribute.
 * @throws A `RangeError` with code `TSG_ERR_INVALID_ATTRIBUTE_VALUE` for a
 * line break in the value of a link, id or target attribute.
 */
export function convertAttribute(
  createElement: CreateElement,
  key: string,
  value: DotValue,
): AttributeASTNode {
  // A value of another type (an array or object from untyped JavaScript or
  // parsed JSON) is written as its text. It is converted once, so the text
  // that is checked is the text that is written.
  const written: DotValue =
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint' ||
    isEscString(value) ||
    isHTMLLike(value)
      ? value
      : String(value);
  checkAttributeValue(key, written);
  return createElement(
    'Attribute',
    {
      // the AST types the key literal as an attribute key; a quoted key
      // holds its escaped form
      key: createElement(
        'Literal',
        literalFromKey(key) as { value: AttributeKey; kind: 'bare' | 'quoted' },
        [],
      ),
      value: createElement('Literal', literalFromValue(written), []),
    },
    [],
  );
}

/**
 * Converts the attributes of a model into {@link AttributeASTNode}s, in the
 * order they were set.
 *
 * @param createElement - The createElement function to use.
 * @param model - The model whose attributes to convert.
 */
export function convertAttributes(
  createElement: CreateElement,
  model: ReadonlyAttributes,
): AttributeASTNode[] {
  // A model made by hand with its attributes apart (`values`) still
  // converts: the guards that admit it look only at `$$type`.
  if (typeof model.getAttributeNames !== 'function') {
    const legacy = model as unknown as {
      readonly values?: ReadonlyArray<readonly [string, DotValue]>;
      readonly attributes?: {
        readonly values?: ReadonlyArray<readonly [string, DotValue]>;
      };
    };
    return (legacy.attributes?.values ?? legacy.values ?? []).map(
      ([key, value]) => convertAttribute(createElement, key, value),
    );
  }
  return model.getAttributeNames().flatMap((name) => {
    const value = model.getAttribute(name);
    return value === undefined
      ? []
      : [convertAttribute(createElement, name, value)];
  });
}
