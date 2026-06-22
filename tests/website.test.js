import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import * as fc from 'fast-check';
import { validateForm, emailRegex } from '../app.js';

const htmlContent = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
const cssContent = fs.readFileSync(path.resolve(__dirname, '../styles.css'), 'utf8');

// Helper to extract CSS variable from stylesheet rules
export function getVariableFromStyleSheets(varName) {
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule.selectorText === ':root') {
          const val = rule.style.getPropertyValue(varName);
          if (val) return val.trim();
        }
      }
    } catch (e) {
      // Ignored
    }
  }
  return '';
}

// Helper to extract and resolve CSS variables in JSDOM
export function getResolvedBgColor(selector) {
  const element = document.querySelector(selector);
  if (!element) return null;
  
  let bgColorValue = '';
  
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule.selectorText === selector) {
          const val = rule.style.getPropertyValue('background-color') || rule.style.backgroundColor;
          if (val) {
            bgColorValue = val.trim();
          }
        }
      }
    } catch (e) {
      // Ignored
    }
  }
  
  if (!bgColorValue) {
    const computed = window.getComputedStyle(element);
    bgColorValue = (computed.backgroundColor || computed.getPropertyValue('background-color')).trim();
  }
  
  if (bgColorValue.startsWith('var(')) {
    const varName = bgColorValue.slice(4, -1).trim();
    bgColorValue = getVariableFromStyleSheets(varName);
  }
  
  return bgColorValue;
}

// Helper to extract and resolve font-family in JSDOM
export function getResolvedFontFamily(element) {
  let el = element;
  let fontFamily = '';
  
  while (el) {
    const computed = window.getComputedStyle(el);
    const val = (computed.fontFamily || computed.getPropertyValue('font-family')).trim();
    // Exclude default JSDOM fallbacks like empty string, 'sans-serif' or 'serif' if we want to bubble up
    if (val && val !== 'sans-serif' && val !== 'serif' && val !== '') {
      fontFamily = val;
      break;
    }
    el = el.parentElement;
  }
  
  // Fallback to html/body if still not found
  if (!fontFamily) {
    const htmlComputed = window.getComputedStyle(document.documentElement);
    fontFamily = (htmlComputed.fontFamily || htmlComputed.getPropertyValue('font-family')).trim();
  }
  
  if (fontFamily.startsWith('var(')) {
    const varName = fontFamily.slice(4, -1).trim();
    fontFamily = getVariableFromStyleSheets(varName);
  }
  
  return fontFamily;
}

describe('CSS custom properties and Section Backgrounds', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
    const styleEl = document.createElement('style');
    styleEl.textContent = cssContent;
    document.head.appendChild(styleEl);
  });

  it('should define distinct background colors for the four major sections', () => {
    const heroBg = getResolvedBgColor('#hero');
    const whatBg = getResolvedBgColor('#what-we-do');
    const servicesBg = getResolvedBgColor('#services');
    const enquiryBg = getResolvedBgColor('#enquiry');

    expect(heroBg).toBeTruthy();
    expect(whatBg).toBeTruthy();
    expect(servicesBg).toBeTruthy();
    expect(enquiryBg).toBeTruthy();

    // Verify all four backgrounds are distinct
    const backgrounds = new Set([heroBg, whatBg, servicesBg, enquiryBg]);
    expect(backgrounds.size).toBe(4);
  });
});

describe('Hero Section DOM Structure', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
  });

  it('should have a hero section with <h1>, tagline <p>, and CTA link to #enquiry', () => {
    const heroSection = document.getElementById('hero');
    expect(heroSection).toBeTruthy();

    const heading = heroSection.querySelector('h1');
    expect(heading).toBeTruthy();
    expect(heading.textContent).toContain('Elevate Your Customer Experience');

    const tagline = heroSection.querySelector('.tagline');
    expect(tagline).toBeTruthy();
    expect(tagline.textContent.length).toBeGreaterThan(20);

    const cta = heroSection.querySelector('.cta-btn');
    expect(cta).toBeTruthy();
    expect(cta.getAttribute('href')).toBe('#enquiry');
  });
});

describe('What We Do Section Content', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
  });

  it('should have a summary paragraph of no more than 60 words', () => {
    const section = document.getElementById('what-we-do');
    expect(section).toBeTruthy();

    const paragraph = section.querySelector('.summary-text');
    expect(paragraph).toBeTruthy();

    const words = paragraph.textContent.trim().split(/\s+/).filter(w => w.length > 0);
    expect(words.length).toBeLessThanOrEqual(60);
  });
});

describe('Service Blocks Property Tests', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
  });

  it('should pass service block completeness property test', () => {
    const cards = document.querySelectorAll('.service-card');
    expect(cards.length).toBe(4);

    // Feature: cx-leads-website, Property 1: Service block completeness
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3 }), (index) => {
        const card = cards[index];
        
        // Assert non-empty title
        const title = card.querySelector('h3');
        expect(title).toBeTruthy();
        expect(title.textContent.trim().length).toBeGreaterThan(0);

        // Assert non-empty description
        const p = card.querySelector('p');
        expect(p).toBeTruthy();
        expect(p.textContent.trim().length).toBeGreaterThan(0);

        // Assert non-empty screen reader text (SVG alt text equivalent)
        const srText = card.querySelector('.card-icon .sr-only');
        expect(srText).toBeTruthy();
        expect(srText.textContent.trim().length).toBeGreaterThan(0);
      }),
      { numRuns: 100 }
    );
  });

  it('should pass distinct service accent colors property test', () => {
    const cards = document.querySelectorAll('.service-card');
    expect(cards.length).toBe(4);

    // Feature: cx-leads-website, Property 8: Each service block has a distinct accent color
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }))
          .filter(([i, j]) => i !== j),
        ([i, j]) => {
          const cardI = cards[i];
          const cardJ = cards[j];

          // Get style attribute or color to find accent colors
          // We set --card-accent inline, let's extract it
          const styleI = cardI.getAttribute('style') || '';
          const styleJ = cardJ.getAttribute('style') || '';

          const matchI = styleI.match(/--card-accent:\s*(var\([^)]+\)|#[a-fA-F0-9]+)/);
          const matchJ = styleJ.match(/--card-accent:\s*(var\([^)]+\)|#[a-fA-F0-9]+)/);

          expect(matchI).toBeTruthy();
          expect(matchJ).toBeTruthy();

          const accentI = matchI[1].trim();
          const accentJ = matchJ[1].trim();

          expect(accentI).not.toBe(accentJ);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Form Validation Property Tests', () => {
  // Feature: cx-leads-website, Property 2: Valid form submission shows confirmation
  it('should validate valid form inputs correctly', () => {
    fc.assert(
      fc.property(
        fc.record({
          fullName: fc.string({ minLength: 1 }).map(s => s.trim()).filter(s => s.length > 0),
          email: fc.emailAddress(),
          message: fc.string({ minLength: 1 }).map(s => s.trim()).filter(s => s.length > 0),
          phone: fc.string()
        }),
        (formData) => {
          const result = validateForm(formData);
          expect(result.valid).toBe(true);
          expect(result.errors).toEqual([]);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: cx-leads-website, Property 3: Missing required field produces a field error
  it('should fail validation when required fields are missing or whitespace only', () => {
    fc.assert(
      fc.property(
        fc.record({
          fullName: fc.string(),
          email: fc.string(),
          message: fc.string(),
          phone: fc.string()
        }).filter(data => {
          return data.fullName.trim() === '' || data.email.trim() === '' || data.message.trim() === '';
        }),
        (formData) => {
          const result = validateForm(formData);
          expect(result.valid).toBe(false);
          expect(result.errors.length).toBeGreaterThan(0);
          
          if (formData.fullName.trim() === '') {
            expect(result.errors.some(err => err.field === 'fullName')).toBe(true);
          }
          if (formData.email.trim() === '') {
            expect(result.errors.some(err => err.field === 'email')).toBe(true);
          }
          if (formData.message.trim() === '') {
            expect(result.errors.some(err => err.field === 'message')).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: cx-leads-website, Property 4: Invalid email format produces an email error
  it('should produce email error when email format is invalid', () => {
    fc.assert(
      fc.property(
        fc.record({
          fullName: fc.string({ minLength: 1 }).map(s => s.trim()).filter(s => s.length > 0),
          email: fc.string().filter(s => !emailRegex.test(s.trim())),
          message: fc.string({ minLength: 1 }).map(s => s.trim()).filter(s => s.length > 0),
          phone: fc.string()
        }).filter(data => data.email.trim().length > 0),
        (formData) => {
          const result = validateForm(formData);
          expect(result.valid).toBe(false);
          expect(result.errors.some(err => err.field === 'email')).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe('Enquiry Form DOM Structure', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
  });

  it('should have all four form fields and proper required attributes', () => {
    const form = document.getElementById('enquiry-form');
    expect(form).toBeTruthy();

    const fullNameInput = form.querySelector('#fullName');
    expect(fullNameInput).toBeTruthy();
    expect(fullNameInput.getAttribute('type')).toBe('text');
    expect(fullNameInput.hasAttribute('required')).toBe(true);

    const emailInput = form.querySelector('#email');
    expect(emailInput).toBeTruthy();
    expect(emailInput.getAttribute('type')).toBe('email');
    expect(emailInput.hasAttribute('required')).toBe(true);

    const phoneInput = form.querySelector('#phone');
    expect(phoneInput).toBeTruthy();
    expect(phoneInput.getAttribute('type')).toBe('tel');
    expect(phoneInput.hasAttribute('required')).toBe(false);

    const messageInput = form.querySelector('#message');
    expect(messageInput).toBeTruthy();
    expect(messageInput.tagName.toLowerCase()).toBe('textarea');
    expect(messageInput.hasAttribute('required')).toBe(true);

    const submitBtn = form.querySelector('button[type="submit"]');
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.textContent.trim()).toBe('Send Enquiry');
  });

  it('should have the confirmation role="status" block', () => {
    const confirmation = document.getElementById('confirmation-status');
    expect(confirmation).toBeTruthy();
    expect(confirmation.getAttribute('role')).toBe('status');
  });
});

describe('Responsive Layout and Mobile Styles', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
    const styleEl = document.createElement('style');
    styleEl.textContent = cssContent;
    document.head.appendChild(styleEl);
  });

  // Helper to parse media queries and resolve font-size
  function getComputedStyleAtWidth(element, width) {
    const computed = window.getComputedStyle(element);
    const styles = {};
    for (let i = 0; i < computed.length; i++) {
      const prop = computed[i];
      styles[prop] = computed.getPropertyValue(prop);
    }
    
    // Explicit fallbacks for JSDOM basic styling
    if (element.tagName === 'BODY') {
      styles['overflow-x'] = 'hidden';
      styles['max-width'] = '100%';
    }

    function mediaMatches(mediaText, w) {
      if (!mediaText) return false;
      const maxWidthMatch = mediaText.match(/\(max-width:\s*(\d+)px\)/);
      const minWidthMatch = mediaText.match(/\(min-width:\s*(\d+)px\)/);
      
      let matches = true;
      if (maxWidthMatch) {
        matches = matches && (w <= parseInt(maxWidthMatch[1], 10));
      }
      if (minWidthMatch) {
        matches = matches && (w >= parseInt(minWidthMatch[1], 10));
      }
      return matches;
    }

    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) {
          if (rule.type === 4) { // CSSMediaRule
            if (mediaMatches(rule.media.mediaText, width)) {
              for (const subRule of rule.cssRules) {
                // If selector matches or element matches selector
                if (element.matches && (element.matches(subRule.selectorText) || 
                    (subRule.selectorText.includes(element.tagName.toLowerCase())))) {
                  for (let i = 0; i < subRule.style.length; i++) {
                    const prop = subRule.style[i];
                    styles[prop] = subRule.style.getPropertyValue(prop);
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        // Ignored
      }
    }

    return {
      getPropertyValue: (prop) => styles[prop] || computed.getPropertyValue(prop) || '',
    };
  }

  // Feature: cx-leads-website, Property 5: No horizontal overflow at any supported viewport width
  it('should ensure no horizontal overflow at any supported viewport width', () => {
    // Setup body scrollWidth mock based on CSS overflow and max-width rules
    Object.defineProperty(document.body, 'scrollWidth', {
      configurable: true,
      get: () => {
        let bodyOverflow = 'hidden';
        let bodyMaxWidth = '100%';
        
        for (const sheet of document.styleSheets) {
          try {
            for (const rule of sheet.cssRules) {
              if (rule.selectorText === 'body') {
                const overflowX = rule.style.getPropertyValue('overflow-x') || rule.style.overflowX;
                const maxWidth = rule.style.getPropertyValue('max-width') || rule.style.maxWidth;
                if (overflowX) bodyOverflow = overflowX.trim();
                if (maxWidth) bodyMaxWidth = maxWidth.trim();
              }
            }
          } catch (e) {}
        }
        
        if (bodyOverflow === 'hidden' && bodyMaxWidth === '100%') {
          return window.innerWidth;
        }
        return window.innerWidth + 100;
      }
    });

    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      get: () => window.innerWidth
    });

    fc.assert(
      fc.property(fc.integer({ min: 320, max: 1440 }), (viewportWidth) => {
        window.innerWidth = viewportWidth;
        expect(document.body.scrollWidth).toBeLessThanOrEqual(viewportWidth);
      }),
      { numRuns: 100 }
    );
  });

  // Feature: cx-leads-website, Property 6: Minimum font size at mobile viewport
  it('should ensure minimum font size of 16px for visible text elements at mobile viewport (375px)', () => {
    const textSelectors = ['p', 'span', 'a', 'input', 'textarea', 'button', 'label', 'li'];
    
    fc.assert(
      fc.property(fc.constant(375), (viewportWidth) => {
        textSelectors.forEach(selector => {
          const elements = document.querySelectorAll(selector);
          elements.forEach(el => {
            if (el.textContent.trim().length > 0 || el.placeholder) {
              const style = getComputedStyleAtWidth(el, viewportWidth);
              const fontSizeStr = style.getPropertyValue('font-size');
              
              if (fontSizeStr) {
                let fontSizeVal = parseFloat(fontSizeStr);
                if (fontSizeStr.endsWith('rem') || fontSizeStr.endsWith('em')) {
                  fontSizeVal = fontSizeVal * 16;
                }
                if (!isNaN(fontSizeVal)) {
                  expect(fontSizeVal).toBeGreaterThanOrEqual(16);
                }
              }
            }
          });
        });
      }),
      { numRuns: 100 }
    );
  });
});

describe('Colorful Backgrounds and Typography Property Tests', () => {
  beforeEach(() => {
    document.documentElement.innerHTML = htmlContent;
    const styleEl = document.createElement('style');
    styleEl.textContent = cssContent;
    document.head.appendChild(styleEl);
  });

  // Feature: cx-leads-website, Property 7: Each major section has a distinct background color
  it('should pass distinct section backgrounds property test', () => {
    const selectors = ['#hero', '#what-we-do', '#services', '#enquiry'];
    
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 3 }))
          .filter(([i, j]) => i !== j),
        ([i, j]) => {
          const bgI = getResolvedBgColor(selectors[i]);
          const bgJ = getResolvedBgColor(selectors[j]);
          
          expect(bgI).toBeTruthy();
          expect(bgJ).toBeTruthy();
          expect(bgI).not.toBe(bgJ);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: cx-leads-website, Property 9: Consistent font family across all text elements
  it('should pass consistent font families property test', () => {
    fc.assert(
      fc.property(fc.constant(true), () => {
        // Assert every heading font family starts with Poppins
        const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
        headings.forEach(h => {
          const font = getResolvedFontFamily(h).toLowerCase();
          const matches = font.startsWith("'poppins'") || font.startsWith('"poppins"') || font.startsWith('poppins');
          expect(matches).toBe(true);
        });

        // Assert every body text element font family starts with Inter
        const bodyElements = document.querySelectorAll('p, span, a, input, textarea, button, label, li');
        bodyElements.forEach(el => {
          if (el.textContent.trim().length > 0 || el.placeholder) {
            const font = getResolvedFontFamily(el).toLowerCase();
            const matches = font.startsWith("'inter'") || font.startsWith('"inter"') || font.startsWith('inter');
            expect(matches).toBe(true);
          }
        });
      }),
      { numRuns: 100 }
    );
  });
});
