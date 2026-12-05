import { withCode } from '../errors.js';
import { isEscString, isHTMLLike } from '../values.js';

/**
 * Attributes whose value Graphviz copies as text into links, ids and targets
 * (`-Tcmapx`, SVG, and for the URLs `-Timap` and `-Tismap`). `\n` stays the
 * two characters there, while a line break stays a line break, so writing
 * one as the other changes the value; in an image map a line break also
 * starts a new line of the output, such as another `imap` directive.
 */
const LINK_ATTRIBUTES: ReadonlySet<string> = new Set([
  'URL',
  'href',
  'edgeURL',
  'edgehref',
  'headURL',
  'headhref',
  'labelURL',
  'labelhref',
  'tailURL',
  'tailhref',
  'id',
  'target',
  'edgetarget',
  'headtarget',
  'labeltarget',
  'tailtarget',
]);

/**
 * Attributes in which Graphviz gives a line break the meaning of `\n` (a
 * centred line break in a label, a line break in a tooltip).
 */
const LINE_BREAKING_ATTRIBUTES: ReadonlySet<string> = new Set([
  'label',
  'xlabel',
  'tooltip',
  'edgetooltip',
  'headtooltip',
  'labeltooltip',
  'tailtooltip',
]);

/**
 * Whether Graphviz copies the attribute's value as text into links, ids and
 * targets, where `\n` is two characters and not a line break.
 * @hidden
 */
export function isLinkAttribute(key: string): boolean {
  return LINK_ATTRIBUTES.has(key);
}

/**
 * Whether Graphviz reads a line break in the attribute's value as `\n`.
 * @hidden
 */
export function isLineBreakingAttribute(key: string): boolean {
  return LINE_BREAKING_ATTRIBUTES.has(key);
}

/**
 * Check a value for an attribute before a model keeps it.
 *
 * @throws A `RangeError` with code `TSG_ERR_INVALID_ATTRIBUTE_VALUE` for a
 * line break in the value of a link, id or target attribute (see
 * {@link isLinkAttribute}): written as `\n` it would be two other
 * characters, and in a URL written as it is it would start a new line of an
 * image map. A value that is not a string, an escString or an HTML-like
 * value is checked as the text it is written as.
 * @hidden
 */
export function checkAttributeValue(key: string, value: unknown): void {
  if (!LINK_ATTRIBUTES.has(key)) return;
  // Any other value (an array or object from untyped JavaScript or parsed
  // JSON) is written as its text, so that text is what is checked.
  const text: unknown =
    typeof value === 'string'
      ? value
      : isEscString(value) || isHTMLLike(value)
        ? value.value
        : String(value);
  if (typeof text === 'string' && /[\r\n]/.test(text)) {
    throw withCode(
      new RangeError(
        `The ${key} attribute must not contain a line break: Graphviz reads \\n in it as two characters, not a line break, and in a URL a line break would start a new line of an image map.`,
      ),
      'TSG_ERR_INVALID_ATTRIBUTE_VALUE',
    );
  }
}
