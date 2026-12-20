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

  it('detects Greenhouse React boards that use application-form markup', () => {
    document.body.innerHTML = `
      <form id="application-form" class="application--form">
        <div class="field-wrapper">
          <div class="text-input-wrapper">
            <div class="input-wrapper input-wrapper--outside-label">
              <label class="label label--outside-label">First Name</label>
              <input type="text" />
            </div>
          </div>
        </div>
      </form>
    `;
    expect(detectSiteFromHost('job-boards.greenhouse.io')).toBe(
      'greenhouseReact',
    );
    expect(detectEmbeddedGreenhouse(document)).toBe('greenhouseReact');
    expect(detectSupportedSite('job-boards.greenhouse.io', document)).toBe(
      'greenhouseReact',
    );
  });
});
