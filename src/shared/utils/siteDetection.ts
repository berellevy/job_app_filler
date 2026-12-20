export type SupportedSite = 'workday' | 'greenhouse' | 'greenhouseReact';

const WORKDAY_HOST_SUFFIXES = ['myworkdayjobs.com', 'myworkdaysite.com'];
const GREENHOUSE_REACT_HOSTS = ['job-boards.greenhouse.io'];
const GREENHOUSE_CLASSIC_HOSTS = [
  'boards.greenhouse.io',
  'boards.eu.greenhouse.io',
];

export function hostMatches(host: string, suffix: string): boolean {
  return (
    host === suffix || host.endsWith(`.${suffix}`) || host.endsWith(suffix)
  );
}

export function detectSiteFromHost(host: string): SupportedSite | null {
  if (WORKDAY_HOST_SUFFIXES.some((suffix) => hostMatches(host, suffix))) {
    return 'workday';
  }
  if (GREENHOUSE_REACT_HOSTS.some((suffix) => hostMatches(host, suffix))) {
    return 'greenhouseReact';
  }
  if (
    GREENHOUSE_CLASSIC_HOSTS.some((suffix) => hostMatches(host, suffix)) ||
    hostMatches(host, 'greenhouse.io')
  ) {
    return host.includes('job-boards.') ? 'greenhouseReact' : 'greenhouse';
  }
  return null;
}

export function detectEmbeddedGreenhouse(
  root: ParentNode = document,
): SupportedSite | null {
  if (
    root.querySelector(
      '.application--container, .application--form, #application-form, [class*="application--"], .text-input-wrapper',
    )
  ) {
    return 'greenhouseReact';
  }
  if (
    root.querySelector(
      '#application, #main_fields, #grnhse_app, #greenhouse_job_app, form#application_form',
    )
  ) {
    return 'greenhouse';
  }
  const iframe = root.querySelector(
    'iframe[src*="greenhouse.io"], iframe[id*="grnhse"], iframe[src*="boards.greenhouse"]',
  );
  if (iframe) {
    return 'greenhouse';
  }
  return null;
}

export function detectWorkdayApp(root: ParentNode = document): boolean {
  return Boolean(
    root.querySelector(
      '[data-automation-id="jobSearch"], [data-automation-id^="formField-"], [data-automation-id="jobPostingPage"]',
    ),
  );
}

export function detectSupportedSite(
  host: string = window.location.host,
  root: ParentNode = document,
): SupportedSite | null {
  return (
    detectSiteFromHost(host) ||
    (detectWorkdayApp(root) ? 'workday' : null) ||
    detectEmbeddedGreenhouse(root)
  );
}

export function isSupportedJobPage(
  host: string = window.location.host,
  root: ParentNode = document,
): boolean {
  return detectSupportedSite(host, root) !== null;
}

export function isCareersLikePage(
  host: string = window.location.host,
  pathname: string = window.location.pathname,
): boolean {
  return /career|jobs?|apply|greenhouse|workday|recruit|talent|opening/i.test(
    `${host} ${pathname}`,
  );
}

export function shouldInjectPageScript(
  host: string = window.location.host,
  root: ParentNode = document,
): boolean {
  return detectSupportedSite(host, root) !== null;
}
