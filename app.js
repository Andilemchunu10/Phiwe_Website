// Email validation regex pattern
export const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates enquiry form data.
 * @param {Object} formData 
 * @returns {Object} { valid: boolean, errors: Array<{field: string, message: string}> }
 */
export function validateForm(formData) {
  const errors = [];

  const fullName = (formData.fullName || '').trim();
  const email = (formData.email || '').trim();
  const message = (formData.message || '').trim();

  if (!fullName) {
    errors.push({ field: 'fullName', message: 'Full name is required.' });
  }

  if (!email) {
    errors.push({ field: 'email', message: 'Email address is required.' });
  } else if (!emailRegex.test(email)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address.' });
  }

  if (!message) {
    errors.push({ field: 'message', message: 'Message is required.' });
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Display field errors dynamically and handle accessibility attributes.
 * @param {Array<{field: string, message: string}>} errors 
 */
export function showErrors(errors) {
  // Clear any existing error messages and reset ARIA attributes
  const errorElements = document.querySelectorAll('.error-msg');
  errorElements.forEach(el => el.remove());

  const inputs = ['fullName', 'email', 'phone', 'message'];
  inputs.forEach(id => {
    const inputEl = document.getElementById(id);
    if (inputEl) {
      inputEl.removeAttribute('aria-invalid');
      inputEl.removeAttribute('aria-describedby');
      inputEl.classList.remove('input-error');
    }
  });

  // Render current error messages
  errors.forEach(err => {
    const inputEl = document.getElementById(err.field);
    if (inputEl) {
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.setAttribute('aria-describedby', `${err.field}-error`);
      inputEl.classList.add('input-error');

      // Create inline error message element
      const errorSpan = document.createElement('span');
      errorSpan.className = 'error-msg';
      errorSpan.id = `${err.field}-error`;
      errorSpan.setAttribute('role', 'alert');
      errorSpan.style.color = 'var(--color-accent-coral)';
      errorSpan.style.fontSize = '0.85rem';
      errorSpan.style.marginTop = '4px';
      errorSpan.style.display = 'block';
      errorSpan.textContent = err.message;

      // Insert error message after the input element
      inputEl.parentNode.appendChild(errorSpan);
    }
  });
}

/**
 * Hide the form and show the status confirmation div.
 */
export function showConfirmation() {
  const form = document.getElementById('enquiry-form');
  const confirmation = document.getElementById('confirmation-status');
  if (form && confirmation) {
    form.style.display = 'none';
    confirmation.style.display = 'block';
    confirmation.focus();
  }
}

/**
 * Initialize progressive enhancement smooth scrolling for navigation.
 */
export function initSmoothScroll() {
  const links = document.querySelectorAll('a[href^="#"]');
  links.forEach(link => {
    link.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (targetId === '#') return;
      
      const targetEl = document.querySelector(targetId);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
        
        // Update URL hash without jumping
        history.pushState(null, null, targetId);
      }
    });
  });
}

// Wire DOM elements once content has loaded in normal browser flow
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    initSmoothScroll();

    const form = document.getElementById('enquiry-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const formData = {
          fullName: document.getElementById('fullName')?.value || '',
          email: document.getElementById('email')?.value || '',
          phone: document.getElementById('phone')?.value || '',
          message: document.getElementById('message')?.value || ''
        };

        const result = validateForm(formData);
        if (result.valid) {
          showConfirmation();
        } else {
          showErrors(result.errors);
        }
      });
    }
  });
}
