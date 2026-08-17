// Life Ledger Goals View Module
import { stateManager } from './state.js';

let activeFilter = 'all';

function addMilestoneRow(title = '', targetDate = '', completed = false) {
    const list = document.getElementById('journey-milestones-list');
    if (!list) return;

    const rowId = 'milestone_row_' + Math.random().toString(36).substring(2, 8);
    const row = document.createElement('div');
    row.id = rowId;
    row.className = 'milestone-row-input';
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.alignItems = 'center';
    row.style.marginBottom = '6px';

    row.innerHTML = `
        <input type="text" class="form-input milestone-title-input" value="${escapeHtml(title)}" placeholder="Milestone Title" style="flex: 2; padding: 6px; font-size: 0.8rem;" required>
        <input type="date" class="form-input milestone-date-input" value="${targetDate}" style="flex: 1.5; padding: 6px; font-size: 0.8rem;" required>
        <input type="checkbox" class="milestone-completed-checkbox" ${completed ? 'checked' : ''} style="width: 16px; height: 16px; cursor: pointer;" title="Completed?">
        <button type="button" class="btn btn-secondary delete-milestone-row-btn" style="padding: 4px 8px; color: var(--color-rose); background:none; border:none; font-size:1.2rem; cursor:pointer;" title="Remove">×</button>
    `;

    row.querySelector('.delete-milestone-row-btn').addEventListener('click', () => {
        row.remove();
    });

    list.appendChild(row);
}

export function initGoals() {
    const btnAddGoal = document.getElementById('btn-add-goal');
    const goalModal = document.getElementById('goal-modal');
    const goalForm = document.getElementById('goal-form');
    const btnCloseModal = document.getElementById('btn-close-goal-modal');
    const btnCancelModal = document.getElementById('btn-cancel-goal-modal');
    const progressSlider = document.getElementById('goal-progress');
    const progressLabel = document.getElementById('goal-progress-val');
    const isJourneyCheckbox = document.getElementById('goal-is-journey');
    const journeyFieldsContainer = document.getElementById('journey-fields-container');
    const btnAddMilestone = document.getElementById('btn-journey-add-milestone');
    const milestonesList = document.getElementById('journey-milestones-list');

    // Toggle Journey fields container
    if (isJourneyCheckbox && journeyFieldsContainer) {
        isJourneyCheckbox.addEventListener('change', () => {
            journeyFieldsContainer.style.display = isJourneyCheckbox.checked ? 'flex' : 'none';
        });
    }

    // Add Milestone Row
    if (btnAddMilestone && milestonesList) {
        btnAddMilestone.addEventListener('click', () => {
            addMilestoneRow();
        });
    }

    // Add Goal Button opens modal
    if (btnAddGoal && goalModal) {
        btnAddGoal.addEventListener('click', () => {
            document.getElementById('goal-modal-title').textContent = "Define a Life Goal";
            document.getElementById('goal-id-input').value = "";
            goalForm.reset();
            if (progressLabel) progressLabel.textContent = "0%";
            if (isJourneyCheckbox) isJourneyCheckbox.checked = false;
            if (journeyFieldsContainer) journeyFieldsContainer.style.display = 'none';
            if (milestonesList) milestonesList.innerHTML = '';
            
            // Pre-fill target date to 1 year from now
            const oneYearFromNow = new Date();
            oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);
            document.getElementById('goal-target-date').value = oneYearFromNow.toISOString().split('T')[0];
            
            // Pre-fill journey start date to today
            const journeyStartInput = document.getElementById('journey-start-date');
            if (journeyStartInput) {
                journeyStartInput.value = new Date().toISOString().split('T')[0];
            }

            goalModal.classList.add('active');
        });
    }

    // Modal close controls
    const closeModal = () => {
        if (goalModal) goalModal.classList.remove('active');
    };

    if (btnCloseModal) btnCloseModal.addEventListener('click', closeModal);
    if (btnCancelModal) btnCancelModal.addEventListener('click', closeModal);

    // Sync progress slider text
    if (progressSlider && progressLabel) {
        progressSlider.addEventListener('input', (e) => {
            progressLabel.textContent = `${e.target.value}%`;
        });
    }

    // Goal Form Submit (Save / Edit)
    if (goalForm) {
        goalForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('goal-id-input').value;
            const isJourney = isJourneyCheckbox ? isJourneyCheckbox.checked : false;

            let journeyData = {};
            if (isJourney) {
                // Collect milestones from input rows
                const milestoneRows = document.querySelectorAll('#journey-milestones-list .milestone-row-input');
                const milestones = Array.from(milestoneRows).map(row => {
                    const mTitle = row.querySelector('.milestone-title-input').value.trim();
                    const mDate = row.querySelector('.milestone-date-input').value;
                    const mCompleted = row.querySelector('.milestone-completed-checkbox').checked;
                    return {
                        id: 'm_' + Math.random().toString(36).substring(2, 8),
                        title: mTitle,
                        targetDate: mDate,
                        completed: mCompleted
                    };
                });

                journeyData = {
                    isJourney: true,
                    startDate: document.getElementById('journey-start-date').value || new Date().toISOString().split('T')[0],
                    delay: parseInt(document.getElementById('journey-delay').value) || 0,
                    duration: parseInt(document.getElementById('journey-duration').value) || 30,
                    durationUnit: document.getElementById('journey-duration-unit').value,
                    reviewSchedule: document.getElementById('journey-review-schedule').value,
                    notificationsEnabled: document.getElementById('journey-notifications').checked,
                    milestones: milestones
                };
            } else {
                journeyData = {
                    isJourney: false
                };
            }

            const goalData = {
                title: document.getElementById('goal-title').value,
                description: document.getElementById('goal-desc').value,
                category: document.getElementById('goal-category').value,
                priority: document.getElementById('goal-priority').value,
                targetDate: document.getElementById('goal-target-date').value,
                progress: parseInt(progressSlider.value),
                ...journeyData
            };

            const submitBtn = goalForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid rgba(255,255,255,0.3); border-radius:50%; border-top-color:#fff; animation: spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> Saving...`;

            if (id) {
                await stateManager.updateGoal(id, goalData);
            } else {
                await stateManager.addGoal(goalData);
            }

            submitBtn.disabled = false;
            submitBtn.innerHTML = originalText;
            closeModal();
            renderGoals();
        });
    }

    // Setup filter tabs
    const filterTabs = document.querySelectorAll('.filter-tab');
    filterTabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            activeFilter = tab.getAttribute('data-filter');
            renderGoals();
        });
    });

    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'goals') {
            renderGoals();
        }
    });

    renderGoals();
}

export function renderGoals() {
    const container = document.getElementById('goals-list-container');
    if (!container) return;

    const state = stateManager.state;
    let filteredGoals = state.goals;

    // Apply active filter
    if (activeFilter === 'archived') {
        filteredGoals = state.goals.filter(g => g.archived === true);
    } else {
        filteredGoals = state.goals.filter(g => g.archived !== true);
        if (activeFilter !== 'all') {
            filteredGoals = filteredGoals.filter(g => g.category === activeFilter);
        }
    }

    // Handle empty state
    if (filteredGoals.length === 0) {
        container.innerHTML = `
            <div class="empty-state glass-panel">
                <div class="empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>
                    </svg>
                </div>
                <h4 class="empty-title">No Goals Defined</h4>
                <p class="empty-desc">${activeFilter === 'all' ? 'You have not set any life goals yet. Start with one that makes your days count.' : `You have no goals in the ${activeFilter} category.`}</p>
                <button class="btn btn-secondary" onclick="document.getElementById('btn-add-goal').click()">
                    Define Goal
                </button>
            </div>
        `;
        return;
    }

    // Sort goals: Waiting/Active first, then by target date
    filteredGoals.sort((a, b) => {
        const aVal = a.journeyStatus === 'Completed' || a.completed ? 1 : 0;
        const bVal = b.journeyStatus === 'Completed' || b.completed ? 1 : 0;
        if (aVal !== bVal) return aVal - bVal;
        return new Date(a.targetDate) - new Date(b.targetDate);
    });

    container.innerHTML = filteredGoals.map(goal => {
        const deadline = new Date(goal.targetDate);
        const dateStr = deadline.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const linkedHabits = (state.habits || []).filter(h => h.goalId === goal.id);
        
        let statusBadgeHtml = '';
        let countdownLabel = goal.liveRemainingText || '';
        
        if (goal.isJourney) {
            const statusColors = {
                Planned: 'background: rgba(59, 130, 246, 0.1); color: var(--color-blue);',
                Waiting: 'background: rgba(245, 158, 11, 0.1); color: var(--color-gold);',
                Active: 'background: rgba(16, 185, 129, 0.1); color: var(--color-emerald);',
                Paused: 'background: rgba(139, 92, 246, 0.1); color: var(--color-purple);',
                Completed: 'background: rgba(16, 185, 129, 0.15); color: var(--color-emerald); font-weight: bold;',
                Archived: 'background: rgba(255,255,255,0.05); color: var(--text-muted);'
            };
            const style = statusColors[goal.journeyStatus] || 'background: rgba(255,255,255,0.05); color: var(--text-muted);';
            statusBadgeHtml = `<span class="goal-cat-badge" style="margin-left: 6px; text-transform: capitalize; ${style}">${goal.journeyStatus}</span>`;
        }

        let milestonesHtml = '';
        if (goal.isJourney && goal.milestones && goal.milestones.length > 0) {
            milestonesHtml = `
            <div class="goal-milestones-section" style="margin-top: 12px; border-top: 1px dashed var(--glass-border); padding-top: 8px;">
                <span style="font-size: 0.68rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">Milestones</span>
                <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 6px;">
                    ${goal.milestones.map((m, index) => {
                        const mDeadline = new Date(m.targetDate);
                        const mDiffMs = mDeadline - new Date();
                        const mDiffDays = Math.ceil(mDiffMs / (1000 * 60 * 60 * 24));
                        let mCountdownText = "";
                        if (m.completed) {
                            mCountdownText = "Done";
                        } else if (mDiffDays < 0) {
                            mCountdownText = `Overdue ${Math.abs(mDiffDays)}d`;
                        } else if (mDiffDays === 0) {
                            mCountdownText = "Today";
                        } else {
                            mCountdownText = `${mDiffDays}d left`;
                        }
                        return `
                        <div style="display: flex; align-items: center; justify-content: space-between; font-size: 0.72rem;">
                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; color: ${m.completed ? 'var(--text-muted)' : 'var(--text-secondary)'}; text-decoration: ${m.completed ? 'line-through' : 'none'}; margin: 0;">
                                <input type="checkbox" class="goal-card-milestone-check" data-goal-id="${goal.id}" data-m-index="${index}" ${m.completed ? 'checked' : ''} style="width: 12px; height: 12px; cursor: pointer;">
                                <span>${escapeHtml(m.title)}</span>
                            </label>
                            <span style="color: ${m.completed ? 'var(--color-emerald)' : 'var(--color-orange)'}; font-weight: 600; font-size: 0.68rem;">${mCountdownText}</span>
                        </div>
                        `;
                    }).join('')}
                </div>
            </div>
            `;
        }

        return `
            <div class="card goal-card glass-panel ${goal.completed || goal.journeyStatus === 'Completed' ? 'completed' : ''}" data-id="${goal.id}">
                <div class="goal-header" style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                    <div style="display: flex; align-items: center;">
                        <span class="goal-cat-badge ${goal.category}">${goal.category}</span>
                        ${statusBadgeHtml}
                    </div>
                    <div class="goal-actions-flex" style="display:flex; gap:8px;">
                        <button class="goal-action-btn toggle-complete-btn" data-id="${goal.id}" title="${goal.completed ? 'Mark Active' : 'Mark Complete'}">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;color:${goal.completed ? 'var(--color-emerald)' : 'var(--text-muted)'};"><polyline points="20 6 9 17 4 12"/></svg>
                        </button>
                        <button class="goal-action-btn archive-goal-btn" data-id="${goal.id}" title="${goal.archived ? 'Unarchive' : 'Archive'}">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;color:${goal.archived ? 'var(--color-accent)' : 'var(--text-muted)'};"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
                        </button>
                        <button class="goal-action-btn edit-goal-btn" data-id="${goal.id}" title="Edit Journey">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="goal-action-btn delete-goal-btn delete" data-id="${goal.id}" title="Delete Journey">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </div>
                <h4 class="goal-title-text" style="margin-top: 8px;">${escapeHtml(goal.title)}</h4>
                <p class="goal-desc-text">${escapeHtml(goal.description)}</p>
                
                <div class="goal-progress-section">
                    <div class="goal-progress-bar-wrap">
                        <div class="goal-progress-bar-fill" style="width: ${goal.progress}%"></div>
                    </div>
                    <div class="goal-progress-status-row">
                        <span>Progress</span>
                        <span>${goal.progress}%</span>
                    </div>
                    ${milestonesHtml}
                    ${linkedHabits.length > 0 ? `
                    <div class="goal-habits-list" style="margin-top: 10px; font-size: 0.75rem; color: var(--text-secondary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                        <span style="font-weight: 600;">Linked Habits:</span>
                        ${linkedHabits.map(lh => `<span style="background: rgba(255,255,255,0.05); padding: 2px 6px; border-radius: 4px;">${escapeHtml(lh.name)}</span>`).join('')}
                    </div>
                    ` : ''}
                </div>
                
                <div class="goal-footer" style="display: flex; align-items: center; gap: 6px; margin-top: 12px; font-size: 0.75rem; color: var(--text-muted);">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    <span>Target: ${dateStr} (${countdownLabel})</span>
                </div>
            </div>
        `;
    }).join('');

    // Attach list action listeners
    container.querySelectorAll('.toggle-complete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            const goal = stateManager.state.goals.find(g => g.id === id);
            if (goal) {
                stateManager.updateGoal(id, { progress: goal.completed ? 0 : 100 });
                renderGoals();
            }
        });
    });

    container.querySelectorAll('.archive-goal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            const goal = stateManager.state.goals.find(g => g.id === id);
            if (goal) {
                stateManager.updateGoal(id, { archived: !goal.archived });
                renderGoals();
            }
        });
    });

    container.querySelectorAll('.edit-goal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            editGoal(id);
        });
    });

    container.querySelectorAll('.delete-goal-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            if (confirm("Are you sure you want to delete this journey/goal?")) {
                stateManager.deleteGoal(id);
                renderGoals();
            }
        });
    });

    // Milestone Checkboxes in Card
    container.querySelectorAll('.goal-card-milestone-check').forEach(chk => {
        chk.addEventListener('change', (e) => {
            const goalId = chk.getAttribute('data-goal-id');
            const mIndex = parseInt(chk.getAttribute('data-m-index'));
            const goal = stateManager.state.goals.find(g => g.id === goalId);
            if (goal && goal.milestones) {
                const milestones = [...goal.milestones];
                milestones[mIndex] = {
                    ...milestones[mIndex],
                    completed: chk.checked
                };
                
                // Recalculate progress based on milestones
                const completedCount = milestones.filter(m => m.completed).length;
                const progress = Math.round((completedCount / milestones.length) * 100);
                
                stateManager.updateGoal(goalId, { milestones, progress });
                renderGoals();
            }
        });
    });
}

function editGoal(id) {
    const goal = stateManager.state.goals.find(g => g.id === id);
    if (!goal) return;

    document.getElementById('goal-modal-title').textContent = "Modify Goal/Journey";
    document.getElementById('goal-id-input').value = goal.id;
    document.getElementById('goal-title').value = goal.title;
    document.getElementById('goal-desc').value = goal.description;
    document.getElementById('goal-category').value = goal.category;
    document.getElementById('goal-priority').value = goal.priority;
    document.getElementById('goal-target-date').value = goal.targetDate;
    
    const slider = document.getElementById('goal-progress');
    const label = document.getElementById('goal-progress-val');
    slider.value = goal.progress;
    label.textContent = `${goal.progress}%`;

    const isJourneyCheckbox = document.getElementById('goal-is-journey');
    const container = document.getElementById('journey-fields-container');
    const list = document.getElementById('journey-milestones-list');
    list.innerHTML = '';

    if (goal.isJourney) {
        isJourneyCheckbox.checked = true;
        container.style.display = 'flex';
        document.getElementById('journey-start-date').value = goal.startDate || '';
        document.getElementById('journey-delay').value = goal.delay || 0;
        document.getElementById('journey-duration').value = goal.duration || '';
        document.getElementById('journey-duration-unit').value = goal.durationUnit || 'days';
        document.getElementById('journey-review-schedule').value = goal.reviewSchedule || 'daily';
        document.getElementById('journey-notifications').checked = goal.notificationsEnabled !== false;

        // Render milestones
        if (goal.milestones && goal.milestones.length > 0) {
            goal.milestones.forEach(m => {
                addMilestoneRow(m.title, m.targetDate, m.completed);
            });
        }
    } else {
        isJourneyCheckbox.checked = false;
        container.style.display = 'none';
        
        // Fill defaults
        document.getElementById('journey-start-date').value = new Date().toISOString().split('T')[0];
        document.getElementById('journey-delay').value = 0;
        document.getElementById('journey-duration').value = '';
        document.getElementById('journey-duration-unit').value = 'days';
        document.getElementById('journey-review-schedule').value = 'daily';
        document.getElementById('journey-notifications').checked = true;
    }

    document.getElementById('goal-modal').classList.add('active');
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
