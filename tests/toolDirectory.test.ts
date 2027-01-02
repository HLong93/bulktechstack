import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ToolDirectory } from '../src/components/ToolDirectory';
import { paths } from '../src/dnsGuides/routes';

const render = (path: string) => renderToStaticMarkup(createElement(ToolDirectory, { path }));

it('links provider checks, setup guides and help from the initial home directory', () => {
  const home = render('/');
  for (const path of [...paths, '/csv-batch-capacity-planner/', '/compare/', '/dns-stack-decoder/', '/methodology/', '/help/', '/invoice/']) {
    expect(home).toContain(`href="${path}"`);
  }
  expect(home).toContain('/extensions/chrome-bulktechstack"');
  expect(home).toContain('/packages/cli"');
});

it('keeps comparisons and prospect segmentation in context', () => {
  for (const path of ['/builtwith-vs-wappalyzer/', '/vs-builtwith/', '/mxtoolbox-alternative/', '/wappalyzer-alternative/', '/vs-runsonwhat/']) {
    expect(render('/compare/')).toContain(`href="${path}"`);
  }
  expect(render('/csv-tech-stack-checker/')).toContain('href="/csv-batch-capacity-planner/"');
  expect(render('/csv-tech-stack-checker/')).toContain('href="/for-outbound-sdrs/"');
  expect(render('/pricing/')).toBe('');
});
