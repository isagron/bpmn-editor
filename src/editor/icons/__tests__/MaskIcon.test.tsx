import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MaskIcon } from '../MaskIcon';

describe('MaskIcon (R3.5b)', () => {
  const hostile =
    '<svg xmlns="http://www.w3.org/2000/svg"><script>window.pwned = true</script><rect onload="x()"/></svg>';

  it('does not insert SVG or script markup into the page', () => {
    const html = renderToStaticMarkup(<MaskIcon svg={hostile} color="#4f46e5" />);
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<script');
    // The only tag in the output is the wrapper span. The SVG text exists only inside the
    // percent-encoded CSS url, where it cannot be parsed as markup.
    expect(html.match(/<[a-zA-Z]/g)).toHaveLength(1);
  });

  it('applies the SVG only as a CSS mask filled with the element color', () => {
    const html = renderToStaticMarkup(<MaskIcon svg={hostile} color="#4f46e5" />);
    expect(html).toContain('mask-image');
    expect(html).toContain('background-color:#4f46e5');
    expect(html).toContain('data:image/svg+xml');
  });
});
