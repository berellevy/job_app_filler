import { describe, expect, it } from 'vitest';
import {
  detectEmbeddedGreenhouse,
  detectSiteFromHost,
  detectSupportedSite,
} from './siteDetection';

describe('site detection', () => {
  it('recognizes Workday and Greenhouse hosts, including job-boards', () => {
    expect(detectSiteFromHost('company.myworkdayjobs.com')).toBe('workday');
    expect(detectSiteFromHost('job-boards.greenhouse.io')).toBe(
      'greenhouseReact',
    );
    expect(detectSiteFromHost('boards.greenhouse.io')).toBe('greenhouse');
  });

  it('detects embedded Greenhouse forms on company career pages', () => {
    document.body.innerHTML =
      '<div class="application--container"><input /></div>';
    expect(detectEmbeddedGreenhouse(document)).toBe('greenhouseReact');
    expect(detectSupportedSite('fundraiseup.com', document)).toBe(
      'greenhouseReact',
    );
  });
});
