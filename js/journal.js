// Life Ledger Journal View Module
import { stateManager } from './state.js';

const REFLECTION_PROMPTS = [
    "What did you do today that aligned with your core values?",
    "If today were your last day, what would you feel most grateful for?",
    "How did you use your time to serve others today?",
    "What is one thing that brought you deep joy or peace today?",
    "What was a struggle today, and how did you practice patience (Sabr) or growth?",
    "Is there anything you are holding onto today that you need to let go of (Tawakkul)?",
    "How did you invest in your future self today?",
    "What did you learn today that you didn't know yesterday?"
];

let selectedMood = 3; // Default neutral
let currentPrompt = "";
let searchQuery = "";
let calendarFilterDate = null; // Filter logs by specific calendar day

let calMonth = new Date().getMonth();
let calYear = new Date().getFullYear();

export function initJournal() {
    const journalForm = document.getElementById('journal-form');
    const moodButtons = document.querySelectorAll('.mood-btn');
    const saveBtn = document.getElementById('journal-save-btn');
    const searchInput = document.getElementById('journal-search');
    
    // Rich Text Editor elements
    const editor = document.getElementById('journal-text');
    const toolbarButtons = document.querySelectorAll('.toolbar-btn');

    // Calendar toggle elements
    const btnToggleCalendar = document.getElementById('btn-toggle-calendar');
    const calendarWidget = document.getElementById('journal-calendar-widget');
    const btnCalPrev = document.getElementById('btn-cal-prev');
    const btnCalNext = document.getElementById('btn-cal-next');

    // Choose prompt based on date of the year (keeps it static for the day)
    const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 1)) / (1000 * 60 * 60 * 24));
    currentPrompt = REFLECTION_PROMPTS[dayOfYear % REFLECTION_PROMPTS.length];
    
    const promptDisplay = document.getElementById('journal-prompt-display');
    if (promptDisplay) promptDisplay.textContent = currentPrompt;

    // Mood Selector event listeners
    moodButtons.forEach(btn => {
        const moodVal = parseInt(btn.getAttribute('data-mood'));
        if (moodVal === selectedMood) {
            btn.classList.add('selected');
        }

        btn.addEventListener('click', () => {
            moodButtons.forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedMood = moodVal;
        });
    });

    // Real-time sentiment analysis
    if (editor) {
        editor.addEventListener('input', () => {
            const text = editor.textContent.trim();
            if (!text) return;
            
            const suggested = analyzeSentiment(text);
            if (suggested !== selectedMood) {
                selectedMood = suggested;
                moodButtons.forEach(b => {
                    const moodVal = parseInt(b.getAttribute('data-mood'));
                    if (moodVal === selectedMood) {
                        b.classList.add('selected');
                        b.style.transform = 'scale(1.1)';
                        setTimeout(() => b.style.transform = '', 150);
                    } else {
                        b.classList.remove('selected');
                    }
                });
            }
        });
    }

    // Rich Text Editor Toolbar commands
    toolbarButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const cmd = btn.getAttribute('data-cmd');
            document.execCommand(cmd, false, null);
            editor.focus();
        });
    });

    // Live search listener
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase();
            renderJournalHistory();
        });
    }

    // Calendar toggling
    if (btnToggleCalendar && calendarWidget) {
        btnToggleCalendar.addEventListener('click', () => {
            const isHidden = calendarWidget.classList.toggle('hidden');
            if (!isHidden) {
                renderCalendarWidget();
            }
        });
    }

    // Calendar Navigations
    if (btnCalPrev) {
        btnCalPrev.addEventListener('click', () => {
            calMonth--;
            if (calMonth < 0) {
                calMonth = 11;
                calYear--;
            }
            renderCalendarWidget();
        });
    }

    if (btnCalNext) {
        btnCalNext.addEventListener('click', () => {
            calMonth++;
            if (calMonth > 11) {
                calMonth = 0;
                calYear++;
            }
            renderCalendarWidget();
        });
    }

    // Form submission
    if (journalForm) {
        journalForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const gratitudeInput = document.getElementById('journal-gratitude');
            const entryText = editor.innerHTML; // Rich Text editor content
            const gratitudeText = gratitudeInput ? gratitudeInput.value : "";

            const sleepInput = document.getElementById('health-sleep');
            const exerciseInput = document.getElementById('health-exercise');
            const waterInput = document.getElementById('health-water');
            const nutritionInput = document.getElementById('health-nutrition');
            const stressInput = document.getElementById('health-stress');
            const energyInput = document.getElementById('health-energy');

            // Extract optional health variables
            const healthData = {};
            if (sleepInput && sleepInput.value) healthData.sleep = parseFloat(sleepInput.value);
            if (exerciseInput && exerciseInput.value) healthData.exercise = parseInt(exerciseInput.value);
            if (waterInput && waterInput.value) healthData.water = parseInt(waterInput.value);
            if (nutritionInput && nutritionInput.value) healthData.nutrition = nutritionInput.value;
            if (stressInput && stressInput.value) healthData.stress = stressInput.value;
            if (energyInput && energyInput.value) healthData.energy = parseInt(energyInput.value);

            // Check if user has entered content (either editor, gratitude, or health metrics)
            const textCheck = editor.textContent.trim();
            if (textCheck || gratitudeText.trim() || Object.keys(healthData).length > 0) {
                
                await stateManager.saveJournalEntry({
                    text: entryText,
                    gratitude: gratitudeText.trim(),
                    mood: selectedMood,
                    prompt: currentPrompt,
                    health: Object.keys(healthData).length > 0 ? healthData : null
                });

                // Haptic and visual success response on Save Button
                const originalContent = saveBtn.innerHTML;
                saveBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:8px;"><polyline points="20 6 9 17 4 12"/></svg>
                    Saved Successfully!
                `;
                saveBtn.style.background = 'var(--color-emerald)';
                saveBtn.style.color = '#fff';
                
                // Clear state
                editor.innerHTML = "";
                if (gratitudeInput) gratitudeInput.value = "";
                if (sleepInput) sleepInput.value = "";
                if (exerciseInput) exerciseInput.value = "";
                if (waterInput) waterInput.value = "";
                if (nutritionInput) nutritionInput.value = "";
                if (stressInput) stressInput.value = "";
                if (energyInput) energyInput.value = "";

                selectedMood = 3;
                moodButtons.forEach(b => {
                    b.classList.remove('selected');
                    if (parseInt(b.getAttribute('data-mood')) === selectedMood) {
                        b.classList.add('selected');
                    }
                });

                setTimeout(() => {
                    saveBtn.innerHTML = originalContent;
                    saveBtn.style.background = '';
                    saveBtn.style.color = '';
                }, 2000);

                renderJournalHistory();
                if (calendarWidget && !calendarWidget.classList.contains('hidden')) {
                    renderCalendarWidget();
                }
                
                // Dispatch custom event to notify AI coach & dashboard in real time
                document.dispatchEvent(new CustomEvent('journalSaved'));
            }
        });
    }

    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'journal') {
            renderJournalHistory();
            const calendarWidget = document.getElementById('journal-calendar-widget');
            if (calendarWidget && !calendarWidget.classList.contains('hidden')) {
                renderCalendarWidget();
            }
        }
    });

    renderJournalHistory();
}

function renderCalendarWidget() {
    const datesContainer = document.getElementById('calendar-dates-container');
    const monthYearLabel = document.getElementById('cal-month-year-label');
    if (!datesContainer || !monthYearLabel) return;

    const tempDate = new Date(calYear, calMonth, 1);
    monthYearLabel.textContent = tempDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    datesContainer.innerHTML = '';

    const firstDayIndex = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();

    // Empty pads
    for (let i = 0; i < firstDayIndex; i++) {
        datesContainer.innerHTML += `<div></div>`;
    }

    const journals = stateManager.state.journal || [];

    // Render monthly dates
    for (let day = 1; day <= totalDays; day++) {
        const hasEntry = journals.some(j => {
            const jd = new Date(j.date);
            return jd.getFullYear() === calYear && 
                   jd.getMonth() === calMonth && 
                   jd.getDate() === day;
        });

        const isSelected = calendarFilterDate && 
                           calendarFilterDate.getFullYear() === calYear &&
                           calendarFilterDate.getMonth() === calMonth &&
                           calendarFilterDate.getDate() === day;

        let style = 'padding:6px; display:flex; align-items:center; justify-content:center; aspect-ratio:1; min-height:28px; border-radius:50%; cursor:pointer;';
        if (hasEntry) {
            style += 'background: rgba(16, 185, 129, 0.15); border: 1px solid var(--color-emerald); font-weight:700; color:var(--text-primary);';
        } else {
            style += 'color:var(--text-secondary);';
        }

        const selectBorder = isSelected ? 'box-shadow: 0 0 0 2px var(--color-accent);' : '';

        datesContainer.innerHTML += `
            <div class="calendar-day-cell" 
                 style="${style} ${selectBorder}" 
                 data-day="${day}">
                ${day}
            </div>
        `;
    }

    // Attach click handlers
    datesContainer.querySelectorAll('.calendar-day-cell').forEach(cell => {
        cell.addEventListener('click', () => {
            const day = parseInt(cell.getAttribute('data-day'));
            const clickedDate = new Date(calYear, calMonth, day);
            
            if (calendarFilterDate && 
                calendarFilterDate.getFullYear() === calYear &&
                calendarFilterDate.getMonth() === calMonth &&
                calendarFilterDate.getDate() === day) {
                calendarFilterDate = null; // Clear filter on reclick
            } else {
                calendarFilterDate = clickedDate; // Apply filter
            }
            
            renderCalendarWidget();
            renderJournalHistory();
        });
    });
}

const MOOD_EMOJIS = {
    1: "😞",
    2: "😐",
    3: "🙂",
    4: "😊",
    5: "🤩"
};

export function renderJournalHistory() {
    const container = document.getElementById('journal-history-container');
    if (!container) return;

    let journals = stateManager.state.journal || [];

    // 1. Apply Calendar date filter
    if (calendarFilterDate) {
        journals = journals.filter(j => {
            const jd = new Date(j.date);
            return jd.getFullYear() === calendarFilterDate.getFullYear() &&
                   jd.getMonth() === calendarFilterDate.getMonth() &&
                   jd.getDate() === calendarFilterDate.getDate();
        });
    }

    // 2. Apply Text search filter
    if (searchQuery) {
        journals = journals.filter(j => {
            const textMatch = j.text && j.text.toLowerCase().includes(searchQuery);
            const gratitudeMatch = j.gratitude && j.gratitude.toLowerCase().includes(searchQuery);
            const promptMatch = j.prompt && j.prompt.toLowerCase().includes(searchQuery);
            return textMatch || gratitudeMatch || promptMatch;
        });
    }

    if (journals.length === 0) {
        let msg = "Reflective writing builds metacognition and emotional clarity. Write your first entry above.";
        if (calendarFilterDate || searchQuery) {
            msg = "No entries match your search filters or selected calendar date.";
        }
        container.innerHTML = `
            <div class="empty-state" style="padding: 40px 10px;">
                <div class="empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                    </svg>
                </div>
                <h4 class="empty-title">No matching entries</h4>
                <p class="empty-desc">${msg}</p>
                ${(calendarFilterDate || searchQuery) ? `
                    <button class="btn btn-secondary" id="btn-clear-journal-filters" style="margin-top:12px; font-size:0.8rem; padding: 6px 12px;">
                        Reset Filters
                    </button>
                ` : ''}
            </div>
        `;

        const clearBtn = document.getElementById('btn-clear-journal-filters');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                calendarFilterDate = null;
                searchQuery = "";
                const searchInput = document.getElementById('journal-search');
                if (searchInput) searchInput.value = "";
                
                const calendarWidget = document.getElementById('journal-calendar-widget');
                if (calendarWidget && !calendarWidget.classList.contains('hidden')) {
                    renderCalendarWidget();
                }
                renderJournalHistory();
            });
        }
        return;
    }

    container.innerHTML = journals.map(entry => {
        const d = new Date(entry.date);
        const dateString = d.toLocaleDateString('en-US', { 
            weekday: 'short',
            month: 'short', 
            day: 'numeric',
            year: 'numeric'
        });
        const timeString = d.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });

        return `
            <div class="history-card" style="margin-bottom:12px; padding:16px; background: rgba(255,255,255,0.015); border: 1px solid var(--glass-border); border-radius: var(--border-radius-md);">
                <div class="history-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span class="history-date" style="font-family: var(--font-heading); font-size: 0.82rem; font-weight: 600; color: var(--text-secondary);">${dateString} <span style="color:var(--text-muted);font-weight:400;margin-left:4px;">at ${timeString}</span></span>
                    <span class="history-mood-badge" title="Mood Rating: ${entry.mood}/5" style="font-size:1.1rem;">${MOOD_EMOJIS[entry.mood] || "🙂"}</span>
                </div>
                ${entry.gratitude ? `
                    <div class="history-gratitude" style="font-size:0.85rem; color:var(--color-accent); font-style:italic; margin-bottom:12px; border-left: 2px solid rgba(245,158,11,0.25); padding-left:10px; line-height:1.5;">
                        <span style="font-weight:600; text-transform:uppercase; font-size:0.7rem; display:block; margin-bottom:2px; letter-spacing:0.5px;">🙏 Gratitude Reflections</span>
                        ${escapeHtml(entry.gratitude).replace(/\n/g, '<br>')}
                    </div>
                ` : ''}
                <div class="history-text" style="font-size:0.88rem; color:var(--text-primary); line-height:1.6; word-break:break-word;">
                    ${sanitizeHtml(entry.text)}
                </div>
                ${entry.prompt ? `<span class="history-prompt-tag" style="font-size:0.72rem; color:var(--color-purple); font-style:italic; margin-top:12px; display:block; border-top:1px solid rgba(255,255,255,0.03); padding-top:8px;">Prompt: ${escapeHtml(entry.prompt)}</span>` : ''}
            </div>
        `;
    }).join('');
}

function escapeHtml(text) {
    if (!text) return "";
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}

// Simple HTML sanitizer to allow basic editor tags while avoiding XSS injections
function sanitizeHtml(html) {
    if (!html) return "";
    const temp = document.createElement('div');
    temp.innerHTML = html;
    
    // Remote script elements to prevent XSS
    const scripts = temp.getElementsByTagName('script');
    for (let i = scripts.length - 1; i >= 0; i--) {
        scripts[i].parentNode.removeChild(scripts[i]);
    }
    
    // Return sanitized HTML
    return temp.innerHTML;
}

function analyzeSentiment(text) {
    const lower = text.toLowerCase();
    let score = 0;
    
    // Sentiment word lists
    const positive = ["happy", "glad", "blessed", "joy", "peace", "great", "excellent", "alhamdulillah", "wonderful", "flourishing", "love", "smile", "excited", "good", "succeed", "thankful", "grateful"];
    const negative = ["stressed", "anxious", "worry", "tired", "sad", "down", "restless", "angry", "bad", "sick", "pain", "fatigue", "fear", "struggle", "grief", "hard", "difficult"];
    
    positive.forEach(word => {
        const regex = new RegExp(`\\b${word}\\b`, 'g');
        const count = (lower.match(regex) || []).length;
        score += count;
    });
    
    negative.forEach(word => {
        const regex = new RegExp(`\\b${word}\\b`, 'g');
        const count = (lower.match(regex) || []).length;
        score -= count;
    });
    
    if (score > 1) return 5; // Flourishing
    if (score === 1) return 4; // Content
    if (score === 0) return 3; // Grateful (Neutral/Grateful default)
    if (score === -1) return 2; // Neutral
    return 1; // Restless
}
