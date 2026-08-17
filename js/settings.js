// Life Ledger Settings and Configuration Module
import { stateManager, COUNTRY_LIFE_EXPECTANCY } from './state.js';
import { updateDashboard } from './dashboard.js';
import { renderGoals } from './goals.js';
import { renderHabits } from './habits.js';
import { renderJournalHistory } from './journal.js';
import { renderCoach } from './ai-coach.js';

export function populateCountryDropdowns() {
    const onboardSelect = document.getElementById('onboard-country');
    const settingsSelect = document.getElementById('settings-country');

    let optionsHtml = '';
    // Sort countries by name
    const sortedCountries = Object.entries(COUNTRY_LIFE_EXPECTANCY)
        .sort((a, b) => a[1].name.localeCompare(b[1].name));

    sortedCountries.forEach(([code, data]) => {
        optionsHtml += `<option value="${code}">${data.name} (Avg. ${data.age})</option>`;
    });

    if (onboardSelect) onboardSelect.innerHTML = optionsHtml;
    if (settingsSelect) settingsSelect.innerHTML = optionsHtml;

    // Set default selected option for onboarding to Global Average
    if (onboardSelect) onboardSelect.value = "GLOBAL";
}

export function initSettings() {
    const profileForm = document.getElementById('settings-profile-form');
    const btnExport = document.getElementById('btn-export-data');
    const btnImportTrigger = document.getElementById('btn-import-trigger');
    const fileInput = document.getElementById('settings-import-file');
    const btnReset = document.getElementById('btn-factory-reset');

    // Pre-fill settings form
    const prefillSettings = (s) => {
        if (s.user.onboardingCompleted) {
            // Avoid interrupting typing if the user is currently editing fields
            if (document.activeElement && document.activeElement.closest('#settings-profile-form')) {
                return;
            }
            const nameEl = document.getElementById('settings-name');
            const birthdateEl = document.getElementById('settings-birthdate');
            const genderEl = document.getElementById('settings-gender');
            const countryEl = document.getElementById('settings-country');
            const expectancyEl = document.getElementById('settings-life-expectancy');
            const islamicEl = document.getElementById('settings-islamic-mode');

            if (nameEl) nameEl.value = s.user.name || '';
            if (birthdateEl) birthdateEl.value = s.user.birthdate || '';
            if (genderEl) genderEl.value = s.user.gender || 'unspecified';
            if (countryEl) countryEl.value = s.user.country || 'GLOBAL';
            if (expectancyEl) expectancyEl.value = s.user.lifeExpectancy || 73.0;
            if (islamicEl) islamicEl.checked = !!s.user.islamicMode;
        }
    };

    prefillSettings(stateManager.state);

    // Subscribe to background state updates (only update inputs when settings are open)
    stateManager.subscribe((s) => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'settings') {
            prefillSettings(s);
            updateAdminPanelVisibility();
        }
    });

    // Pre-fill Firebase settings form
    const fbProjectIdInput = document.getElementById('settings-fb-project-id');
    const fbApiKeyInput = document.getElementById('settings-fb-api-key');
    const fbAppIdInput = document.getElementById('settings-fb-app-id');
    const fbForm = document.getElementById('settings-firebase-form');
    
    const fbStatusBlock = document.getElementById('settings-fb-status-block');
    const btnToggleFbEdit = document.getElementById('btn-toggle-fb-edit');
    const geminiStatusBlock = document.getElementById('settings-gemini-status-block');
    const btnToggleGeminiEdit = document.getElementById('btn-toggle-gemini-edit');

    const fbProjectId = localStorage.getItem('life_ledger_fb_project_id');
    const fbApiKey = localStorage.getItem('life_ledger_fb_api_key');
    const fbAppId = localStorage.getItem('life_ledger_fb_app_id');

    if (fbProjectIdInput) fbProjectIdInput.value = fbProjectId || '';
    if (fbApiKeyInput) fbApiKeyInput.value = fbApiKey || '';
    if (fbAppIdInput) fbAppIdInput.value = fbAppId || '';

    // Manage Firebase status and visibility
    if (fbProjectId && fbApiKey && fbAppId) {
        if (fbStatusBlock) fbStatusBlock.classList.remove('hidden');
        if (fbForm) fbForm.classList.add('hidden');
    } else {
        if (fbStatusBlock) fbStatusBlock.classList.add('hidden');
        if (fbForm) fbForm.classList.remove('hidden');
    }

    if (btnToggleFbEdit && fbForm) {
        btnToggleFbEdit.addEventListener('click', () => {
            const isHidden = fbForm.classList.toggle('hidden');
            btnToggleFbEdit.textContent = isHidden ? 'Edit Configuration' : 'Hide Details';
        });
    }

    if (fbForm) {
        fbForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const projectId = fbProjectIdInput.value.trim();
            const apiKey = fbApiKeyInput.value.trim();
            const appId = fbAppIdInput.value.trim();

            if (projectId && apiKey && appId) {
                localStorage.setItem('life_ledger_fb_project_id', projectId);
                localStorage.setItem('life_ledger_fb_api_key', apiKey);
                localStorage.setItem('life_ledger_fb_app_id', appId);
                alert("Firebase configuration saved! Reconnecting to database...");
                window.location.reload();
            } else {
                localStorage.removeItem('life_ledger_fb_project_id');
                localStorage.removeItem('life_ledger_fb_api_key');
                localStorage.removeItem('life_ledger_fb_app_id');
                alert("Firebase keys cleared. Reverting to local storage mode.");
                window.location.reload();
            }
        });
    }

    // Pre-fill and save Gemini AI Configuration
    const geminiKeyInput = document.getElementById('settings-gemini-key');
    const geminiForm = document.getElementById('settings-gemini-form');
    const geminiKey = localStorage.getItem('life_ledger_gemini_api_key');
    
    if (geminiKeyInput) geminiKeyInput.value = geminiKey || '';

    // Manage Gemini status and visibility
    if (geminiKey) {
        if (geminiStatusBlock) geminiStatusBlock.classList.remove('hidden');
        if (geminiForm) geminiForm.classList.add('hidden');
    } else {
        if (geminiStatusBlock) geminiStatusBlock.classList.add('hidden');
        if (geminiForm) geminiForm.classList.remove('hidden');
    }

    if (btnToggleGeminiEdit && geminiForm) {
        btnToggleGeminiEdit.addEventListener('click', () => {
            const isHidden = geminiForm.classList.toggle('hidden');
            btnToggleGeminiEdit.textContent = isHidden ? 'Edit API Key' : 'Hide Details';
        });
    }

    if (geminiForm) {
        geminiForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const key = geminiKeyInput.value.trim();
            if (key) {
                localStorage.setItem('life_ledger_gemini_api_key', key);
                alert("OpenRouter API Key saved successfully!");
            } else {
                localStorage.removeItem('life_ledger_gemini_api_key');
                alert("OpenRouter API Key cleared.");
            }
            window.location.reload();
        });
    }

    // Password visibility toggles
    document.querySelectorAll('.toggle-password-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const input = document.getElementById(targetId);
            if (input) {
                if (input.type === 'password') {
                    input.type = 'text';
                    btn.textContent = '🙈';
                } else {
                    input.type = 'password';
                    btn.textContent = '👁️';
                }
            }
        });
    });

    // Handle Profile Update
    if (profileForm) {
        profileForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const userData = {
                name: document.getElementById('settings-name').value,
                birthdate: document.getElementById('settings-birthdate').value,
                gender: document.getElementById('settings-gender').value,
                country: document.getElementById('settings-country').value,
                lifeExpectancy: parseFloat(document.getElementById('settings-life-expectancy').value),
                islamicMode: document.getElementById('settings-islamic-mode').checked
            };

            stateManager.updateProfile(userData);
            alert("Settings updated successfully!");
            
            // Re-render and refresh views
            updateDashboard();
            renderCoach();
        });
    }

    // Export Data Action
    if (btnExport) {
        btnExport.addEventListener('click', () => {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(stateManager.state, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", `life-ledger-backup-${new Date().toISOString().split('T')[0]}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
        });
    }

    // Import Data Trigger
    if (btnImportTrigger && fileInput) {
        btnImportTrigger.addEventListener('click', () => {
            fileInput.click();
        });

        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (evt) => {
                const contents = evt.target.result;
                const success = stateManager.importLedger(contents);
                if (success) {
                    alert("Ledger successfully imported! Refreshing page configuration.");
                    window.location.reload(); // Hard reload to clean state throughout routers
                }
            };
            reader.readAsText(file);
        });
    }

    // Danger Factory Reset
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            const doubleCheck = confirm("WARNING: This will permanently erase your entire ledger history, goals, habits, and profile. This is completely irreversible. Proceed?");
            if (doubleCheck) {
                stateManager.factoryReset();
                alert("Data erased. Reverting to system initialization.");
                window.location.reload();
            }
        });
    }

    // Admin panel visibility check
    function updateAdminPanelVisibility() {
        const fbSection = document.getElementById('settings-firebase-section');
        const geminiSection = document.getElementById('settings-gemini-section');
        const isAdmin = stateManager.currentUser && stateManager.currentUser.email === 'nextrifix@gmail.com';
        
        if (fbSection) {
            if (isAdmin) {
                fbSection.classList.remove('hidden');
            } else {
                fbSection.classList.add('hidden');
            }
        }
        
        if (geminiSection) {
            if (isAdmin) {
                geminiSection.classList.remove('hidden');
            } else {
                geminiSection.classList.add('hidden');
            }
        }
    }

    updateAdminPanelVisibility();
}
