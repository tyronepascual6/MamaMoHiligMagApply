// ============================================================
// MamaMoHiligMagApply — content.js
// ============================================================

if (window.__mamaMoLoaded) {
  chrome.runtime.sendMessage({ alreadyLoaded: true });
} else {
  window.__mamaMoLoaded = true;

  // ============================================================
  // SCORING CONSTANTS
  // ============================================================
  const AUTOCOMPLETE_SCORE  = 85;  // autocomplete attr is very reliable
  const KEYWORD_SCORE       = 30;  // keyword found in label/id/placeholder
  const NEGATIVE_PENALTY    = 25;  // penalty for misleading keyword
  const CONFIDENCE_THRESHOLD = 55; // score >= this → fill immediately

  // ============================================================
  // DATA TYPE DEFINITIONS
  // ============================================================
  const DATA_TYPES = {
    firstName: {
      autocomplete: ['given-name'],
      keywords:  ['first_name','firstname','fname','given_name','first name','given name','forename'],
      negatives: ['last','middle','full','email','phone','company','user']
    },
    lastName: {
      autocomplete: ['family-name'],
      keywords:  ['last_name','lastname','lname','surname','family_name','last name','family name'],
      negatives: ['first','middle','full','email','phone','company']
    },
    middleName: {
      autocomplete: ['additional-name'],
      keywords:  ['middle_name','middlename','middle_initial','mname','middle name','middle initial','middle'],
      negatives: ['first','last','full','email','phone']
    },
    fullName: {
      autocomplete: ['name'],
      keywords:  ['full_name','fullname','complete_name','legal_name','applicant_name','candidate_name','full name','complete name','legal name'],
      negatives: ['first','last','middle','email','phone','company','user']
    },
    email: {
      autocomplete: ['email'],
      keywords:  ['email','e_mail','email_address','emailaddress','your_email','user_email','email address'],
      negatives: ['phone','school']
    },
    phone: {
      autocomplete: ['tel','tel-national','tel-local'],
      keywords:  ['phone','mobile','telephone','cellphone','phone_number','mobile_number','contact_number','phone number','mobile number','contact number'],
      negatives: ['email','fax','name']
    },
    location: {
      autocomplete: ['street-address','address-level2','address-level1','country-name'],
      keywords:  ['location','address','city','region','province','country','current_location','home_address','current address','home address'],
      negatives: ['email','phone','school','company','name']
    },
    linkedin: {
      autocomplete: [],
      keywords:  ['linkedin','linkedin_url','linkedin_profile','linked_in','linkedin url','linkedin profile'],
      negatives: ['github','portfolio','email','phone']
    },
    portfolio: {
      autocomplete: ['url'],
      keywords:  ['portfolio','github','website','personal_site','personal_website','web_url','portfolio url','github url','personal site'],
      negatives: ['linkedin','email','phone']
    },
    summary: {
      autocomplete: [],
      keywords:  ['summary','cover_letter','coverletter','about_yourself','tell_us_about','introduction','bio','objective','professional_summary','profile_summary','about me','cover letter','about yourself'],
      negatives: ['name','email','phone','school'],
      preferTextarea: true
    },
    skills: {
      autocomplete: [],
      keywords:  ['skills','skill_set','technical_skills','key_skills','competencies','expertise','technologies'],
      negatives: ['name','email','phone','school','experience']
    },
    school: {
      autocomplete: [],
      keywords:  ['school','university','college','institution','alma_mater','school_name','university_name','school name','university name'],
      negatives: ['email','phone','company','employer']
    },
    degree: {
      autocomplete: [],
      keywords:  ['degree','course','program','field_of_study','major','qualification','course_name','degree program','field of study'],
      negatives: ['school','company','name','email']
    },
    gradYear: {
      autocomplete: [],
      keywords:  ['grad_year','graduation_year','year_graduated','graduation year','year graduated','graduating year','year of graduation'],
      negatives: ['company','employer','start','end','birth']
    },
    targetRole: {
      autocomplete: ['organization-title'],
      keywords:  ['position','role','job_title','jobtitle','applying_for','desired_position','target_role','job position','job title','position applying','applying for'],
      negatives: ['school','degree','company_name','current_role','organization']
    },
    salaryExpected: {
      autocomplete: [],
      keywords:  ['salary','expected_salary','salary_expectation','compensation','desired_salary','expected_pay','expected salary','salary expectation','desired salary'],
      negatives: ['name','email','phone','school','current_salary']
    }
  };

  // ============================================================
  // GET PROFILE VALUE FOR A GIVEN DATA TYPE
  // ============================================================
  function getProfileValue(type, profile) {
    const map = {
      firstName:      profile.firstName  || getFirstName(profile.fullName),
      lastName:       profile.lastName   || getLastName(profile.fullName),
      middleName:     profile.middleName || '',
      fullName:       profile.fullName   || '',
      email:          profile.email      || '',
      phone:          profile.phone      || '',
      location:       profile.location   || '',
      linkedin:       profile.linkedin   || '',
      portfolio:      profile.portfolio  || '',
      summary:        profile.summary    || '',
      skills:         profile.skills     || '',
      experience:     profile.experience || '',
      school:         profile.school     || '',
      degree:         profile.degree     || '',
      gradYear:       profile.gradYear   || '',
      targetRole:     profile.targetRole || '',
      salaryExpected: profile.salaryExpected || '',
    };
    return map[type] || '';
  }

  // ============================================================
  // SCORE A SINGLE FIELD AGAINST ALL DATA TYPES
  // ============================================================
  function scoreField(field) {
    const autocompleteAttr = (field.getAttribute('autocomplete') || '').toLowerCase().trim();
    const labelText = getLabelText(field);

    // Build a normalized identifier from all available field descriptors
    const identifier = [
      field.name        || '',
      field.id          || '',
      field.placeholder || '',
      field.getAttribute('aria-label')  || '',
      field.getAttribute('data-field')  || '',
      field.getAttribute('data-testid') || '',
      labelText
    ].join(' ').toLowerCase().replace(/[-]/g, '_');

    const scores = {};

    for (const [typeName, config] of Object.entries(DATA_TYPES)) {
      let score = 0;

      // Layer 1: HTML autocomplete attribute — most reliable signal
      if (autocompleteAttr && config.autocomplete.includes(autocompleteAttr)) {
        score += AUTOCOMPLETE_SCORE;
      }

      // Layer 2: keyword matching — first match wins
      for (const kw of config.keywords) {
        if (identifier.includes(kw.replace(/[\s-]/g, '_'))) {
          score += KEYWORD_SCORE;
          break;
        }
      }

      // Layer 3: negative penalties — first match wins
      for (const neg of config.negatives) {
        if (identifier.includes(neg)) {
          score -= NEGATIVE_PENALTY;
          break;
        }
      }

      // Bonus: textarea preferred for summary/cover letter types
      if (config.preferTextarea && field.tagName === 'TEXTAREA') {
        score += 20;
      }

      scores[typeName] = score;
    }

    // Find the winning type (highest score)
    const winner = Object.entries(scores).reduce(
      (best, [type, score]) => score > best.score ? { type, score } : best,
      { type: null, score: -Infinity }
    );

    return {
      field,
      winner:           winner.type,
      winnerScore:      winner.score,
      autocompleteAttr,
      label:            labelText,
      placeholder:      field.placeholder || '',
      name:             field.name        || '',
      id:               field.id          || '',
      ariaLabel:        field.getAttribute('aria-label') || '',
    };
  }

  // ============================================================
  // LAYER 2: SIBLING CONTEXT — resolve name fields by count
  //
  // The key insight:
  //   1 name field  → must be Full Name
  //   2 name fields → First Name + Last Name
  //   3 name fields → First + Middle + Last
  // ============================================================
  function resolveNameSiblings(scoredFields) {
    const nameTypes   = ['firstName', 'lastName', 'middleName', 'fullName'];
    const nameFields  = scoredFields.filter(sf =>
      nameTypes.includes(sf.winner) && sf.winnerScore > 0
    );

    if (nameFields.length === 0) return;

    // If autocomplete is set on any name field → trust it, skip heuristic
    const hasAutocomplete = nameFields.some(sf =>
      ['given-name', 'family-name', 'additional-name', 'name'].includes(sf.autocompleteAttr)
    );
    if (hasAutocomplete) return;

    // Apply count-based heuristic
    if (nameFields.length === 1) {
      nameFields[0].winner           = 'fullName';
      nameFields[0].resolvedBySiblings = true;
    } else if (nameFields.length === 2) {
      nameFields[0].winner           = 'firstName';
      nameFields[1].winner           = 'lastName';
      nameFields[0].resolvedBySiblings = true;
      nameFields[1].resolvedBySiblings = true;
    } else {
      // 3 or more name fields
      nameFields[0].winner = 'firstName';
      nameFields[1].winner = 'middleName';
      nameFields[2].winner = 'lastName';
      for (let i = 0; i < Math.min(nameFields.length, 3); i++) {
        nameFields[i].resolvedBySiblings = true;
      }
      // Any additional name fields → full name
      for (let i = 3; i < nameFields.length; i++) {
        nameFields[i].winner           = 'fullName';
        nameFields[i].resolvedBySiblings = true;
      }
    }
  }

  // ============================================================
  // SMART FILL — Main intelligent fill function
  // ============================================================
  // Stored so MutationObserver can reuse last profile without another storage call
  let _lastProfile      = null;
  let _lastCustomFields = null;

  function smartFill(profile, customFields) {
    // Store for MutationObserver reuse
    _lastProfile      = profile;
    _lastCustomFields = customFields;

    // Google Forms has a completely different DOM — use specialized handler
    if (window.location.hostname.includes('docs.google.com')) {
      const result = fillGoogleForms(profile, customFields);
      return { filledCount: result ? 1 : 0, ambiguous: [] };
    }

    const skipTypes = ['submit', 'button', 'file', 'checkbox', 'radio', 'hidden', 'image', 'reset'];
    const allInputs = document.querySelectorAll('input, textarea, select');

    // Tag every field with a unique index so we can find it again precisely
    allInputs.forEach((field, index) => {
      field.setAttribute('data-mmhma-idx', String(index));
    });

    // Score every valid field
    const scoredFields = [];
    allInputs.forEach((field, index) => {
      if (skipTypes.includes(field.type)) {
        scoredFields.push(null);
        return;
      }
      const scored   = scoreField(field);
      scored.domIndex = index;
      scoredFields.push(scored);
    });

    // Apply sibling context resolution for name fields
    resolveNameSiblings(scoredFields.filter(Boolean));

    // Build custom fields lookup
    const customLookup = {};
    if (customFields && Array.isArray(customFields)) {
      customFields.forEach(cf => {
        if (cf.label && cf.value) {
          customLookup[cf.label.toLowerCase().replace(/[\s-]/g, '_')] = cf.value;
        }
      });
    }

    const ambiguous = [];
    let filledCount  = 0;

    scoredFields.forEach((scored, index) => {
      if (!scored) return;

      // Check custom fields first — they always override
      const fieldId = [
        scored.field.name || '',
        scored.field.id   || '',
        scored.placeholder,
        scored.label,
        scored.ariaLabel
      ].join(' ').toLowerCase().replace(/[\s-]/g, '_');

      let customValue = null;
      for (const [labelKey, value] of Object.entries(customLookup)) {
        if (fieldId.includes(labelKey)) {
          customValue = value;
          break;
        }
      }

      if (customValue) {
        setFieldValue(scored.field, customValue);
        filledCount++;
        return;
      }

      // Get the value for this field's winning data type
      const value = getProfileValue(scored.winner, profile);

      if (scored.winnerScore >= CONFIDENCE_THRESHOLD && value) {
        // High confidence → fill immediately, no API needed
        setFieldValue(scored.field, value);
        filledCount++;

      } else if (
        scored.winnerScore >= 10 &&
        scored.winnerScore < CONFIDENCE_THRESHOLD &&
        scored.field.tagName !== 'SELECT'   // selects need option matching, skip for AI
      ) {
        // Low confidence but some signal → queue for AI disambiguation
        const prevScored = scoredFields[index - 1];
        const nextScored = scoredFields[index + 1];

        ambiguous.push({
          index:       String(index),
          label:       scored.label,
          placeholder: scored.placeholder,
          name:        scored.name,
          id:          scored.id,
          ariaLabel:   scored.ariaLabel,
          topGuess:    scored.winner,
          topScore:    scored.winnerScore,
          // Surrounding context helps AI understand the field better
          context: {
            prevLabel: prevScored ? (prevScored.label || prevScored.placeholder || '') : '',
            nextLabel: nextScored ? (nextScored.label || nextScored.placeholder || '') : '',
          }
        });
      }
      // score < 10 → likely irrelevant field (search bar, CAPTCHA, etc.) → skip
    });

    console.log(`[MamaMoHiligMagApply] Smart: filled ${filledCount}, ambiguous: ${ambiguous.length}`);
    return { filledCount, ambiguous };
  }

  // ============================================================
  // MESSAGE HANDLERS
  // ============================================================
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    // Smart fill — main path (Layer 1 + 2, returns ambiguous for AI)
    if (message.action === 'smartFill') {
      const result = smartFill(message.profile || {}, message.customFields || []);
      sendResponse(result);
      return true;
    }

    // Fill by index — used after AI resolves ambiguous fields
    if (message.action === 'fillByIndex') {
      const fillMap    = message.fillMap || {};
      let filledCount  = 0;

      Object.entries(fillMap).forEach(([index, value]) => {
        if (!value) return;
        const field = document.querySelector(`[data-mmhma-idx="${index}"]`);
        if (field) {
          setFieldValue(field, String(value));
          filledCount++;
        }
      });

      console.log(`[MamaMoHiligMagApply] AI resolved ${filledCount} ambiguous field(s).`);
      sendResponse({ filledCount });
      return true;
    }

    // Fallback autofill — simple keyword matching (no API)
    if (message.action === 'autofill') {
      chrome.storage.local.get(['cvProfile', 'customFields'], (data) => {
        const profile      = data.cvProfile    || {};
        const customFields = data.customFields || [];
        const isGoogleForms = window.location.hostname.includes('docs.google.com');
        const result = isGoogleForms
          ? fillGoogleForms(profile, customFields)
          : fillForms(profile, customFields);
        sendResponse({ success: result });
      });
      return true;
    }
  });

  // ============================================================
  // KEYWORD FALLBACK — used when smartFill isn't called
  // ============================================================
  function fillForms(profile, customFields) {
    const fieldMap = [
      { keywords: ['fullname','full_name','name','applicant_name','candidate_name'],    value: profile.fullName },
      { keywords: ['firstname','first_name','fname','given_name'],                      value: profile.firstName || getFirstName(profile.fullName) },
      { keywords: ['middlename','middle_name','mname','middle_initial'],                value: profile.middleName || '' },
      { keywords: ['lastname','last_name','lname','surname','family_name'],             value: profile.lastName  || getLastName(profile.fullName) },
      { keywords: ['email','emailaddress','email_address','user_email'],                value: profile.email },
      { keywords: ['phone','mobile','telephone','phone_number','mobile_number'],        value: profile.phone },
      { keywords: ['location','address','city','region','province','current_location'], value: profile.location },
      { keywords: ['linkedin','linkedin_url','linkedin_profile'],                       value: profile.linkedin },
      { keywords: ['portfolio','website','personal_site','github','web_url'],           value: profile.portfolio },
      { keywords: ['summary','cover_letter','about','introduction','bio','objective'],  value: profile.summary },
      { keywords: ['skills','skill_set','technical_skills','key_skills'],               value: profile.skills },
      { keywords: ['school','university','college','institution','alma_mater'],         value: profile.school },
      { keywords: ['degree','course','program','field_of_study','major'],               value: profile.degree },
      { keywords: ['gradyear','graduation_year','year_graduated','grad_year'],          value: profile.gradYear },
      { keywords: ['position','role','jobtitle','job_title','desired_position'],        value: profile.targetRole },
      { keywords: ['salary','expected_salary','salary_expectation','compensation'],     value: profile.salaryExpected },
    ];

    customFields.forEach(cf => {
      if (!cf.label || !cf.value) return;
      const base  = cf.label.toLowerCase().replace(/[\s-]/g, '_');
      const parts = cf.label.toLowerCase().split(/[\s\-_]+/).filter(Boolean);
      fieldMap.push({ keywords: [base, ...parts], value: cf.value });
    });

    const allFields = document.querySelectorAll('input, textarea, select');
    let filledCount  = 0;

    allFields.forEach(field => {
      const skipTypes = ['submit','button','file','checkbox','radio','hidden','image','reset'];
      if (skipTypes.includes(field.type)) return;

      const identifier = [
        field.name || '', field.id || '', field.placeholder || '',
        field.getAttribute('aria-label') || '',
        getLabelText(field)
      ].join(' ').toLowerCase().replace(/[\s-]/g, '_');

      for (const entry of fieldMap) {
        if (!entry.value) continue;
        if (entry.keywords.some(kw => identifier.includes(kw))) {
          setFieldValue(field, entry.value);
          filledCount++;
          break;
        }
      }
    });

    console.log(`[MamaMoHiligMagApply] Keyword fallback: filled ${filledCount}`);
    return filledCount > 0;
  }

  // ============================================================
  // GOOGLE FORMS — UPGRADED WITH SIBLING CONTEXT + SCORING
  // ============================================================
  function fillGoogleForms(profile, customFields) {
    const questions = document.querySelectorAll('[role="listitem"]');
    if (questions.length === 0) return false;

    // Step 1: Collect all question labels and their inputs
    const questionData = [];
    questions.forEach((question, index) => {
      const labelEl = question.querySelector(
        '[role="heading"], .freebirdFormviewerComponentsQuestionBaseTitle'
      );
      const inputEl = question.querySelector(
        'input[type="text"], input[type="email"], input[type="tel"], ' +
        'input[type="url"], input[type="number"], textarea'
      );
      if (!labelEl || !inputEl) return;
      questionData.push({ index, labelText: labelEl.innerText.toLowerCase().trim(), inputEl });
    });

    // Step 2: Score each question label against all data types
    const questionScores = questionData.map(q => {
      const label  = q.labelText;
      const scores = {};

      for (const [typeName, config] of Object.entries(DATA_TYPES)) {
        let score = 0;

        for (const kw of config.keywords) {
          const kwNorm = kw.replace(/_/g, ' ');
          // Whole-word match gets higher score than substring
          if (
            label === kwNorm ||
            label.startsWith(kwNorm + ' ') ||
            label.endsWith(' ' + kwNorm) ||
            label.includes(' ' + kwNorm + ' ')
          ) {
            score += KEYWORD_SCORE + 10;
            break;
          }
          if (label.includes(kwNorm)) {
            score += KEYWORD_SCORE;
            break;
          }
        }

        for (const neg of config.negatives) {
          if (label.includes(neg)) { score -= NEGATIVE_PENALTY; break; }
        }

        if (config.preferTextarea && q.inputEl.tagName === 'TEXTAREA') score += 20;

        scores[typeName] = score;
      }

      const winner = Object.entries(scores).reduce(
        (best, [type, score]) => score > best.score ? { type, score } : best,
        { type: null, score: -Infinity }
      );

      return { ...q, winner: winner.type, winnerScore: winner.score };
    });

    // Step 3: Apply sibling context for name fields — same logic as regular sites
    const nameTypes = ['firstName', 'lastName', 'middleName', 'fullName'];
    const nameQs    = questionScores.filter(q => nameTypes.includes(q.winner) && q.winnerScore > 0);

    if (nameQs.length === 1) {
      nameQs[0].winner = 'fullName';
    } else if (nameQs.length === 2) {
      nameQs[0].winner = 'firstName';
      nameQs[1].winner = 'lastName';
    } else if (nameQs.length >= 3) {
      nameQs[0].winner = 'firstName';
      nameQs[1].winner = 'middleName';
      nameQs[2].winner = 'lastName';
      for (let i = 3; i < nameQs.length; i++) nameQs[i].winner = 'fullName';
    }

    // Step 4: Build custom fields lookup
    const customLookup = {};
    if (customFields && Array.isArray(customFields)) {
      customFields.forEach(cf => {
        if (cf.label && cf.value) customLookup[cf.label.toLowerCase().trim()] = cf.value;
      });
    }

    // Step 5: Fill every matched question
    let filledCount = 0;
    questionScores.forEach(q => {
      const value = customLookup[q.labelText] || getProfileValue(q.winner, profile);
      if (value && q.winnerScore >= 20) {
        setFieldValue(q.inputEl, value);
        filledCount++;
      }
    });

    console.log(`[MamaMoHiligMagApply] Google Forms (smart): filled ${filledCount}`);
    return filledCount > 0;
  }

  // ============================================================
  // HELPER: Set field value + trigger framework events
  // ============================================================
  function setFieldValue(field, value) {
    if (field.tagName === 'SELECT') {
      const match = Array.from(field.options).find(opt =>
        opt.text.toLowerCase().includes(value.toLowerCase()) ||
        opt.value.toLowerCase().includes(value.toLowerCase())
      );
      if (match) { field.value = match.value; triggerEvents(field); }
      return;
    }
    const nativeSetter = Object.getOwnPropertyDescriptor(
      field.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype,
      'value'
    ).set;
    nativeSetter.call(field, value);
    triggerEvents(field);
  }

  function triggerEvents(field) {
    field.dispatchEvent(new Event('input',  { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    field.dispatchEvent(new Event('blur',   { bubbles: true }));
  }

  // ============================================================
  // HELPERS
  // ============================================================
  function getLabelText(field) {
    if (field.id) {
      const label = document.querySelector(`label[for="${field.id}"]`);
      if (label) return label.innerText || '';
    }
    const parentLabel = field.closest('label');
    if (parentLabel) return parentLabel.innerText || '';
    return '';
  }

  function getFirstName(fullName) {
    if (!fullName) return '';
    return fullName.trim().split(' ')[0];
  }

  function getLastName(fullName) {
    if (!fullName) return '';
    const parts = fullName.trim().split(' ');
    return parts.length > 1 ? parts.slice(1).join(' ') : '';
  }

// ============================================================
  // MUTATIONOBSERVER — watches for dynamically loaded form fields
  // Handles: LinkedIn Easy Apply modal, JobStreet popups,
  //          Indeed multi-step, any React/Vue rendered forms
  // ============================================================
  (function setupMutationObserver() {
    let debounceTimer    = null;
    let filledIndexes    = new Set(); // tracks already-filled field indexes

    const observer = new MutationObserver((mutations) => {
      // Only care if new DOM nodes were added
      let newFieldsFound = false;

      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;

          // Check if the new node IS a form field or CONTAINS form fields
          const isField    = ['INPUT','TEXTAREA','SELECT'].includes(node.tagName);
          const hasFields  = node.querySelector
            ? node.querySelector('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select')
            : false;

          if (isField || hasFields) {
            newFieldsFound = true;
            break;
          }
        }
        if (newFieldsFound) break;
      }

      // No new fields → nothing to do
      if (!newFieldsFound) return;

      // No profile loaded yet → user hasn't filled CV, nothing to auto-fill
      if (!_lastProfile || (!_lastProfile.fullName && !_lastProfile.email)) return;

      // Debounce — wait 600ms for the DOM to fully settle
      // (React often does multiple renders in quick succession)
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // Check if there are any UNFILLED fields before triggering
        const allInputs = document.querySelectorAll(
          'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea'
        );

        let hasNewUnfilledFields = false;
        allInputs.forEach((field, index) => {
          // A field is "new" if it hasn't been tagged by us yet
          if (!field.getAttribute('data-mmhma-idx')) {
            hasNewUnfilledFields = true;
          }
        });

        if (!hasNewUnfilledFields) return;

        console.log('[MamaMoHiligMagApply] New dynamic fields detected — auto-filling...');
        smartFill(_lastProfile, _lastCustomFields || []);

      }, 600);
    });

    // Start observing the entire document for subtree changes
    observer.observe(document.body, {
      childList: true,
      subtree:   true
    });

    console.log('[MamaMoHiligMagApply] MutationObserver active.');
  })();

} // ← closes else block. Do not remove.