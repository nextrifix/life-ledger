// Life Ledger Habits View Module
import { stateManager } from './state.js';

// Format Date as "YYYY-MM-DD" local timezone safe
function formatDateKey(date) {
    const y = date.getFullYear();
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Calculate current streak
function calculateStreak(history) {
    let streak = 0;
    const today = new Date();
    today.setHours(0,0,0,0);
    
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const todayKey = formatDateKey(today);
    const yesterdayKey = formatDateKey(yesterday);

    let startPoint;
    if (history[todayKey]) {
        startPoint = today;
    } else if (history[yesterdayKey]) {
        startPoint = yesterday;
    } else {
        return 0; // Break in streak starting from yesterday
    }

    const cursor = new Date(startPoint);
    while (true) {
        const key = formatDateKey(cursor);
        if (history[key]) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        } else {
            break;
        }
    }

    return streak;
}

// Calculate weekly and monthly habit scores
function updateHabitStatistics(habits) {
    const weeklyProgressBar = document.getElementById('habit-weekly-progress');
    const weeklyPctLabel = document.getElementById('habit-weekly-pct');
    const monthlyProgressBar = document.getElementById('habit-monthly-progress');
    const monthlyPctLabel = document.getElementById('habit-monthly-pct');

    if (!habits || habits.length === 0) {
        if (weeklyProgressBar) weeklyProgressBar.style.width = '0%';
        if (weeklyPctLabel) weeklyPctLabel.textContent = '0%';
        if (monthlyProgressBar) monthlyProgressBar.style.width = '0%';
        if (monthlyPctLabel) monthlyPctLabel.textContent = '0%';
        return;
    }

    const now = new Date();
    
    // Last 7 days keys
    const last7Keys = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        last7Keys.push(formatDateKey(d));
    }

    // Last 30 days keys
    const last30Keys = [];
    for (let i = 0; i < 30; i++) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        last30Keys.push(formatDateKey(d));
    }

    let weeklyCompletions = 0;
    let monthlyCompletions = 0;

    habits.forEach(h => {
        const history = h.history || {};
        last7Keys.forEach(k => {
            if (history[k]) weeklyCompletions++;
        });
        last30Keys.forEach(k => {
            if (history[k]) monthlyCompletions++;
        });
    });

    const totalWeeklyPossible = habits.length * 7;
    const totalMonthlyPossible = habits.length * 30;

    const weeklyPct = Math.round((weeklyCompletions / totalWeeklyPossible) * 100) || 0;
    const monthlyPct = Math.round((monthlyCompletions / totalMonthlyPossible) * 100) || 0;

    if (weeklyProgressBar) weeklyProgressBar.style.width = `${weeklyPct}%`;
    if (weeklyPctLabel) weeklyPctLabel.textContent = `${weeklyPct}%`;
    if (monthlyProgressBar) monthlyProgressBar.style.width = `${monthlyPct}%`;
    if (monthlyPctLabel) monthlyPctLabel.textContent = `${monthlyPct}%`;
}

export function initHabits() {
    const btnAddHabit = document.getElementById('btn-add-habit');
    const habitModal = document.getElementById('habit-modal');
    const habitForm = document.getElementById('habit-modal-form');
    const btnCloseModal = document.getElementById('btn-close-habit-modal');
    const btnCancelModal = document.getElementById('btn-cancel-habit-modal');

    if (btnAddHabit && habitModal) {
        btnAddHabit.addEventListener('click', () => {
            habitForm.reset();
            
            // Populate active goals dropdown
            const goalSelect = document.getElementById('habit-goal-id');
            if (goalSelect) {
                goalSelect.innerHTML = '<option value="">None - Independent Habit</option>';
                const activeGoals = (stateManager.state.goals || []).filter(g => !g.archived && !g.completed);
                activeGoals.forEach(g => {
                    goalSelect.innerHTML += `<option value="${g.id}">${escapeHtml(g.title)}</option>`;
                });
            }

            habitModal.classList.add('active');
        });
    }

    const closeModal = () => {
        if (habitModal) habitModal.classList.remove('active');
    };

    if (btnCloseModal) btnCloseModal.addEventListener('click', closeModal);
    if (btnCancelModal) btnCancelModal.addEventListener('click', closeModal);

    if (habitForm) {
        habitForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('habit-name').value;
            const category = document.getElementById('habit-category').value;
            const reminderTime = document.getElementById('habit-reminder-time').value;
            const goalId = document.getElementById('habit-goal-id') ? document.getElementById('habit-goal-id').value : '';
            
            if (name.trim()) {
                const submitBtn = habitForm.querySelector('button[type="submit"]');
                const originalText = submitBtn.innerHTML;
                submitBtn.disabled = true;
                submitBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid rgba(255,255,255,0.3); border-radius:50%; border-top-color:#fff; animation: spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> Saving...`;

                await stateManager.addHabit({
                    name: name.trim(),
                    category,
                    reminderTime,
                    goalId: goalId || null
                });

                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
                closeModal();
                renderHabits();
            }
        });
    }

    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'habits') {
            renderHabits();
        }
    });

    renderHabits();
}

export function renderHabits() {
    const container = document.getElementById('habits-list-container');
    if (!container) return;

    const state = stateManager.state;
    const habits = state.habits || [];

    // Update progress stats panels
    updateHabitStatistics(habits);

    if (habits.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                    </svg>
                </div>
                <h4 class="empty-title">No Habits Created</h4>
                <p class="empty-desc">Form micro-habits to build discipline. Start by defining a daily intention.</p>
                <button class="btn btn-secondary" onclick="document.getElementById('btn-add-habit').click()">
                    Define Habit
                </button>
            </div>
        `;
        return;
    }

    // Get the last 7 days of dates (starting with today at index 6)
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        d.setHours(0,0,0,0);
        last7Days.push(d);
    }

    let html = '';
    habits.forEach(habit => {
        const history = habit.history || {};
        const streak = calculateStreak(history);
        
        let daysHtml = '';
        last7Days.forEach(day => {
            const dateStr = formatDateKey(day);
            const isCompleted = !!history[dateStr];
            
            // Format single day letter (M, T, W...)
            const dayLabel = day.toLocaleDateString('en-US', { weekday: 'narrow' });
            const dayTitle = day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

            daysHtml += `
                <div class="habit-day-col">
                    <span class="habit-day-lbl" title="${dayTitle}">${dayLabel}</span>
                    <button class="habit-toggle-btn ${isCompleted ? 'completed' : ''}" 
                            data-id="${habit.id}" 
                            data-date="${dateStr}" 
                            title="Toggle ${escapeHtml(habit.name)} for ${dayTitle}">
                        ${isCompleted ? `
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="20 6 9 17 4 12"/>
                            </svg>
                        ` : ''}
                    </button>
                </div>
            `;
        });

        // Translate categories to nice display labels
        const categoryLabels = {
            health: "Health",
            mind: "Mind",
            spiritual: "Spiritual",
            work: "Work",
            social: "Social"
        };
        const categoryClass = habit.category || 'health';
        const categoryLabel = categoryLabels[categoryClass] || 'Health';

        let goalBadgeHtml = '';
        if (habit.goalId) {
            const linkedGoal = (state.goals || []).find(g => g.id === habit.goalId);
            if (linkedGoal) {
                goalBadgeHtml = `<span class="goal-cat-badge ${linkedGoal.category}" style="font-size:0.65rem; padding: 2px 6px; border-radius:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">🎯 Goal: ${escapeHtml(linkedGoal.title)}</span>`;
            }
        }

        html += `
            <div class="habit-row" data-id="${habit.id}">
                <div class="habit-info-col">
                    <div style="display:flex; align-items:center; flex-wrap:wrap; gap:8px;">
                        <span class="habit-name-text">${escapeHtml(habit.name)}</span>
                        <span class="goal-cat-badge ${categoryClass}" style="font-size:0.65rem; padding: 2px 6px; border-radius:4px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">${categoryLabel}</span>
                        ${goalBadgeHtml}
                        <span style="font-size:0.75rem; color:var(--text-muted); display:inline-flex; align-items:center; gap:2px;">⏰ ${habit.reminderTime || '08:00'}</span>
                    </div>
                    <div class="habit-streak-display" style="margin-top: 6px;">
                        <svg class="habit-streak-icon" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
                        <span>Streak: <strong>${streak} days</strong></span>
                    </div>
                </div>
                
                <div class="habit-grid-days">
                    ${daysHtml}
                </div>
                
                <button class="habit-delete-btn" data-id="${habit.id}" title="Delete Habit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
            </div>
        `;
    });

    container.innerHTML = html;

    // Attach listeners
    container.querySelectorAll('.habit-toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const date = btn.getAttribute('data-date');
            
            // Simple visual feedback trigger
            btn.style.transform = 'scale(0.85)';
            setTimeout(() => {
                btn.style.transform = 'none';
            }, 100);

            stateManager.toggleHabitDay(id, date);
            renderHabits();
        });
    });

    container.querySelectorAll('.habit-delete-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            if (confirm("Are you sure you want to delete this habit?")) {
                stateManager.deleteHabit(id);
                renderHabits();
            }
        });
    });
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
