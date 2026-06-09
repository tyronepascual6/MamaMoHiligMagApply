// ============================================================
// MamaMoHiligMagApply — popup.js
// ============================================================

// === TAB SWITCHING ===
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab)?.classList.add('active');
    showStatus('');
  });
});

// === STATUS HELPER ===
function showStatus(msg, isError = false) {
  document.querySelectorAll('#status').forEach(el => {
    el.textContent = msg;
    el.style.color = isError ? '#ba1a1a' : '#000';
  });
}

// === ESCAPE HTML ===
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// === ALL PROFILE FIELDS (including split name fields) ===
const profileFields = [
  'fullName', 'firstName', 'middleName', 'lastName',
  'email', 'phone', 'location',
  'linkedin', 'portfolio', 'summary', 'skills',
  'experience', 'school', 'degree', 'gradYear',
  'targetRole', 'salaryExpected'
];

// === LOAD ALL SAVED DATA ON OPEN ===
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(['apiKey', 'cvProfile', 'customFields'], (data) => {
    if (data.apiKey) document.getElementById('apiKey').value = data.apiKey;

    if (data.cvProfile) {
      populateReviewFields(data.cvProfile);
      document.getElementById('reviewSection').classList.add('active');
    }

    renderCustomFields(data.customFields || []);
  });
});

function populateReviewFields(profile) {
  profileFields.forEach(key => {
    const el = document.getElementById('r_' + key);
    if (el && profile[key]) el.value = profile[key];
  });
}

function readReviewFields() {
  const profile = {};
  profileFields.forEach(key => {
    const el = document.getElementById('r_' + key);
    if (el) profile[key] = el.value.trim();
  });
  return profile;
}

// ============================================================
// CV TAB
// ============================================================

document.getElementById('toggleKey').addEventListener('click', () => {
  const input = document.getElementById('apiKey');
  input.type = input.type === 'password' ? 'text' : 'password';
});

document.getElementById('saveApiKey').addEventListener('click', () => {
  const key = document.getElementById('apiKey').value.trim();
  if (!key) { showStatus('Please enter your Groq API key.', true); return; }
  chrome.storage.local.set({ apiKey: key }, () => showStatus('API key saved.'));
});

let cvText = null;

document.getElementById('uploadArea').addEventListener('click', () => {
  document.getElementById('cvFile').click();
});

document.getElementById('cvFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    cvText = event.target.result;
    document.getElementById('cvFileName').textContent = `📎 ${file.name}`;
    document.getElementById('uploadArea').classList.add('has-file');
    document.getElementById('extractBtn').disabled = false;
    showStatus('');
  };
  reader.onerror = () => showStatus('Could not read file.', true);
  reader.readAsText(file);
});

// Extract CV with Groq
document.getElementById('extractBtn').addEventListener('click', async () => {
  if (!cvText) { showStatus('Please upload your CV text file first.', true); return; }

  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) { showStatus('Please enter and save your Groq API key first.', true); return; }

  document.getElementById('extractBtn').disabled = true;
  document.getElementById('aiLoading').classList.add('active');
  document.getElementById('reviewSection').classList.remove('active');
  showStatus('');

  const extractPrompt = `You are a CV/resume parser. Extract all job application information from the CV text below and return ONLY a valid JSON object with exactly these keys. If a field is not found, use an empty string "".

{
  "fullName": "full name exactly as written e.g. Tyrone C. Pascual",
  "firstName": "first name only e.g. Tyrone",
  "middleName": "middle name only e.g. Santos — empty string if not found",
  "lastName": "last name/surname only e.g. Pascual",
  "email": "",
  "phone": "",
  "location": "city and country only",
  "linkedin": "full LinkedIn URL if present",
  "portfolio": "portfolio, GitHub, or website URL if present",
  "summary": "write a 2-3 sentence professional summary based on the CV",
  "skills": "comma-separated list of all technical and soft skills",
  "experience": "most recent job first, one line each: Job Title - Company (Year). Key achievement.",
  "school": "most recent school or university name only",
  "degree": "degree name and course e.g. BS Information Technology",
  "gradYear": "graduation year as 4-digit number",
  "targetRole": "most suitable job title based on the CV",
  "salaryExpected": ""
}

Return ONLY the raw JSON. No markdown, no backticks, no explanation.

CV TEXT:
${cvText}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: 'You are a precise CV parser. Always return valid JSON only. No markdown, no backticks, no extra text.' },
          { role: 'user',   content: extractPrompt }
        ],
        temperature: 0.1,
        max_tokens: 1024
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Groq API request failed.');

    const rawText = data.choices?.[0]?.message?.content?.trim();
    if (!rawText) throw new Error('Empty response from Groq.');

    const cleaned = rawText.replace(/```json|```/g, '').trim();
    const parsed  = JSON.parse(cleaned);

    chrome.storage.local.set({ cvProfile: parsed }, () => {
      populateReviewFields(parsed);
      document.getElementById('reviewSection').classList.add('active');
      showStatus('CV extracted! Review the fields below and save.');
    });

  } catch (err) {
    console.error('[MamaMoHiligMagApply]', err);
    if (err.message.includes('401') || err.message.includes('invalid_api_key')) {
      showStatus('Invalid API key. Check and re-save it.', true);
    } else if (err.message.includes('429')) {
      showStatus('Rate limit hit. Wait a moment and try again.', true);
    } else if (err.message.includes('JSON')) {
      showStatus('Could not parse CV response. Try again.', true);
    } else {
      showStatus(`Error: ${err.message}`, true);
    }
  } finally {
    document.getElementById('extractBtn').disabled = false;
    document.getElementById('aiLoading').classList.remove('active');
  }
});

document.getElementById('saveProfile').addEventListener('click', () => {
  const profile = readReviewFields();
  if (!profile.fullName || !profile.email) {
    showStatus('Full name and email are required.', true);
    return;
  }
  chrome.storage.local.set({ cvProfile: profile }, () => showStatus('Profile saved.'));
});

// ============================================================
// CUSTOM FIELDS TAB
// ============================================================

function renderCustomFields(fields) {
  const container = document.getElementById('customFieldsList');
  container.innerHTML = '';
  if (!fields || fields.length === 0) {
    container.innerHTML = '<div class="custom-empty">No custom fields yet. Click + Add Field.</div>';
    return;
  }
  fields.forEach((field, index) => {
    container.appendChild(createCustomRow(field.label, field.value, index));
  });
}

function createCustomRow(label = '', value = '', index = 0) {
  const row = document.createElement('div');
  row.className = 'custom-field-row';
  row.innerHTML = `
    <input type="text" class="cf-label" placeholder="Label (e.g. Nationality)" value="${escapeHtml(label)}" />
    <input type="text" class="cf-value" placeholder="Your Value" value="${escapeHtml(value)}" />
    <button class="btn-delete" title="Remove">🗑</button>
  `;
  row.querySelector('.btn-delete').addEventListener('click', () => {
    row.remove();
    if (document.querySelectorAll('.custom-field-row').length === 0) {
      document.getElementById('customFieldsList').innerHTML =
        '<div class="custom-empty">No custom fields yet. Click + Add Field.</div>';
    }
  });
  return row;
}

document.getElementById('addCustomField').addEventListener('click', () => {
  const container = document.getElementById('customFieldsList');
  const emptyMsg = container.querySelector('.custom-empty');
  if (emptyMsg) emptyMsg.remove();
  const row = createCustomRow('', '', document.querySelectorAll('.custom-field-row').length);
  container.appendChild(row);
  row.querySelector('.cf-label').focus();
});

document.getElementById('saveCustomFields').addEventListener('click', () => {
  const customFields = [];
  document.querySelectorAll('.custom-field-row').forEach(row => {
    const label = row.querySelector('.cf-label').value.trim();
    const value = row.querySelector('.cf-value').value.trim();
    if (label && value) customFields.push({ label, value });
  });
  chrome.storage.local.set({ customFields }, () => {
    showStatus(`Saved ${customFields.length} custom field(s).`);
  });
});

// ============================================================
// APPLY TAB — SMART FILL WITH AI AMBIGUITY RESOLUTION
// ============================================================

// Calls Groq to resolve only the ambiguous fields
async function resolveAmbiguousWithAI(apiKey, profile, customFields, ambiguousFields) {
  // Build full profile context for Groq
  const profileContext = {
    fullName:       profile.fullName       || '',
    firstName:      profile.firstName      || '',
    middleName:     profile.middleName     || '',
    lastName:       profile.lastName       || '',
    email:          profile.email          || '',
    phone:          profile.phone          || '',
    location:       profile.location       || '',
    linkedin:       profile.linkedin       || '',
    portfolio:      profile.portfolio      || '',
    summary:        profile.summary        || '',
    skills:         profile.skills         || '',
    experience:     profile.experience     || '',
    school:         profile.school         || '',
    degree:         profile.degree         || '',
    gradYear:       profile.gradYear       || '',
    targetRole:     profile.targetRole     || '',
    salaryExpected: profile.salaryExpected || '',
  };

  // Include custom fields in context
  if (customFields && customFields.length > 0) {
    customFields.forEach(cf => {
      if (cf.label && cf.value) profileContext[cf.label] = cf.value;
    });
  }

  const prompt = `You are filling out a job application form for a candidate.
These fields could not be automatically matched and need your help.

CANDIDATE PROFILE:
${JSON.stringify(profileContext, null, 2)}

FIELDS THAT NEED CLARIFICATION (each has label, placeholder, surrounding context):
${JSON.stringify(ambiguousFields, null, 2)}

For each field, determine the correct value from the candidate profile.
Use the label, placeholder, and context (what fields come before/after it) to decide.

Key rules:
- "First Name", "Given Name"               → use firstName
- "Last Name", "Surname", "Family Name"    → use lastName
- "Middle Name", "M.I.", "Middle Initial"  → use middleName (empty if not in profile)
- "Full Name", "Name", "Complete Name"     → use fullName
- "Email"                                  → use email
- "Phone", "Mobile", "Contact"             → use phone
- "Address", "Location", "City"            → use location
- "LinkedIn"                               → use linkedin
- "Portfolio", "GitHub", "Website"         → use portfolio
- "Cover Letter", "About", "Summary"       → use summary
- "Skills"                                 → use skills
- "School", "University"                   → use school
- "Degree", "Course"                       → use degree
- "Graduation Year"                        → use gradYear
- "Position", "Role", "Job Title"          → use targetRole
- "Salary", "Expected Salary"              → use salaryExpected
- For any other field, check custom fields in the profile
- If no match, omit that field index from the result

Return ONLY a raw JSON object where keys are the field index (string) and values are what to fill.
Example: {"3": "Tyrone", "7": "Pascual", "12": "tyrone@email.com"}
No markdown, no backticks, no explanation.`;

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: 'You are a precise form-filling assistant. Return only a valid JSON object mapping field indexes to values. No markdown, no extra text.' },
        { role: 'user',   content: prompt }
      ],
      temperature: 0.1,
      max_tokens: 512
    })
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Groq API failed.');

  const rawText = data.choices?.[0]?.message?.content?.trim();
  if (!rawText) throw new Error('Empty response from Groq.');

  return JSON.parse(rawText.replace(/```json|```/g, '').trim());
}

document.getElementById('triggerFill').addEventListener('click', () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    showStatus('Analyzing page...');

    chrome.scripting.executeScript(
      { target: { tabId: activeTab.id }, files: ['content.js'] },
      () => {
        if (chrome.runtime.lastError) {
          showStatus('Cannot inject into this page.', true);
          return;
        }

        chrome.storage.local.get(['cvProfile', 'customFields', 'apiKey'], async (data) => {
          const profile      = data.cvProfile    || {};
          const customFields = data.customFields || [];
          const apiKey       = data.apiKey        || '';

          if (!profile.fullName && !profile.email) {
            showStatus('No CV profile found. Upload your CV first.', true);
            return;
          }

          // Step 1: Smart fill — instant, no API call
          chrome.tabs.sendMessage(
            activeTab.id,
            { action: 'smartFill', profile, customFields },
            async (response) => {
              if (chrome.runtime.lastError || !response) {
                showStatus('Could not reach page. Try refreshing.', true);
                return;
              }

              let totalFilled    = response.filledCount || 0;
              const ambiguous    = response.ambiguous   || [];

              // Step 2: If ambiguous fields exist and we have a key → resolve with AI
              if (ambiguous.length > 0 && apiKey) {
                showStatus(`Filled ${totalFilled}. AI resolving ${ambiguous.length} unclear field(s)...`);

                try {
                  const fillMap = await resolveAmbiguousWithAI(apiKey, profile, customFields, ambiguous);

                  chrome.tabs.sendMessage(
                    activeTab.id,
                    { action: 'fillByIndex', fillMap },
                    (fillResponse) => {
                      if (chrome.runtime.lastError) {
                        showStatus(`Filled ${totalFilled} field(s). Review before submitting.`);
                        return;
                      }
                      totalFilled += fillResponse?.filledCount || 0;
                      showStatus(`Filled ${totalFilled} field(s). Review before submitting.`);
                    }
                  );

                } catch (err) {
                  console.error('[MamaMoHiligMagApply] AI resolution error:', err);
                  // Still report what we filled without AI
                  showStatus(
                    totalFilled > 0
                      ? `Filled ${totalFilled} field(s). Some unclear fields skipped.`
                      : 'Could not fill. Check your API key.',
                    totalFilled === 0
                  );
                }

              } else {
                // No ambiguous fields or no API key — report what we got
                if (totalFilled > 0) {
                  showStatus(`Filled ${totalFilled} field(s). Review before submitting.`);
                } else {
                  showStatus('No fields detected on this page.', true);
                }
              }
            }
          );
        });
      }
    );
  });
});