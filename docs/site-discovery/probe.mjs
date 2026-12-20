#!/usr/bin/env node
/**
 * Job App Filler — New Site Discovery Probe & Benchmark v2 (probe.mjs)
 *
 * Compares 4 distinct field-discovery methods side-by-side on live ATS pages:
 *   Method A: Pure XPath-per-field-type (Current JAF style)
 *   Method B: Semantic / ARIA & Label-Association Discovery
 *   Method C: Container-First Structural Clustering + Heuristic Classifier (with Shadow DOM piercing)
 *   Method D: Hybrid Discovery-to-Adapter Pipeline (Site Blueprint JSON emitter)
 *
 * Usage:
 *   node probe.mjs <url> [--click-apply] [--out blueprint.json]
 *   node probe.mjs --benchmark [--out results.json]
 */

import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright-core");
} catch {
  playwright = require("/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core");
}

const CHROME_PATH = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const BENCHMARK_SITES = [
  {
    name: "Greenhouse React (Faire)",
    ats: "greenhouse-react",
    url: "https://job-boards.greenhouse.io/faire/jobs/8872787002",
    clickApply: false,
  },
  {
    name: "Lever (Blinq)",
    ats: "lever",
    url: "https://jobs.lever.co/blinq/5056e8cd-e3d6-49b6-8d6e-0436bebeac3d/apply",
    clickApply: false,
  },
  {
    name: "Ashby (Merge)",
    ats: "ashby",
    url: "https://jobs.ashbyhq.com/merge/fe48ba75-e5aa-43e4-91fe-560733d89c89/application",
    clickApply: false,
  },
  {
    name: "Rippling ATS (CareWeather)",
    ats: "rippling",
    url: "https://ats.rippling.com/careweather/jobs/4188765d-daec-497b-95d7-5d0c0e1613ef",
    clickApply: true,
  },
  {
    name: "SmartRecruiters (Experian)",
    ats: "smartrecruiters",
    url: "https://jobs.smartrecruiters.com/oneclick-ui/company/Experian/publication/0e088f27-9794-41cf-8483-5399c74d562d?dcr_ci=Experian",
    fallbackUrl: "https://jobs.smartrecruiters.com/Experian/744000127086519-solution-engineer",
    clickApply: true,
  },
  {
    name: "Workday (SHI)",
    ats: "workday",
    url: "https://shi.wd12.myworkdayjobs.com/en-US/shicareers/job/Solutions-Engineer---Agents---Automation_JR3109-1",
    clickApply: true,
  },
];

function runAllMethodsInPage() {
  const GENERIC_LABELS = new Set(["attach", "upload", "browse", "choose file", "search", "select", "select...", "choose", "pick"]);

  const cleanText = (s) =>
    (s || "")
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\s*\*\s*$/g, "")
      .replace(/\s*\(optional\)\s*$/i, "")
      .replace(/\s*\(required\)\s*$/i, "")
      .replace(/^\*\s*/g, "")
      .trim();

  const isGenericLabel = (s) => !s || GENERIC_LABELS.has(s.toLowerCase());

  const isVisible = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  // Shadow-DOM-piercing querySelectorAll
  const queryAllDeep = (root, selector, out = [], shadowHosts = []) => {
    if (!root) return out;
    try {
      for (const el of root.querySelectorAll(selector)) out.push(el);
    } catch {}
    const all = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of all) {
      if (el.shadowRoot) {
        shadowHosts.push(el);
        queryAllDeep(el.shadowRoot, selector, out, shadowHosts);
      }
    }
    return out;
  };

  const getRootDocOrShadow = (el) => el.getRootNode?.() || document;

  const getByXPath = (xpath, root = document) => {
    try {
      const it = document.evaluate(xpath, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      const out = [];
      for (let i = 0; i < it.snapshotLength; i++) out.push(it.snapshotItem(i));
      return out;
    } catch {
      return [];
    }
  };

  const cssSignature = (el) => {
    if (!el || !(el instanceof Element)) return "";
    const tag = el.tagName.toLowerCase();
    const daid = el.getAttribute("data-automation-id");
    if (daid) return `${tag}[data-automation-id="${daid}"]`;
    const dtid = el.getAttribute("data-testid") || el.getAttribute("data-qa") || el.getAttribute("data-test");
    if (dtid) return `${tag}[data-testid="${dtid}"]`;
    const classes = [...el.classList]
      .filter((c) => !/^css-[a-z0-9]+$/i.test(c) && !/^sc-[a-z0-9]+$/i.test(c) && !/^_[a-z0-9]{6,}$/i.test(c) && c.length < 40)
      .slice(0, 3);
    if (classes.length) return `${tag}.${classes.join(".")}`;
    if (el.id && !/^\d/.test(el.id) && el.id.length < 40) return `${tag}#${el.id}`;
    return tag;
  };

  // Detect Shadow DOM & iframes
  const shadowHostEls = [];
  queryAllDeep(document, "meta-never-match", [], shadowHostEls);
  const shadowHosts = [...new Set(shadowHostEls)].map((el) => cssSignature(el));
  const iframes = [...document.querySelectorAll("iframe")].map((f) => ({
    src: f.src || "",
    id: f.id || "",
    title: f.title || "",
    visible: isVisible(f),
  }));

  // =========================================================================
  // METHOD A: Pure XPath-per-field-type (Exact current JAF XPaths)
  // =========================================================================
  const methodA = (() => {
    const jafSuites = {
      greenhouseReact: [
        { type: "TextInput", xpath: './/div[@class="text-input-wrapper"][.//input[@type="text"]]' },
        { type: "TextInput", xpath: './/div[@class="text-input-wrapper"][.//input[@type="number"]]' },
        { type: "TextInput", xpath: './/div[@class="text-input-wrapper"][.//textarea]' },
        { type: "SingleFileUpload", xpath: './/div[@class="file-upload"]' },
        { type: "SimpleDropdown", xpath: './/div[@class="select"][.//button[@aria-label="Toggle flyout"]][not(.//div[contains(@class, "is-multi")])]' },
        { type: "SimpleDropdown", xpath: './/div[@class="select"][not(.//button[@aria-label="Toggle flyout"])]' },
        { type: "SimpleDropdown", xpath: './/div[@class="select"][.//button[@aria-label="Toggle flyout"]][.//div[contains(@class, "is-multi")]]' },
        { type: "SimpleDropdown", xpath: './/fieldset[@class="checkbox"][count(.//input[@type="checkbox"]) > 1]' },
        { type: "SingleCheckbox", xpath: './/fieldset[@class="checkbox"][count(.//input[@type="checkbox"]) = 1]' },
      ],
      greenhouseClassic: [
        { type: "TextInput", xpath: ".//div[@class='field'][(./input[@type='text']) | (./label/input[@type='text'])]" },
        { type: "SingleFileUpload", xpath: ".//div[@class='field'][.//div[contains(@class, 'drop-zone')]]" },
        { type: "SimpleDropdown", xpath: ".//div[@class='field'][.//select]" },
        { type: "TextInput", xpath: ".//div[@class='field'][.//textarea]" },
        { type: "MultiCheckbox", xpath: ".//div[starts-with(@class, 'field')][count(.//input[@type='checkbox']) > 1]" },
      ],
      workday: [
        { type: "TextInput", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][.//input[@type='text']][not(.//*[@aria-haspopup])]" },
        { type: "PasswordInput", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][.//input[@type='password']][not(.//*[@aria-haspopup])]" },
        { type: "SimpleDropdown", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][.//button[@aria-haspopup='listbox']]" },
        { type: "TextInput", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][.//textarea]" },
        { type: "SingleCheckbox", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][count(.//input[@type='checkbox']) = 1]" },
        { type: "MultiCheckbox", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][count(.//input[@type='checkbox']) > 1]" },
        { type: "BooleanRadio", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][count(.//input[@type='radio']) = 2]" },
        { type: "MultiFileUpload", xpath: ".//div[starts-with(@data-automation-id, 'formField-')][.//div[@data-automation-id='file-upload-drop-zone']]" },
      ],
    };

    const seen = new Set();
    const fields = [];
    for (const [suite, defs] of Object.entries(jafSuites)) {
      for (const def of defs) {
        for (const el of getByXPath(def.xpath)) {
          if (seen.has(el)) continue;
          seen.add(el);
          const lbl = el.querySelector("label, legend");
          fields.push({
            suite,
            fieldName: cleanText(lbl?.innerText || ""),
            fieldType: def.type,
            container: cssSignature(el),
          });
        }
      }
    }
    return { count: fields.length, fields };
  })();

  // =========================================================================
  // METHOD B: Semantic / ARIA & Label-Association Discovery (Light DOM only)
  // =========================================================================
  const methodB = (() => {
    const getAriaLabel = (el) => {
      const labelledBy = el.getAttribute("aria-labelledby");
      if (labelledBy) {
        const txt = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText || "")
          .join(" ");
        if (cleanText(txt)) return { label: cleanText(txt), via: "aria-labelledby" };
      }
      if (el.id) {
        const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lab && cleanText(lab.innerText)) return { label: cleanText(lab.innerText), via: "label[for]" };
      }
      const wrapLabel = el.closest("label");
      if (wrapLabel) {
        const clone = wrapLabel.cloneNode(true);
        clone.querySelectorAll("input, select, textarea, button").forEach((n) => n.remove());
        if (cleanText(clone.textContent)) return { label: cleanText(clone.textContent), via: "wrapping-label" };
      }
      const aria = el.getAttribute("aria-label");
      if (cleanText(aria)) return { label: cleanText(aria), via: "aria-label" };
      const fs = el.closest("fieldset");
      const leg = fs?.querySelector(":scope > legend");
      if (leg && cleanText(leg.innerText)) return { label: cleanText(leg.innerText), via: "fieldset-legend" };
      return { label: "", via: "none" };
    };

    const formRoot = document.querySelector("form") || document.body;
    const selector = [
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"])',
      "textarea",
      "select",
      '[role="combobox"]',
      '[role="listbox"]',
      '[role="radiogroup"]',
    ].join(",");

    const els = [...formRoot.querySelectorAll(selector)];
    const seenRadioNames = new Set();
    const fields = [];
    for (const el of els) {
      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute("type") || "").toLowerCase();
      const role = el.getAttribute("role") || "";
      if (type !== "file" && !isVisible(el)) continue;
      if (type === "radio") {
        const rname = el.getAttribute("name") || "";
        if (rname && seenRadioNames.has(rname)) continue;
        if (rname) seenRadioNames.add(rname);
      }
      const { label, via } = getAriaLabel(el);
      let fieldType = "TextInput";
      if (type === "password") fieldType = "PasswordInput";
      else if (type === "file") fieldType = el.hasAttribute("multiple") ? "MultiFileUpload" : "SingleFileUpload";
      else if (type === "checkbox") fieldType = "SingleCheckbox";
      else if (type === "radio" || role === "radiogroup") fieldType = "BooleanRadio";
      else if (tag === "select" || role === "combobox" || role === "listbox") fieldType = "SimpleDropdown";

      fields.push({ fieldName: label, via, fieldType, control: cssSignature(el) });
    }
    return { count: fields.length, fields };
  })();

  // =========================================================================
  // METHOD C: Container-First Structural Clustering + Heuristic Classifier
  //           (Shadow-DOM-aware, outer-first containers, ranked title chain)
  // =========================================================================
  const findFormRoot = () => {
    const candidates = [
      ...queryAllDeep(document, "form"),
      ...queryAllDeep(document, ".application--container, [data-automation-id='applyFlowPage'], [data-automation-id='signInContent'], main"),
    ].filter(Boolean);
    let best = document.body;
    let bestScore = 0;
    for (const c of candidates) {
      const inputs = queryAllDeep(c, "input:not([type=hidden]), textarea, select, [role=combobox], [role=radiogroup]").length;
      if (inputs > bestScore) {
        bestScore = inputs;
        best = c;
      }
    }
    return best;
  };

  const detectWidgetLibraries = (root) => {
    const libs = [];
    if (queryAllDeep(root, '[class*="select__control"], [class*="react-select"]').length) libs.push("react-select");
    if (queryAllDeep(root, ".select2-container").length) libs.push("select2");
    if (queryAllDeep(root, '[data-automation-id^="formField-"], [data-automation-id="email"]').length) libs.push("workday-ui");
    if (queryAllDeep(root, '[class*="_yesno_"], [class*="ashby-application-form"]').length) libs.push("ashby-react");
    if (queryAllDeep(root, ".application-question").length) libs.push("lever-form");
    if (queryAllDeep(root, ".application--container, .text-input-wrapper").length) libs.push("greenhouse-react");
    if (shadowHosts.length > 0 && /smartrecruiters/i.test(location.host)) libs.push("smartrecruiters-shadow-wc");
    if (queryAllDeep(root, '[data-testid*="input"], [data-testid*="field"]').length && /rippling/i.test(location.host)) libs.push("rippling-ui");
    return libs;
  };

  const findSectionFor = (el, formRoot) => {
    const rep = el.closest('[class*="education"], [class*="experience"], [class*="work-history"], [data-automation-id*="Section"], section, .section');
    if (rep && rep !== formRoot) {
      const h = rep.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > legend, :scope > .section-header, :scope > div > h3, :scope > div > h4");
      if (h && cleanText(h.innerText) && cleanText(h.innerText).length < 80) {
        return cleanText(h.innerText);
      }
    }
    const headings = [...formRoot.querySelectorAll("h2, h3, h4, .section-heading, [class*='sectionTitle'], [class*='section-header']")].filter(isVisible);
    let lastHeading = "";
    for (const h of headings) {
      try {
        const pos = h.compareDocumentPosition(el);
        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) {
          const t = cleanText(h.innerText);
          if (t && t.length < 80) lastHeading = t;
        }
      } catch {}
    }
    return lastHeading;
  };

  const extractTitleChain = (container, primaryControl, fieldType) => {
    const rootNode = getRootDocOrShadow(container);

    // 0. For multi-choice groups (MultiCheckbox / BooleanRadio / RadioGroup) or file-upload wrappers,
    //    check <legend> and non-button container heading/label FIRST so we don't grab an option label or "Attach".
    const legend = container.querySelector("legend");
    if (legend && !isGenericLabel(cleanText(legend.innerText))) {
      return { title: cleanText(legend.innerText), source: "container-legend", confidence: 0.96 };
    }

    // Check explicit Lever / ATS label wrappers inside container (.application-label, .upload-label, etc.)
    const explicitLabelEl = container.querySelector(".application-label, .file-upload_label, [class*='upload-label'], [class*='field-label'], [class*='fieldLabel'], [class*='question-title']");
    if (explicitLabelEl && !explicitLabelEl.contains(primaryControl)) {
      const clone = explicitLabelEl.cloneNode(true);
      clone.querySelectorAll(".required, .description, [class*='helper']").forEach((n) => n.remove());
      const t = cleanText(clone.textContent);
      if (!isGenericLabel(t) && t.length < 240) {
        return { title: t, source: "explicit-label-wrapper", confidence: 0.95 };
      }
    }

    // 1. label[for] pointing to primaryControl.id (skip if generic like "Attach" or option label in multi-checkbox)
    if (primaryControl?.id && fieldType !== "MultiCheckbox") {
      const lab = rootNode.querySelector?.(`label[for="${CSS.escape(primaryControl.id)}"]`);
      if (lab) {
        const t = cleanText(lab.innerText);
        if (!isGenericLabel(t)) return { title: t, source: "label[for]", confidence: 0.98 };
      }
    }

    // 2. aria-labelledby on primaryControl or container
    const lby = primaryControl?.getAttribute?.("aria-labelledby") || container.getAttribute?.("aria-labelledby");
    if (lby) {
      const txt = lby
        .split(/\s+/)
        .map((id) => rootNode.getElementById?.(id)?.innerText || document.getElementById(id)?.innerText || "")
        .join(" ");
      const t = cleanText(txt);
      if (!isGenericLabel(t)) return { title: t, source: "aria-labelledby", confidence: 0.95 };
    }

    // 3. <label> inside container (skipping option labels for radio/checkbox groups and generic button labels)
    const totalOpts = container.querySelectorAll('input[type="radio"], input[type="checkbox"]').length;
    const labels = [...container.querySelectorAll("label")].filter((l) => {
      if (totalOpts > 1 && l.querySelector('input[type="radio"], input[type="checkbox"]')) return false;
      const clone = l.cloneNode(true);
      clone.querySelectorAll("input, select, textarea, button, .description, [class*='description'], [class*='helper']").forEach((n) => n.remove());
      return !isGenericLabel(cleanText(clone.textContent));
    });
    if (labels.length > 0) {
      const clone = labels[0].cloneNode(true);
      clone.querySelectorAll("input, select, textarea, button, .description, [class*='description'], [class*='helper']").forEach((n) => n.remove());
      const t = cleanText(clone.textContent);
      if (t) return { title: t, source: "container-label", confidence: 0.92 };
    }

    // 4. Visual heading/label element inside container (e.g., Greenhouse file-upload <div class="label">Resume/CV</div>, Rippling prompt text)
    const headingLike = [...container.querySelectorAll('[class*="label"], [class*="Label"], [class*="title"], [class*="Title"], h3, h4, h5, p, span')].find((el) => {
      if (el.contains(primaryControl)) return false;
      if (el.closest("button")) return false;
      const t = cleanText(el.innerText);
      return !isGenericLabel(t) && t.length >= 2 && t.length <= 220;
    });
    if (headingLike) {
      return { title: cleanText(headingLike.innerText), source: "structural-label-el", confidence: 0.86 };
    }

    // 5. aria-label on primaryControl (if not generic)
    const aria = cleanText(primaryControl?.getAttribute?.("aria-label") || "");
    if (!isGenericLabel(aria)) return { title: aria, source: "aria-label", confidence: 0.8 };

    // 6. Climb one parent up for a preceding sibling label/heading (helps Rippling comboboxes & dropzones)
    const prev = container.previousElementSibling;
    if (prev && !prev.querySelector("input, textarea, select")) {
      const t = cleanText(prev.innerText);
      if (!isGenericLabel(t) && t.length >= 2 && t.length <= 180) {
        return { title: t, source: "preceding-sibling", confidence: 0.78 };
      }
    }

    // 7. placeholder or name fallback
    const ph = cleanText(primaryControl?.getAttribute?.("placeholder") || "");
    if (!isGenericLabel(ph)) return { title: ph, source: "placeholder", confidence: 0.65 };
    const nm = primaryControl?.getAttribute?.("name") || "";
    if (nm) return { title: cleanText(nm.replace(/[_-]+/g, " ")), source: "name-attr", confidence: 0.5 };
    return { title: "", source: "none", confidence: 0.0 };
  };

  const findFieldContainer = (el, formRoot) => {
    // Outer-first known field wrappers (e.g., Lever's li.application-question encloses BOTH .application-label and .application-field)
    const knownWrapper = el.closest(
      [
        '[data-automation-id^="formField-"]',
        "li.application-question",
        ".application-question",
        ".text-input-wrapper",
        ".file-upload",
        ".select",
        '[class*="fieldEntry"]',
        '[class*="FieldEntry"]',
        '[class*="form-field"]',
        '[class*="formField"]',
        "fieldset",
      ].join(",")
    );
    if (knownWrapper && knownWrapper !== formRoot) {
      return knownWrapper;
    }
    // Generic climb: climb until we find a wrapper containing a non-generic label + control without swallowing >2 unrelated controls
    let cur = el.parentElement;
    let best = el.parentElement || el;
    let depth = 0;
    while (cur && cur !== formRoot && cur !== document.body && depth < 6) {
      const textInputs = cur.querySelectorAll('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea, select').length;
      if (textInputs > 2) break;
      const hasLabel = !!cur.querySelector("label, legend, [class*='label'], [class*='Label'], [class*='question'], h4, h5");
      if (hasLabel) {
        best = cur;
        // If this wrapper has a real label, stop here
        break;
      }
      best = cur;
      cur = cur.parentElement;
      depth++;
    }
    return best;
  };

  const methodC = (() => {
    const formRoot = findFormRoot();
    const rawControls = queryAllDeep(
      formRoot,
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), textarea, select, [role="combobox"], [role="listbox"], [role="radiogroup"]'
    );
    const customGroups = queryAllDeep(formRoot, '[class*="_yesno_"], [class*="yesno"], [class*="buttonGroup"]').filter(isVisible);

    const containerMap = new Map();
    const addControl = (container, control, extraKind = null) => {
      if (!containerMap.has(container)) {
        containerMap.set(container, { container, controls: [], extraKinds: new Set() });
      }
      const entry = containerMap.get(container);
      if (control) entry.controls.push(control);
      if (extraKind) entry.extraKinds.add(extraKind);
    };

    for (const ctrl of rawControls) {
      const type = (ctrl.getAttribute("type") || "").toLowerCase();
      if (type !== "file" && !isVisible(ctrl)) {
        const visibleParent = ctrl.closest('[class*="select__control"], .select, [role="combobox"]');
        if (!visibleParent || !isVisible(visibleParent)) continue;
      }
      const nameId = ((ctrl.getAttribute("name") || "") + " " + (ctrl.id || "")).toLowerCase();
      if (/recaptcha|hcaptcha|g-recaptcha|honeypot|search-jobs/.test(nameId)) continue;

      const container = findFieldContainer(ctrl, formRoot);
      addControl(container, ctrl);
    }

    for (const grp of customGroups) {
      const container = findFieldContainer(grp, formRoot);
      addControl(container, grp, "custom-yesno-buttons");
    }

    const fields = [];
    for (const entry of containerMap.values()) {
      const { container, controls, extraKinds } = entry;
      const inputs = queryAllDeep(container, "input:not([type=hidden])");
      const files = inputs.filter((i) => i.type === "file");
      const radios = inputs.filter((i) => i.type === "radio");
      const checkboxes = inputs.filter((i) => i.type === "checkbox");
      const passwords = inputs.filter((i) => i.type === "password");
      const textareas = queryAllDeep(container, "textarea").filter(isVisible);
      const selects = queryAllDeep(container, "select");
      const comboboxes = queryAllDeep(container, '[role="combobox"], [class*="select__control"], [aria-haspopup="listbox"]').filter(isVisible);
      const textInputs = inputs.filter((i) => ["text", "email", "tel", "url", "number", "date", ""].includes(i.type) && isVisible(i));

      let fieldType = "TextInput";
      let widgetKind = "native-text";
      let primary = controls[0] || container;

      if (files.length > 0 || container.querySelector('[class*="drop-zone"], [class*="file-upload"], [data-automation-id="file-upload-drop-zone"]')) {
        const isMulti = files.some((f) => f.hasAttribute("multiple")) || !!container.querySelector('[data-automation-id="file-upload-drop-zone"]');
        fieldType = isMulti ? "MultiFileUpload" : "SingleFileUpload";
        widgetKind = files.some(isVisible) ? "native-file" : "custom-file-dropzone";
        primary = files[0] || container;
      } else if (extraKinds.has("custom-yesno-buttons")) {
        fieldType = "BooleanRadio";
        widgetKind = "custom-yesno-buttons";
        primary = container.querySelector("button") || container;
      } else if (comboboxes.length > 0 || container.querySelector('[class*="select__control"], .select2-container')) {
        fieldType = "SimpleDropdown";
        const isMulti = !!container.querySelector('[class*="is-multi"], .select2-container-multi');
        widgetKind = container.querySelector('[class*="select__control"]')
          ? (isMulti ? "react-select-multi" : "react-select-single")
          : container.querySelector(".select2-container")
          ? "select2"
          : "aria-combobox";
        primary = comboboxes[0] || textInputs[0] || controls[0];
      } else if (selects.length > 0) {
        fieldType = "SimpleDropdown";
        widgetKind = "native-select";
        primary = selects[0];
      } else if (radios.length > 0) {
        fieldType = radios.length === 2 ? "BooleanRadio" : "SimpleDropdown";
        widgetKind = radios.length === 2 ? "radio-boolean" : "radio-group";
        primary = radios[0];
      } else if (checkboxes.length > 1) {
        fieldType = "MultiCheckbox";
        widgetKind = "checkbox-multi";
        primary = checkboxes[0];
      } else if (checkboxes.length === 1 && textInputs.length === 0 && textareas.length === 0) {
        fieldType = "SingleCheckbox";
        widgetKind = "checkbox-boolean";
        primary = checkboxes[0];
      } else if (passwords.length > 0) {
        fieldType = "PasswordInput";
        widgetKind = "native-password";
        primary = passwords[0];
      } else if (textareas.length > 0) {
        fieldType = "TextInput";
        widgetKind = "native-textarea";
        primary = textareas[0];
      } else if (textInputs.length >= 2 && container.querySelector('input[placeholder="MM"], input[aria-label="Month"]')) {
        const hasDay = !!container.querySelector('input[placeholder="DD"], input[aria-label="Day"]');
        fieldType = hasDay ? "MonthDayYear" : "MonthYear";
        widgetKind = "date-composite";
        primary = textInputs[0];
      } else if (textInputs.length > 0) {
        const t = textInputs[0].type;
        fieldType = t === "date" ? "MonthDayYear" : "TextInput";
        widgetKind = `native-${t || "text"}`;
        primary = textInputs[0];
      } else {
        continue;
      }

      const { title, source, confidence } = extractTitleChain(container, primary, fieldType);
      const section = findSectionFor(container, formRoot);
      const required =
        !!primary?.hasAttribute?.("required") ||
        primary?.getAttribute?.("aria-required") === "true" ||
        /\*/.test(container.querySelector("label, legend, .required")?.innerText || "");

      const anomalies = [];
      if (!title) anomalies.push("missing-title");
      if (confidence < 0.7) anomalies.push("low-confidence-title");
      if (widgetKind === "custom-file-dropzone") anomalies.push("hidden-file-input");
      if (widgetKind.startsWith("react-select") || widgetKind === "aria-combobox") anomalies.push("custom-dropdown-requires-click-or-type");
      if (widgetKind === "custom-yesno-buttons") anomalies.push("non-input-button-group");
      if (container.getRootNode?.() instanceof ShadowRoot) anomalies.push("inside-shadow-dom");

      fields.push({
        fieldName: title,
        titleSource: source,
        confidence,
        fieldType,
        widgetKind,
        section,
        required,
        inShadowDom: container.getRootNode?.() instanceof ShadowRoot,
        containerSelector: cssSignature(container),
        controlSelector: cssSignature(primary),
        anomalies,
      });
    }

    return {
      formRootSelector: cssSignature(formRoot),
      widgetLibraries: detectWidgetLibraries(formRoot),
      count: fields.length,
      fields,
    };
  })();

  // =========================================================================
  // METHOD D: Hybrid Discovery-to-Adapter Pipeline (Site Blueprint JSON)
  // =========================================================================
  const methodD = (() => {
    const containerCounts = {};
    for (const f of methodC.fields) {
      containerCounts[f.containerSelector] = (containerCounts[f.containerSelector] || 0) + 1;
    }
    const containerPatterns = Object.entries(containerCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([selector, count]) => ({ selector, count }));

    const ariaLabels = new Set(methodB.fields.map((f) => f.fieldName).filter((x) => x && !isGenericLabel(x)));
    const enrichedFields = methodC.fields.map((f) => {
      const ariaConfirmed = !!(f.fieldName && ariaLabels.has(f.fieldName));
      const boostedConfidence = ariaConfirmed ? Math.min(1, +(f.confidence + 0.04).toFixed(2)) : f.confidence;
      return { ...f, ariaConfirmed, confidence: boostedConfidence };
    });

    const highConf = enrichedFields.filter((f) => f.confidence >= 0.85 && f.fieldName).length;
    const customWidgets = enrichedFields.filter((f) =>
      ["react-select-single", "react-select-multi", "select2", "aria-combobox", "custom-yesno-buttons", "custom-file-dropzone"].includes(f.widgetKind)
    ).length;
    const missingTitles = enrichedFields.filter((f) => !f.fieldName).length;
    const inShadowCount = enrichedFields.filter((f) => f.inShadowDom).length;

    const allAnomalies = [];
    if (shadowHosts.length > 0) allAnomalies.push(`shadow-dom-hosts:${shadowHosts.length}`);
    if (inShadowCount > 0) allAnomalies.push(`fields-in-shadow-dom:${inShadowCount}`);
    if (iframes.filter((i) => i.visible).length > 0) allAnomalies.push(`visible-iframes:${iframes.filter((i) => i.visible).length}`);
    if (missingTitles > 0) allAnomalies.push(`missing-titles:${missingTitles}`);

    const recommendedAdapterMode =
      shadowHosts.length > 0 || customWidgets > enrichedFields.length * 0.4
        ? "thin-custom-adapter"
        : "declarative-blueprint";

    return {
      url: location.href,
      host: location.host,
      title: document.title,
      formRootSelector: methodC.formRootSelector,
      widgetLibraries: methodC.widgetLibraries,
      usesShadowDom: shadowHosts.length > 0,
      shadowHosts: shadowHosts.slice(0, 10),
      visibleIframes: iframes.filter((i) => i.visible),
      containerPatterns,
      summary: {
        totalFields: enrichedFields.length,
        highConfidenceTitles: highConf,
        customWidgetCount: customWidgets,
        missingTitles,
        inShadowCount,
        recommendedAdapterMode,
      },
      anomalies: allAnomalies,
      fields: enrichedFields,
    };
  })();

  return {
    url: location.href,
    title: document.title,
    shadowHosts: shadowHosts.slice(0, 10),
    visibleIframes: iframes.filter((i) => i.visible),
    methodA,
    methodB,
    methodC,
    methodD,
  };
}

async function probeSite(browser, site) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();
  const result = { site: site.name, ats: site.ats, inputUrl: site.url, status: "ok", error: null };

  try {
    let targetUrl = site.url;
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(3500);

    // Fallback if direct oneclick URL failed
    if (site.fallbackUrl) {
      const len = await page.evaluate(() => document.body?.innerText?.trim().length || 0);
      if (len < 100) {
        await page.goto(site.fallbackUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForTimeout(3500);
      }
    }

    if (site.clickApply) {
      const inputCount = await page.evaluate(
        () => document.querySelectorAll("input:not([type=hidden]), textarea, select").length
      );
      if (inputCount < 3) {
        const applySelectors = [
          '[data-automation-id="adventureButton"]',
          'a:has-text("Apply")',
          'button:has-text("Apply")',
          'a:has-text("I\'m interested")',
          'button:has-text("I\'m interested")',
        ];
        for (const sel of applySelectors) {
          const loc = page.locator(sel).first();
          if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
            await loc.click({ timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(4000);
            break;
          }
        }
        const manualLoc = page.locator('a:has-text("Apply Manually"), button:has-text("Apply Manually")').first();
        if ((await manualLoc.count()) > 0 && (await manualLoc.isVisible().catch(() => false))) {
          await manualLoc.click({ timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(4000);
        }
      }
    }

    const data = await page.evaluate(runAllMethodsInPage);
    Object.assign(result, data);
  } catch (err) {
    result.status = "error";
    result.error = String(err?.message || err);
  } finally {
    await context.close();
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
  const isBenchmark = args.includes("--benchmark");
  const clickApply = args.includes("--click-apply");

  const browser = await playwright.chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });

  try {
    let results;
    if (isBenchmark) {
      results = [];
      for (const site of BENCHMARK_SITES) {
        process.stderr.write(`Probing ${site.name}...\n`);
        results.push(await probeSite(browser, site));
      }
    } else {
      const url = args.find((a) => a.startsWith("http"));
      if (!url) {
        console.error("Usage: node probe.mjs <url> [--click-apply] [--out file.json] | --benchmark [--out file.json]");
        process.exit(1);
      }
      results = [await probeSite(browser, { name: url, ats: "unknown", url, clickApply })];
    }

    if (outFile) {
      fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
      process.stderr.write(`Wrote results to ${outFile}\n`);
    }

    for (const r of results) {
      if (r.status !== "ok") {
        console.log(`[ERROR] ${r.site}: ${r.error}`);
        continue;
      }
      console.log(`\n=== ${r.site} ===`);
      console.log(`Final URL: ${r.url}`);
      console.log(`ShadowDOM hosts: ${r.shadowHosts.length} | Visible iframes: ${r.visibleIframes.length} | Libs: ${r.methodC.widgetLibraries.join(", ") || "none"}`);
      console.log(
        `Counts -> A(JAF XPath): ${r.methodA.count} | B(ARIA): ${r.methodB.count} | C(Container): ${r.methodC.count} | D(Blueprint): ${r.methodD.summary.totalFields} (hi-conf titles: ${r.methodD.summary.highConfidenceTitles}, custom: ${r.methodD.summary.customWidgetCount}, inShadow: ${r.methodD.summary.inShadowCount}, mode: ${r.methodD.summary.recommendedAdapterMode})`
      );
      if (r.methodD.anomalies.length) console.log(`Anomalies: ${r.methodD.anomalies.join(", ")}`);
      for (const f of r.methodD.fields.slice(0, 25)) {
        console.log(
          `  - [${f.fieldType} / ${f.widgetKind}] "${f.fieldName}" (src=${f.titleSource}, conf=${f.confidence}, sec="${f.section}")${f.anomalies.length ? " ![" + f.anomalies.join(",") + "]" : ""}`
        );
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
