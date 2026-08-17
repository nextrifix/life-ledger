// Life Ledger Dashboard View Engine
import { stateManager } from './state.js';
import { lifeGraphEngine } from './lifeGraph.js';

let timerInterval = null;
let timerMode = 'remaining'; // 'remaining' or 'lived'

// Helper: Calculate precision date difference
// Walks the calendar to compute exact difference in Years, Months, Days, Hours, Minutes, Seconds
function calculateCalendarDiff(start, end) {
    if (start > end) {
        return { years: 0, months: 0, days: 0, hours: 0, minutes: 0, seconds: 0, totalDays: 0 };
    }

    const totalMs = end - start;
    const totalDays = Math.floor(totalMs / (1000 * 60 * 60 * 24));

    let years = 0;
    let months = 0;
    
    // Add years
    let cursor = new Date(start);
    while (true) {
        let nextYear = new Date(cursor);
        nextYear.setFullYear(cursor.getFullYear() + 1);
        if (nextYear > end) break;
        cursor = nextYear;
        years++;
    }

    // Add months
    while (true) {
        let nextMonth = new Date(cursor);
        nextMonth.setMonth(cursor.getMonth() + 1);
        if (nextMonth > end) break;
        cursor = nextMonth;
        months++;
    }

    // Breakdown remaining milliseconds
    const remainingMs = end - cursor;
    const days = Math.floor(remainingMs / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remainingMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);

    return { years, months, days, hours, minutes, seconds, totalDays };
}

// Format number to double digit string
function f2(num) {
    return num.toString().padStart(2, '0');
}

export function initDashboard() {
    const toggleTimerBtn = document.getElementById('toggle-timer-btn');
    if (toggleTimerBtn) {
        toggleTimerBtn.addEventListener('click', () => {
            timerMode = timerMode === 'remaining' ? 'lived' : 'remaining';
            const titleEl = document.getElementById('countdown-title');
            if (titleEl) {
                titleEl.textContent = timerMode === 'remaining' ? 'Time Remaining' : 'Time Lived';
            }
            updateDashboard();
        });
    }

    // Subscribe to state changes for instant command center updates (only when dashboard is active)
    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'dashboard') {
            updateDashboard();
        }
    });

    // Start tick loop (only run updates if dashboard is active)
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'dashboard') {
            updateDashboard();
        }
    }, 1000);
    
    const initialHash = window.location.hash.replace('#', '') || 'dashboard';
    if (initialHash === 'dashboard') {
        updateDashboard();
    }
}

export function destroyDashboard() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

export function updateDashboard() {
    const state = stateManager.state;
    if (!state.user.onboardingCompleted) return;

    const birth = new Date(state.user.birthdate);
    const now = new Date();

    // Calculate Health Expectancy dynamic adjustment (up to +/- 2 years)
    const journal = state.journal || [];
    let healthDelta = 0;
    const healthLogs = journal.filter(j => j.health);
    const recentHealth = healthLogs.slice(0, 15);
    recentHealth.forEach(h => {
        const m = h.health;
        if (m.sleep) {
            if (m.sleep >= 7 && m.sleep <= 9) healthDelta += 0.05;
            else if (m.sleep < 6) healthDelta -= 0.05;
        }
        if (m.exercise) {
            if (m.exercise >= 30) healthDelta += 0.05;
            else if (m.exercise < 15) healthDelta -= 0.02;
        }
        if (m.stress) {
            if (m.stress === 'low') healthDelta += 0.02;
            else if (m.stress === 'high') healthDelta -= 0.05;
        }
        if (m.nutrition) {
            if (m.nutrition === 'excellent') healthDelta += 0.03;
            else if (m.nutrition === 'poor') healthDelta -= 0.05;
        }
    });
    healthDelta = Math.max(-2, Math.min(2, healthDelta));
    const lifeExpectancyYears = (state.user.lifeExpectancy || 73.0) + healthDelta;

    // Calculate end date: birthdate + expectancy
    const end = new Date(birth);
    // Add years and fractional years
    const wholeYears = Math.floor(lifeExpectancyYears);
    const fractionalYears = lifeExpectancyYears - wholeYears;
    end.setFullYear(birth.getFullYear() + wholeYears);
    end.setTime(end.getTime() + Math.round(fractionalYears * 365.2425 * 24 * 3600 * 1000));

    // General math variables
    const elapsedMs = now - birth;
    const totalLifespanMs = end - birth;
    const remainingMs = Math.max(0, end - now);

    // Percentage calculations
    const percentUsed = Math.min(100, Math.max(0, (elapsedMs / totalLifespanMs) * 100));
    const percentRemaining = Math.max(0, 100 - percentUsed);

    // Dynamic timer difference calculations
    let timerDiff;
    if (timerMode === 'remaining') {
        timerDiff = calculateCalendarDiff(now, end);
    } else {
        timerDiff = calculateCalendarDiff(birth, now);
    }

    // --- 1. Render Progress Circle ---
    const pctText = document.getElementById('dashboard-progress-pct');
    const statsLived = document.getElementById('stats-lived-pct');
    const statsRemaining = document.getElementById('stats-remaining-pct');
    const ringCircle = document.getElementById('dashboard-progress-ring');

    if (pctText) pctText.textContent = `${percentUsed.toFixed(1)}%`;
    if (statsLived) statsLived.textContent = `${Math.floor(percentUsed)}%`;
    if (statsRemaining) statsRemaining.textContent = `${Math.ceil(percentRemaining)}%`;

    if (ringCircle) {
        const radius = 90;
        const circumference = 2 * Math.PI * radius; // ~565.48
        const offset = circumference - (percentUsed / 100) * circumference;
        ringCircle.style.strokeDasharray = `${circumference}`;
        ringCircle.style.strokeDashoffset = `${offset}`;
    }

    // --- 2. Render Countdown Timer ---
    const yrsEl = document.getElementById('timer-years');
    const mthsEl = document.getElementById('timer-months');
    const daysEl = document.getElementById('timer-days');
    const hrsEl = document.getElementById('timer-hours');
    const minsEl = document.getElementById('timer-mins');
    const secsEl = document.getElementById('timer-secs');

    if (yrsEl) yrsEl.textContent = f2(timerDiff.years);
    if (mthsEl) mthsEl.textContent = f2(timerDiff.months);
    if (daysEl) daysEl.textContent = f2(timerDiff.days);
    if (hrsEl) hrsEl.textContent = f2(timerDiff.hours);
    if (minsEl) minsEl.textContent = f2(timerDiff.minutes);
    if (secsEl) secsEl.textContent = f2(timerDiff.seconds);

    // Render countdown analytics
    renderCountdownAnalytics(state);

    // --- 3. Render Metric Cards ---
    const livedDiff = calculateCalendarDiff(birth, now);
    const remainingDiff = calculateCalendarDiff(now, end);
    const totalRemainingDays = Math.max(0, Math.floor(remainingMs / (1000 * 60 * 60 * 24)));

    const daysLivedEl = document.getElementById('metric-days-lived');
    const daysRemainingEl = document.getElementById('metric-days-remaining');
    const weekendsRemainingEl = document.getElementById('metric-weekends-remaining');
    const sleepYearsEl = document.getElementById('metric-sleep-years');

    if (daysLivedEl) daysLivedEl.textContent = livedDiff.totalDays.toLocaleString();
    if (daysRemainingEl) daysRemainingEl.textContent = totalRemainingDays.toLocaleString();
    
    // Weekends left: roughly remaining weeks
    const weeksRemaining = Math.floor(totalRemainingDays / 7);
    if (weekendsRemainingEl) weekendsRemainingEl.textContent = weeksRemaining.toLocaleString();
    
    // Sleep expectancy: 1/3 of remaining years
    const sleepYears = (remainingDiff.years + remainingDiff.months / 12 + remainingDiff.days / 365) / 3;
    if (sleepYearsEl) sleepYearsEl.textContent = `${sleepYears.toFixed(1)}y`;

    // --- 4. Render Islamic Milestones ---
    const fridaysRemainingEl = document.getElementById('metric-fridays-remaining');
    const ramadansRemainingEl = document.getElementById('metric-ramadans-remaining');
    const islamicCards = document.querySelectorAll('.islamic-milestone');

    if (state.user.islamicMode) {
        islamicCards.forEach(c => c.classList.remove('hidden'));
        if (fridaysRemainingEl) fridaysRemainingEl.textContent = weeksRemaining.toLocaleString(); // 1 Friday per week
        
        // Ramadans remaining = floor of remaining years
        const ramadansRemaining = Math.max(0, Math.floor(remainingDiff.years + remainingDiff.months / 12));
        if (ramadansRemainingEl) ramadansRemainingEl.textContent = ramadansRemaining.toLocaleString();
        
        // Update Hijri Date display in sidebar
        const hijriEl = document.getElementById('user-hijri-date');
        if (hijriEl) {
            try {
                // Use Intl.DateTimeFormat with islamic calendar
                const formatter = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                });
                hijriEl.textContent = formatter.format(now);
            } catch (e) {
                hijriEl.textContent = "Enabled";
            }
        }
    } else {
        islamicCards.forEach(c => c.classList.add('hidden'));
        const hijriEl = document.getElementById('user-hijri-date');
        if (hijriEl) hijriEl.textContent = "";
    }

    // --- 5. Render Header Info ---
    const welcomeText = document.getElementById('welcome-text');
    const gregorianDateEl = document.getElementById('current-gregorian-date');
    const sidebarName = document.getElementById('user-display-name');
    const sidebarInitial = document.getElementById('user-avatar-initial');

    if (sidebarName) sidebarName.textContent = state.user.name || "Explorer";
    if (sidebarInitial) sidebarInitial.textContent = (state.user.name || "E").charAt(0).toUpperCase();

    if (welcomeText) {
        const greetingPrefix = state.user.islamicMode ? "Assalamu Alaikum" : "Welcome back";
        welcomeText.textContent = `${greetingPrefix}, ${state.user.name || "Explorer"}`;
    }

    if (gregorianDateEl) {
        const formatter = new Intl.DateTimeFormat('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        const dateStr = formatter.format(now);
        
        // Find if today's journal has been completed
        const todayStr = new Date().toISOString().split('T')[0];
        const journalCompletedToday = (state.journal || []).some(j => j.date.startsWith(todayStr));
        
        const statusText = journalCompletedToday ? '✓ Journal Logged' : '⚠ Journal Pending';
        const statusColor = journalCompletedToday ? 'var(--color-emerald)' : 'var(--color-accent)';
        
        gregorianDateEl.innerHTML = `${dateStr} • <span class="dashboard-journal-status" style="color:${statusColor}; font-weight:600; cursor:pointer;" title="Click to view journal">${statusText}</span>`;
        
        const statusSpan = gregorianDateEl.querySelector('.dashboard-journal-status');
        if (statusSpan) {
            statusSpan.addEventListener('click', () => {
                window.location.hash = 'journal';
            });
        }
    }

    // Render central intelligence layer (Life Graph, Priorities, and AI Micro-Insights)
    renderDashboardIntelligence();
    updateJourneyConsole();
}

function renderDashboardIntelligence() {
    const state = stateManager.state;
    const goals = state.goals || [];
    const habits = state.habits || [];
    const journal = state.journal || [];
    const calendar = state.calendar || [];
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    
    // Calculate active goals once
    const activeGoals = goals.filter(g => !g.archived && !g.completed);
    
    // --- 1. Today's Mission & Weekly Focus ---
    const missionEl = document.getElementById('db-today-mission');
    const weeklyFocusEl = document.getElementById('db-weekly-focus');
    
    let todayMission = "Reflect on your values in the Life Graph and create a new daily habit.";
    let incompleteHabits = habits.filter(h => {
        return !h.history || !h.history[todayStr];
    });
    
    if (incompleteHabits.length > 0) {
        const primaryHabit = incompleteHabits[0];
        todayMission = `Complete your daily habit: **${escapeHtml(primaryHabit.name)}** to maintain integrity and drive linked goals.`;
    } else {
        if (activeGoals.length > 0) {
            const topGoal = activeGoals.sort((a, b) => {
                const priorityWeight = { high: 3, medium: 2, low: 1 };
                return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
            })[0];
            todayMission = `Focus today on taking action toward: **${escapeHtml(topGoal.title)}** (${topGoal.progress}% completed).`;
        }
    }
    if (missionEl) missionEl.innerHTML = todayMission;
    
    // Weekly Core Focus: calculate dominant category among active goals/habits
    const categoryCounts = {};
    activeGoals.forEach(g => {
        categoryCounts[g.category] = (categoryCounts[g.category] || 0) + 2;
    });
    habits.forEach(h => {
        const cat = h.category || 'health';
        categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
    
    let dominantCategory = "learning";
    let maxCount = -1;
    Object.entries(categoryCounts).forEach(([cat, count]) => {
        if (count > maxCount) {
            maxCount = count;
            dominantCategory = cat;
        }
    });
    
    if (weeklyFocusEl) {
        weeklyFocusEl.textContent = dominantCategory.toUpperCase();
        weeklyFocusEl.className = `goal-cat-badge ${dominantCategory}`;
    }
    
    // --- 2. Life Balance Index & Productivity Trend ---
    const balanceScoreEl = document.getElementById('db-balance-score');
    const balanceFillEl = document.getElementById('db-balance-fill');
    const balanceDescEl = document.getElementById('db-balance-desc');
    
    // Calculate unique active categories out of 5 (spiritual, health, wealth, learning, social)
    const activeCategories = new Set();
    activeGoals.forEach(g => activeCategories.add(g.category));
    habits.forEach(h => activeCategories.add(h.category || 'health'));
    
    const uniqueCount = activeCategories.size;
    const balanceScore = Math.round((uniqueCount / 5) * 100);
    
    if (balanceScoreEl) balanceScoreEl.textContent = `${balanceScore}%`;
    if (balanceFillEl) balanceFillEl.style.width = `${balanceScore}%`;
    
    let balanceDesc = "Define habits or goals in underrepresented dimensions (Spiritual, Health, Wealth, Learning, Social) to achieve better alignment.";
    if (balanceScore === 100) {
        balanceDesc = "Excellent! You have active habits/goals across all 5 life dimensions. Maintain this holistic alignment.";
    } else if (balanceScore >= 60) {
        balanceDesc = "Good distribution. Consider adding a habit or goal to cover remaining life areas.";
    }
    if (balanceDescEl) balanceDescEl.textContent = balanceDesc;
    
    // Productivity Trend: 7-Day completion streak circles
    const trendContainer = document.getElementById('db-productivity-trend');
    if (trendContainer) {
        let trendHtml = '';
        const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
        
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(now.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const dayName = dayNames[d.getDay()];
            
            // Calculate completion rate of habits for dateStr
            const habitsCount = habits.length;
            const completedCount = habits.filter(h => h.history && h.history[dateStr]).length;
            const completionRate = habitsCount > 0 ? (completedCount / habitsCount) : 0;
            
            let color = 'rgba(255,255,255,0.05)';
            let title = `${dateStr}: No habits configured`;
            
            if (habitsCount > 0) {
                if (completionRate === 1) {
                    color = 'var(--color-gold)';
                    title = `${dateStr}: 100% completed (${completedCount}/${habitsCount})`;
                } else if (completionRate >= 0.5) {
                    color = 'var(--color-emerald)';
                    title = `${dateStr}: ${Math.round(completionRate*100)}% completed (${completedCount}/${habitsCount})`;
                } else {
                    color = 'rgba(239, 68, 68, 0.3)';
                    title = `${dateStr}: ${Math.round(completionRate*100)}% completed (${completedCount}/${habitsCount})`;
                }
            }
            
            trendHtml += `
                <div style="display:flex; flex-direction:column; align-items:center; gap:4px; flex:1;">
                    <div style="width:12px; height:12px; border-radius:50%; background:${color};" title="${title}"></div>
                    <span style="font-size:0.65rem; color:var(--text-muted); font-weight:600;">${dayName}</span>
                </div>
            `;
        }
        trendContainer.innerHTML = trendHtml;
    }
    
    // --- 3. Highest Priority Goal ---
    const highestGoalContent = document.getElementById('db-highest-goal-content');
    if (highestGoalContent) {
        const sortedGoals = activeGoals.sort((a, b) => {
            const priorityWeight = { high: 3, medium: 2, low: 1 };
            return (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        });
        
        if (sortedGoals.length === 0) {
            highestGoalContent.innerHTML = `
                <div class="empty-state" style="padding: 10px 0;">
                    <p class="empty-desc" style="font-size: 0.8rem; margin: 0;">Create a Life Goal in the Goals tab to designate your prime objective.</p>
                </div>
            `;
        } else {
            const goal = sortedGoals[0];
            const linked = habits.filter(h => h.goalId === goal.id);
            const habitsListHtml = linked.length > 0 
                ? `<div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
                     ${linked.map(lh => `<span style="font-size: 0.72rem; background: rgba(255,255,255,0.04); border: 1px solid var(--glass-border); padding: 2px 6px; border-radius: 4px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 4px;">🔄 ${escapeHtml(lh.name)}</span>`).join('')}
                   </div>`
                : `<p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px; margin-bottom: 0;">No linked habits. Add habits in Habit Tracker.</p>`;
                
            highestGoalContent.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <span style="font-family: var(--font-heading); font-size: 0.88rem; font-weight: 600; color: var(--text-primary);">${escapeHtml(goal.title)}</span>
                    <span class="goal-cat-badge ${goal.category}" style="font-size: 0.65rem; padding: 2px 6px; border-radius: 4px;">${goal.category}</span>
                </div>
                <div style="margin-top: 8px;">
                    <div style="height: 6px; background: rgba(255,255,255,0.05); border-radius: 3px; overflow: hidden; margin-bottom: 4px;">
                        <div style="width: ${goal.progress}%; height: 100%; background: linear-gradient(to right, var(--color-accent), var(--color-emerald));"></div>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 0.72rem; color: var(--text-muted);">
                        <span>Target: ${goal.targetDate || "No target date"}</span>
                        <span>${goal.progress}%</span>
                    </div>
                </div>
                <div style="margin-top: 8px; border-top: 1px dashed var(--glass-border); padding-top: 6px;">
                    <span style="font-size: 0.72rem; font-weight: 600; color: var(--text-muted); text-transform: uppercase;">Linked Habits:</span>
                    ${habitsListHtml}
                </div>
            `;
        }
    }
    
    // --- 4. Mood Trend & Journal Status ---
    const moodTrendEl = document.getElementById('db-mood-trend');
    const moodFillEl = document.getElementById('db-mood-fill');
    const moodDescEl = document.getElementById('db-mood-desc');
    const journalStatusEl = document.getElementById('db-journal-status');
    
    const recentLogs = journal.slice(0, 7);
    const sumMood = recentLogs.reduce((acc, curr) => acc + curr.mood, 0);
    const avgMood = recentLogs.length > 0 ? (sumMood / recentLogs.length) : 3;
    
    // Calculate direction (last 3 entries vs prior 4 entries)
    let trendDirection = "Stable →";
    if (recentLogs.length >= 3) {
        const last3 = recentLogs.slice(0, 3);
        const prior4 = recentLogs.slice(3);
        
        const avgLast3 = last3.reduce((a, b) => a + b.mood, 0) / last3.length;
        const avgPrior4 = prior4.length > 0 ? (prior4.reduce((a, b) => a + b.mood, 0) / prior4.length) : 3;
        
        if (avgLast3 > avgPrior4 + 0.2) {
            trendDirection = "Improving ↗";
        } else if (avgLast3 < avgPrior4 - 0.2) {
            trendDirection = "Declining ↘";
        }
    }
    
    const moodLabels = { 1: "Restless", 2: "Neutral", 3: "Grateful", 4: "Content", 5: "Flourishing" };
    const currentMoodText = moodLabels[Math.round(avgMood)] || "Grateful";
    
    if (moodTrendEl) moodTrendEl.textContent = `${currentMoodText} (${avgMood.toFixed(1)}) • ${trendDirection}`;
    if (moodFillEl) moodFillEl.style.width = `${(avgMood / 5) * 100}%`;
    
    let moodDesc = "Maintain consistency by logging your daily journal reflections.";
    if (avgMood >= 4.0) {
        moodDesc = "Excellent emotional momentum! Harness this positive energy to execute goals.";
    } else if (avgMood <= 2.0) {
        moodDesc = "Stressed state detected. Prioritize rest, sabr, and micro-habits today.";
    }
    if (moodDescEl) moodDescEl.textContent = moodDesc;
    
    // Journal Status check
    if (journalStatusEl) {
        const journalCompletedToday = journal.some(j => j.date.startsWith(todayStr));
        if (journalCompletedToday) {
            journalStatusEl.innerHTML = `<span style="color: var(--color-emerald); font-weight: 600;">✓ Reflection Complete</span><br><p style="font-size:0.75rem; color:var(--text-muted); margin-top:2px; margin-bottom:0;">You have successfully recorded your thoughts today. Keep it up!</p>`;
        } else {
            journalStatusEl.innerHTML = `<span style="color: var(--color-accent); font-weight: 600;">⚠ Reflection Pending</span><br><p style="font-size:0.75rem; color:var(--text-muted); margin-top:2px; margin-bottom:0;">No entry logged today. Spend 2 minutes writing your thoughts to unlock companion memories.</p>`;
        }
    }
    
    // --- 5. Upcoming Decisions & Calendar ---
    const decisionsContainer = document.getElementById('db-upcoming-decisions');
    if (decisionsContainer) {
        // Collect goal deadlines in the next 14 days, and calendar items
        const upcomingItems = [];
        const fourteenDaysFromNow = new Date();
        fourteenDaysFromNow.setDate(now.getDate() + 14);
        
        activeGoals.forEach(g => {
            if (g.targetDate) {
                const target = new Date(g.targetDate);
                if (target >= now && target <= fourteenDaysFromNow) {
                    upcomingItems.push({
                        title: `Goal Deadline: ${g.title}`,
                        dateStr: g.targetDate,
                        category: g.category,
                        type: 'goal'
                    });
                }
            }
        });
        
        calendar.forEach(c => {
            const target = new Date(c.date);
            if (target >= now && target <= fourteenDaysFromNow) {
                upcomingItems.push({
                    title: c.title,
                    dateStr: c.date,
                    category: c.category || 'general',
                    type: 'calendar'
                });
            }
        });
        
        // Sort items by date ascending
        upcomingItems.sort((a, b) => new Date(a.dateStr) - new Date(b.dateStr));
        
        if (upcomingItems.length === 0) {
            decisionsContainer.innerHTML = `
                <div class="empty-state" style="padding: 10px 0;">
                    <p class="empty-desc" style="font-size: 0.78rem; margin: 0;">No upcoming milestones or calendar tasks found.</p>
                </div>
            `;
        } else {
            decisionsContainer.innerHTML = upcomingItems.map(item => `
                <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.015); border:1px solid var(--glass-border); padding:8px 12px; border-radius:6px;">
                    <div style="display:flex; flex-direction:column;">
                        <span style="font-size:0.8rem; font-weight:600; color:var(--text-primary);">${escapeHtml(item.title)}</span>
                        <span style="font-size:0.72rem; color:var(--text-muted);">${item.dateStr}</span>
                    </div>
                    <span class="goal-cat-badge ${item.category}" style="font-size:0.6rem; padding:1px 5px;">${item.category}</span>
                </div>
            `).join('');
        }
    }
    
    // --- 6. AI Companion Advice (Micro-Insights) ---
    const insightTextEl = document.getElementById('db-ai-insight');
    if (insightTextEl) {
        let insight = "";
        const name = state.user.name || "Explorer";
        
        switch(Math.round(avgMood)) {
            case 1: // Restless
                insight = `Salam, ${name}. Your recent entries suggest high stress or restlessness. Prioritize Sabr (patience) today. Break your high-priority goals into 5-minute micro-actions and protect your rest.`;
                break;
            case 2: // Neutral
                insight = `Salam, ${name}. Your emotional canvas is neutral. This is a perfect steady state to rebuild habit consistency. Execute one priority habit today to gain positive momentum.`;
                break;
            case 3: // Grateful
                insight = `Salam, ${name}. You are in a state of gratitude. Focus on deep reflection (Tafakkur) today. Connect with loved ones and align your daily routines with your core values.`;
                break;
            case 4: // Content
                insight = `Salam, ${name}. Contentment is a powerful shield. Keep holding your intentions (Niyyah) close, and take slow, deliberate steps toward your active goals today.`;
                break;
            case 5: // Flourishing
                insight = `Salam, ${name}! You are in a flourishing state. Use this peak energy to push forward on your most challenging goal and anchor your habits. Remember to express gratitude to sustain this light.`;
                break;
            default:
                insight = `Log your reflections in the Daily Journal and complete your habits to see real-time AI Coach guidance on your dashboard.`;
        }
        
        insightTextEl.textContent = `"${insight}"`;
    }
    
    // --- 7. Spiritual Reflection (Conditional) ---
    const spiritualReflectionEl = document.getElementById('db-spiritual-reflection');
    const spiritualTextEl = document.getElementById('db-spiritual-text');
    
    if (state.user.islamicMode) {
        if (spiritualReflectionEl) spiritualReflectionEl.classList.remove('hidden');
        
        // Dynamic reminders based on mood
        let reminder = "Take benefit of five before five: your youth before your old age, your health before your sickness, your wealth before your poverty, your free-time before your preoccupation, and your life before your death.";
        if (avgMood <= 2.0) {
            reminder = "Indeed, with hardship comes ease. (Quran 94:6) — Focus on patient perseverance (Sabr) and trust in the Divine decree (Tawakkul) today.";
        } else if (avgMood >= 4.0) {
            reminder = "If you are grateful, I will surely increase you. (Quran 14:7) — Turn your flourishing energy into Shukr (gratitude) and service to others today.";
        } else {
            reminder = "Verily, in the remembrance of Allah do hearts find rest. (Quran 13:28) — Dedicate 3 minutes to quiet contemplation (Muraqabah) before your next task.";
        }
        
        if (spiritualTextEl) spiritualTextEl.textContent = `"${reminder}"`;
    } else {
        if (spiritualReflectionEl) spiritualReflectionEl.classList.add('hidden');
    }

    // --- 8. Health Vitals Card Rendering ---
    const healthSleepEl = document.getElementById('db-health-sleep');
    const healthExerciseEl = document.getElementById('db-health-exercise');
    const healthWaterEl = document.getElementById('db-health-water');
    const healthStressEl = document.getElementById('db-health-stress');
    const healthNutritionEl = document.getElementById('db-health-nutrition');

    const recentHealthLogs = journal.filter(j => j.health).slice(0, 7);
    if (recentHealthLogs.length === 0) {
        if (healthSleepEl) healthSleepEl.textContent = '—';
        if (healthExerciseEl) healthExerciseEl.textContent = '—';
        if (healthWaterEl) healthWaterEl.textContent = '—';
        if (healthStressEl) healthStressEl.textContent = '—';
        if (healthNutritionEl) healthNutritionEl.textContent = '—';
    } else {
        let sleep = 0, exercise = 0, water = 0;
        let stress = { low: 0, medium: 0, high: 0 };
        let nutrition = { excellent: 0, good: 0, poor: 0 };
        
        recentHealthLogs.forEach(h => {
            const m = h.health;
            if (m.sleep) sleep += m.sleep;
            if (m.exercise) exercise += m.exercise;
            if (m.water) water += m.water;
            if (m.stress) stress[m.stress] = (stress[m.stress] || 0) + 1;
            if (m.nutrition) nutrition[m.nutrition] = (nutrition[m.nutrition] || 0) + 1;
        });
        
        const avgSl = (sleep / recentHealthLogs.length).toFixed(1);
        const avgEx = Math.round(exercise / recentHealthLogs.length);
        const avgWa = Math.round(water / recentHealthLogs.length);
        const domSt = Object.entries(stress).sort((a,b) => b[1]-a[1])[0][0];
        const domNu = Object.entries(nutrition).sort((a,b) => b[1]-a[1])[0][0];

        const stressLabels = { low: 'Low 🟢', medium: 'Medium 🟡', high: 'High 🔴' };
        const nutritionLabels = { excellent: 'Excellent 🟢', good: 'Good 🟡', poor: 'Poor 🔴' };

        if (healthSleepEl) healthSleepEl.textContent = `${avgSl} hrs`;
        if (healthExerciseEl) healthExerciseEl.textContent = `${avgEx} mins`;
        if (healthWaterEl) healthWaterEl.textContent = `${avgWa} ml`;
        if (healthStressEl) healthStressEl.textContent = stressLabels[domSt] || 'Low 🟢';
        if (healthNutritionEl) healthNutritionEl.textContent = nutritionLabels[domNu] || 'Good 🟡';
    }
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

function renderCountdownAnalytics(state) {
    const goals = state.goals || [];
    const habits = state.habits || [];
    const journal = state.journal || [];
    const achievements = state.achievements || [];
    
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    // Calculate habits completed in the last 7 days
    let expectedCompletions = 0;
    let actualCompletions = 0;
    const dailyRates = [];

    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        
        let dailyExpected = 0;
        let dailyCompleted = 0;

        habits.forEach(h => {
            expectedCompletions++;
            dailyExpected++;
            if (h.history && h.history[dateStr]) {
                actualCompletions++;
                dailyCompleted++;
            }
        });
        
        const rate = dailyExpected > 0 ? (dailyCompleted / dailyExpected) : 0;
        dailyRates.push(rate);
    }

    const habitConsistency = expectedCompletions > 0 ? (actualCompletions / expectedCompletions) : 0.5;
    const habitSuccessPct = Math.round(habitConsistency * 100);

    // Achievements in last 7 days
    const recentAch = achievements.filter(a => a.raw?.createdAt && new Date(a.raw.createdAt) >= oneWeekAgo);

    // 1. Time Invested
    const timeInvestedHours = Math.round(actualCompletions * 0.75 + recentAch.length * 2);
    
    // 2. Time Wasted
    const timeWastedHours = Math.max(0, 0); // Baseline reduced to minimum (0 hrs)

    // 3. Goal Completion Efficiency
    const activeGoals = goals.filter(g => !g.archived && !g.completed);
    let goalEff = 50;
    if (activeGoals.length > 0) {
        goalEff = Math.round(activeGoals.reduce((acc, curr) => acc + curr.progress, 0) / activeGoals.length);
    }

    // 4. Focus Score
    const focusScore = Math.min(100, Math.max(10, Math.round(habitSuccessPct * 0.6 + goalEff * 0.4)));

    // 5. Life Balance Score
    const activeCategories = new Set();
    activeGoals.forEach(g => activeCategories.add(g.category));
    habits.forEach(h => activeCategories.add(h.category || 'health'));
    const uniqueCount = activeCategories.size;
    const balanceScore = Math.round((uniqueCount / 5) * 100);

    // 6. Purpose Score
    const recentJournals = journal.filter(j => new Date(j.date) >= oneWeekAgo);
    const purposeScore = Math.min(100, Math.max(15, Math.round(habitSuccessPct * 0.3 + uniqueCount * 12 + recentJournals.length * 4)));

    // 7. Deep Work Hours
    const deepWorkHours = Math.round(timeInvestedHours * 0.8);

    // 8. Reflection Frequency
    const reflectionFreq = recentJournals.length;

    // Renders
    const invEl = document.getElementById('anal-time-invested');
    const wasEl = document.getElementById('anal-time-wasted');
    const effEl = document.getElementById('anal-goal-eff');
    const consEl = document.getElementById('anal-habit-cons');
    const focEl = document.getElementById('anal-focus-score');
    const balEl = document.getElementById('anal-balance-score');
    const purEl = document.getElementById('anal-purpose-score');
    const dwEl = document.getElementById('anal-deep-work');
    const refEl = document.getElementById('anal-reflection-freq');

    if (invEl) invEl.textContent = `${timeInvestedHours} hrs`;
    if (wasEl) {
        wasEl.textContent = `${timeWastedHours} hrs`;
        wasEl.style.color = timeWastedHours === 0 ? 'var(--color-emerald)' : 'var(--color-rose)';
    }
    if (effEl) effEl.textContent = `${goalEff}%`;
    if (consEl) consEl.textContent = `${habitSuccessPct}%`;
    if (focEl) focEl.textContent = `${focusScore}%`;
    if (balEl) balEl.textContent = `${balanceScore}%`;
    if (purEl) purEl.textContent = `${purposeScore}%`;
    if (dwEl) dwEl.textContent = `${deepWorkHours} hrs`;
    if (refEl) refEl.textContent = `${reflectionFreq}/wk`;

    // 9. Sparkline Trend Renders
    const sparkContainer = document.getElementById('anal-trend-sparkline');
    if (sparkContainer) {
        sparkContainer.innerHTML = dailyRates.map((rate, i) => {
            const height = Math.max(4, Math.round(rate * 20));
            const color = rate >= 0.8 ? 'var(--color-emerald)' : (rate >= 0.5 ? 'var(--color-orange)' : 'rgba(255,255,255,0.08)');
            const daysShort = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
            
            const d = new Date();
            d.setDate(now.getDate() - (6 - i));
            const dayLabel = daysShort[d.getDay()];

            return `
                <div style="display:flex; flex-direction:column; align-items:center; gap:2px; height:100%; justify-content:flex-end;">
                    <div style="width:6px; height:${height}px; background:${color}; border-radius:1px;" title="${Math.round(rate*100)}%"></div>
                    <span style="font-size:0.5rem; color:var(--text-muted); font-weight:700;">${dayLabel}</span>
                </div>
            `;
        }).join('');
    }
}

export function updateJourneyConsole() {
    const state = stateManager.state;
    const goals = state.goals || [];
    const journeys = goals.filter(g => g.isJourney && !g.archived);

    const activeJourneys = journeys.filter(j => j.journeyStatus === 'Active');
    const waitingJourneys = journeys.filter(j => j.journeyStatus === 'Waiting');

    // 1. Overall Journey Health
    let health = 100;
    if (activeJourneys.length > 0) {
        const sum = activeJourneys.reduce((acc, curr) => acc + (curr.progress || 0), 0);
        health = Math.round(sum / activeJourneys.length);
    }
    const healthEl = document.getElementById('db-journey-health');
    if (healthEl) {
        healthEl.textContent = `${health}%`;
        healthEl.style.color = health > 60 ? 'var(--color-emerald)' : (health > 30 ? 'var(--color-orange)' : 'var(--color-rose)');
    }

    // 2. Today's Journey Focus
    const focusEl = document.getElementById('db-journey-focus');
    if (focusEl) {
        const sortedActive = [...activeJourneys].sort((a, b) => {
            const priorityWeight = { high: 3, medium: 2, low: 1 };
            const weightA = priorityWeight[a.priority] || 2;
            const weightB = priorityWeight[b.priority] || 2;
            return weightB - weightA;
        });

        if (sortedActive.length > 0) {
            const topJourney = sortedActive[0];
            focusEl.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-weight:700; color:var(--text-primary);">${escapeHtml(topJourney.title)}</span>
                    <span style="font-size:0.7rem; background:rgba(16, 185, 129, 0.1); color:var(--color-emerald); padding:2px 6px; border-radius:4px; text-transform:uppercase;">${topJourney.priority} Priority</span>
                </div>
                <div style="font-size:0.72rem; color:var(--text-secondary); margin-top:4px;">
                    Progress: ${topJourney.progress}% | ${topJourney.liveRemainingText}
                </div>
            `;
        } else {
            focusEl.textContent = "No active journey focus for today.";
            focusEl.style.color = 'var(--text-muted)';
        }
    }

    // 3. Next Milestone
    let allIncompleteMilestones = [];
    activeJourneys.forEach(j => {
        if (j.milestones) {
            j.milestones.forEach(m => {
                if (!m.completed) {
                    allIncompleteMilestones.push({
                        journeyTitle: j.title,
                        ...m
                    });
                }
            });
        }
    });

    allIncompleteMilestones.sort((a, b) => new Date(a.targetDate) - new Date(b.targetDate));

    const nextMilestoneEl = document.getElementById('db-journey-next-milestone');
    if (nextMilestoneEl) {
        if (allIncompleteMilestones.length > 0) {
            const nextM = allIncompleteMilestones[0];
            const mDeadline = new Date(nextM.targetDate);
            const diffMs = mDeadline - new Date();
            const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
            
            let label = "";
            if (diffDays < 0) {
                label = `Overdue ${Math.abs(diffDays)}d`;
            } else if (diffDays === 0) {
                label = "Today";
            } else {
                label = `in ${diffDays}d`;
            }

            nextMilestoneEl.textContent = `${nextM.title} (${label})`;
            nextMilestoneEl.title = `Journey: ${nextM.journeyTitle}`;
        } else {
            nextMilestoneEl.textContent = "None";
        }
    }

    // 4. Journeys Breakdown List
    const listEl = document.getElementById('db-journeys-list');
    if (listEl) {
        if (journeys.length === 0) {
            listEl.innerHTML = `
                <div style="font-size:0.75rem; color:var(--text-muted); text-align:center; padding: 12px 0;">
                    No journeys defined yet. Convert a Goal to a Journey.
                </div>
            `;
        } else {
            listEl.innerHTML = journeys.map(j => {
                let badgeStyle = "";
                if (j.journeyStatus === 'Active') {
                    badgeStyle = "background: rgba(16, 185, 129, 0.1); color: var(--color-emerald);";
                } else if (j.journeyStatus === 'Waiting') {
                    badgeStyle = "background: rgba(245, 158, 11, 0.1); color: var(--color-gold);";
                } else if (j.journeyStatus === 'Completed') {
                    badgeStyle = "background: rgba(16, 185, 129, 0.2); color: var(--color-emerald); font-weight: bold;";
                } else {
                    badgeStyle = "background: rgba(255,255,255,0.05); color: var(--text-muted);";
                }

                let aiReflectionHtml = "";
                if (j.journeyStatus === 'Completed' && j.aiReflection) {
                    aiReflectionHtml = `
                        <div style="margin-top: 6px; padding: 6px; background: rgba(139, 92, 246, 0.05); border-left: 2px solid var(--color-purple); border-radius: 2px; font-size: 0.7rem; color: var(--text-secondary); line-height: 1.4; font-style: italic;">
                            <strong>AI Reflection:</strong> ${escapeHtml(j.aiReflection)}
                        </div>
                    `;
                }

                return `
                    <div style="background: rgba(255,255,255,0.02); border: 1px solid var(--glass-border); padding: 8px; border-radius: 4px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-weight:600; font-size:0.75rem; color:var(--text-primary);">${escapeHtml(j.title)}</span>
                            <span style="font-size:0.65rem; padding:1px 5px; border-radius:3px; text-transform:uppercase; ${badgeStyle}">${j.journeyStatus}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.68rem; color:var(--text-secondary); margin-top:4px;">
                            <span>Progress: ${j.progress}%</span>
                            <span>${j.liveRemainingText}</span>
                        </div>
                        ${aiReflectionHtml}
                    </div>
                `;
            }).join('');
        }
    }

    // 5. Milestone Timeline
    const timelineEl = document.getElementById('db-journey-timeline');
    if (timelineEl) {
        let allMilestones = [];
        activeJourneys.forEach(j => {
            if (j.milestones) {
                j.milestones.forEach(m => {
                    allMilestones.push({
                        journeyTitle: j.title,
                        ...m
                    });
                });
            }
        });

        allMilestones.sort((a, b) => new Date(a.targetDate) - new Date(b.targetDate));

        if (allMilestones.length === 0) {
            timelineEl.innerHTML = `
                <div style="font-size:0.72rem; color:var(--text-muted); text-align:center; padding: 4px 0;">
                    No milestones defined.
                </div>
            `;
        } else {
            timelineEl.innerHTML = allMilestones.map(m => {
                const mDeadline = new Date(m.targetDate);
                const diffMs = mDeadline - new Date();
                const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                
                let label = "";
                let color = "var(--text-secondary)";
                if (m.completed) {
                    label = "Done";
                    color = "var(--color-emerald)";
                } else if (diffDays < 0) {
                    label = `Overdue ${Math.abs(diffDays)}d`;
                    color = "var(--color-rose)";
                } else if (diffDays === 0) {
                    label = "Today";
                    color = "var(--color-orange)";
                } else {
                    label = `in ${diffDays}d`;
                    color = "var(--color-blue)";
                }

                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; padding: 2px 0; border-left: 2px solid ${m.completed ? 'var(--color-emerald)' : 'var(--glass-border)'}; padding-left: 8px; margin-left: 4px;">
                        <span style="color: ${m.completed ? 'var(--text-muted)' : 'var(--text-primary)'}; text-decoration: ${m.completed ? 'line-through' : 'none'};" title="Journey: ${m.journeyTitle}">${escapeHtml(m.title)}</span>
                        <span style="color:${color}; font-weight:600; font-size:0.68rem;">${label}</span>
                    </div>
                `;
            }).join('');
        }
    }
}

export function renderAnalyticsTab() {
    const state = stateManager.state;
    const now = new Date();
    
    const journal = state.journal || [];
    const goals = state.goals || [];
    const habits = state.habits || [];
    
    const recentJournals = journal.filter(j => {
        const diffMs = now - new Date(j.date);
        return diffMs <= (7 * 24 * 60 * 60 * 1000);
    });
    
    const completedGoals = goals.filter(g => g.completed).length;
    const totalGoals = goals.length;
    const goalEff = totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : 100;
    
    let habitSuccessPct = 100;
    if (habits.length > 0) {
        let totalCompletions = 0;
        const last7DaysKeys = [];
        for (let i = 0; i < 7; i++) {
            const d = new Date();
            d.setDate(now.getDate() - i);
            last7DaysKeys.push(d.toISOString().split('T')[0]);
        }
        habits.forEach(h => {
            if (h.history) {
                last7DaysKeys.forEach(k => {
                    if (h.history[k]) totalCompletions++;
                });
            }
        });
        habitSuccessPct = Math.round((totalCompletions / (habits.length * 7)) * 100) || 0;
    }
    
    const timeInvestedHours = recentJournals.length * 2;
    const timeWastedHours = Math.max(0, 14 - timeInvestedHours); 
    const focusScore = Math.min(100, Math.round((timeInvestedHours / (timeInvestedHours + timeWastedHours || 1)) * 100));
    const deepWorkHours = Math.round(timeInvestedHours * 0.8);

    const focusValEl = document.getElementById('anal-focus-val');
    const deepWorkValEl = document.getElementById('anal-deepwork-val');
    const wastedValEl = document.getElementById('anal-wasted-val');

    if (focusValEl) focusValEl.textContent = `${focusScore}%`;
    if (deepWorkValEl) deepWorkValEl.textContent = `${deepWorkHours}h`;
    if (wastedValEl) wastedValEl.textContent = `${timeWastedHours}h`;
}
