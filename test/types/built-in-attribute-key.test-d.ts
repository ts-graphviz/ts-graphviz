import type {
  Attribute,
  AttributeKey,
  Attributes,
  AttributesObject,
  AttributeTuple,
  BuiltInAttributeKey,
  NodeAttributeKey,
} from 'ts-graphviz';
import { describe, expectTypeOf, it } from 'vitest';

// `BuiltInAttributeKey<T, E>` with `any` for the built-in keys `T`.

/** The attribute types of a schema that changes `color` and adds `myKey`. */
type Changed = { color: number; myKey: string };

describe('BuiltInAttributeKey', () => {
  it('excludes the keys of the schema from concrete keys', () => {
    expectTypeOf<
      BuiltInAttributeKey<NodeAttributeKey>
    >().toEqualTypeOf<NodeAttributeKey>();
    expectTypeOf<
      BuiltInAttributeKey<NodeAttributeKey, Changed>
    >().toEqualTypeOf<Exclude<NodeAttributeKey, 'color'>>();
    expectTypeOf<
      BuiltInAttributeKey<'color' | 'label', Changed>
    >().toEqualTypeOf<'label'>();
  });

  it('is any for any keys without a schema', () => {
    expectTypeOf<BuiltInAttributeKey<any>>().toBeAny();
    expectTypeOf<BuiltInAttributeKey<any, Record<never, never>>>().toBeAny();
    // The keys of `Attributes<any>` stay any string.
    const attributes = {} as Attributes<any>;
    attributes.set('anything', 1);
    const object: AttributesObject<any> = { label: 'a', anything: 1 };
    expectTypeOf(object).toEqualTypeOf<AttributesObject<any>>();
    expectTypeOf<['anything', number]>().toExtend<AttributeTuple<any>>();
  });

  it('is never for any keys with a schema that has keys', () => {
    // `Exclude<any, keyof E>` would be `any`.
    expectTypeOf<BuiltInAttributeKey<any, Changed>>().toBeNever();

    // Only the keys of the schema are left.
    type Tuple = AttributeTuple<any, Changed>;
    expectTypeOf<['color', number]>().toExtend<Tuple>();
    expectTypeOf<['myKey', string]>().toExtend<Tuple>();
    expectTypeOf<['label', string]>().not.toExtend<Tuple>();
    const object: AttributesObject<any, Changed> = { color: 1, myKey: 'a' };
    expectTypeOf(object).toEqualTypeOf<AttributesObject<any, Changed>>();
    // @ts-expect-error not a key of the schema
    const other: AttributesObject<any, Changed> = { label: 'a' };
    expectTypeOf(other).toEqualTypeOf<AttributesObject<any, Changed>>();

    const attributes = {} as Attributes<any, Changed>;
    expectTypeOf(attributes.getAttribute('color')).toEqualTypeOf<
      number | undefined
    >();
    // Another key is still accepted, as a built-in attribute of any kind.
    expectTypeOf(attributes.getAttribute('label')).toEqualTypeOf<
      Attribute<AttributeKey> | undefined
    >();
  });
});
