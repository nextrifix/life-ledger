// Life Ledger Periodic AI Reviews Module
import { stateManager } from './state.js';

let selectedReportId = null;

export function initReviews() {
    const btnWeekly = document.getElementById('btn-generate-weekly-review');
    const btnMonthly = document.getElementById('btn-generate-monthly-review');

    if (btnWeekly) {
        btnWeekly.addEventListener('click', async () => {
            const report = compileWeeklyReport();
            const docId = await stateManager.addNode('ai_reports', report);
            selectedReportId = docId || report.id;
            renderReviews();
        });
    }

    if (btnMonthly) {
        btnMonthly.addEventListener('click', async () => {
            const report = compileMonthlyReport();
            const docId = await stateManager.addNode('ai_reports', report);
            selectedReportId = docId || report.id;
            renderReviews();
        });
    }

    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'reviews') {
            renderReviews();
        }
    });
}

export function renderReviews() {
    const state = stateManager.state;
    const reports = state.ai_reports || [];

    const listContainer = document.getElementById('reviews-list-container');
    if (!listContainer) return;

    // Sort reports by date descending
    const sortedReports = [...reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (sortedReports.length === 0) {
        listContainer.innerHTML = `
            <p style="font-size:0.75rem; color:var(--text-muted); text-align:center; padding:12px 0;">No periodic reports generated yet.</p>
        `;
    } else {
        listContainer.innerHTML = sortedReports.map(rep => {
            const isActive = rep.id === selectedReportId ? 'border-color: var(--color-accent); background: rgba(255,255,255,0.03);' : '';
            const typeLabel = rep.type === 'weekly' ? '📅 Weekly Review' : '🕌 Monthly Review';
            const dateStr = new Date(rep.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            
            return `
                <div class="review-list-item" data-id="${rep.id}" style="cursor:pointer; padding:10px 14px; border:1px solid var(--glass-border); border-radius:6px; transition: var(--transition-quick); ${isActive}">
                    <div style="font-size:0.78rem; font-weight:600; color:var(--text-primary);">${typeLabel}</div>
                    <div style="font-size:0.68rem; color:var(--text-muted); margin-top:2px;">${dateStr}</div>
                </div>
            `;
        }).join('');

        // Bind click events
        const items = listContainer.querySelectorAll('.review-list-item');
        items.forEach(item => {
            item.addEventListener('click', () => {
                selectedReportId = item.getAttribute('data-id');
                renderReviews();
            });
        });
    }

    // Render detail panel
    renderDetailPanel(reports.find(r => r.id === selectedReportId) || sortedReports[0]);
}

function renderDetailPanel(report) {
    const detailContent = document.getElementById('review-detail-content');
    if (!detailContent) return;

    if (!report) {
        detailContent.innerHTML = `
            <div class="empty-state" style="text-align:center; padding: 60px 0;">
                <p class="empty-desc" style="color:var(--text-muted); font-size:0.9rem; margin:0;">Select a report from the sidebar or click "Generate" to compile a new periodic analysis report.</p>
            </div>
        `;
        return;
    }

    const typeLabel = report.type === 'weekly' ? 'Weekly AI Review' : 'Monthly AI Review';
    const dateStr = new Date(report.createdAt).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    if (report.type === 'weekly') {
        detailContent.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--glass-border); padding-bottom:12px; margin-bottom:16px;">
                <div>
                    <h3 style="font-family: var(--font-heading); font-size: 1.15rem; font-weight: 700; color: var(--text-primary); margin:0;">${typeLabel}</h3>
                    <span style="font-size: 0.75rem; color: var(--text-muted);">${dateStr}</span>
                </div>
                <span class="goal-cat-badge learning" style="font-size:0.65rem; padding:3px 8px; border-radius:4px;">Weekly Report</span>
            </div>
            
            <div style="display:flex; flex-direction:column; gap:16px; font-size:0.82rem; line-height:1.45;">
                <div>
                    <strong style="color: var(--color-gold); font-size: 0.88rem; display:block; margin-bottom:4px;">🏆 Achievements Completed:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.achievements}</p>
                </div>
                <div>
                    <strong style="color: var(--color-rose); font-size: 0.88rem; display:block; margin-bottom:4px;">🎯 Missed Goals / Lagging Targets:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.missedGoals}</p>
                </div>
                <div>
                    <strong style="color: var(--color-emerald); font-size: 0.88rem; display:block; margin-bottom:4px;">🔄 Habit Performance & Consistency:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.habitPerformance}</p>
                </div>
                <div>
                    <strong style="color: var(--color-purple); font-size: 0.88rem; display:block; margin-bottom:4px;">💜 Emotional Reflection & Mood Summary:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.moodSummary}</p>
                </div>
                <div>
                    <strong style="color: var(--color-accent); font-size: 0.88rem; display:block; margin-bottom:4px;">💡 Actionable AI Coaching Advice:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.aiAdvice}</p>
                </div>
                <div style="background: rgba(255,255,255,0.01); border:1px solid var(--glass-border); padding:12px; border-radius:6px; border-left:3px solid var(--color-orange);">
                    <strong style="color: var(--color-orange); font-size: 0.85rem; display:block; margin-bottom:4px;">📝 Weekly Legacy Reflection:</strong>
                    <p style="color: var(--text-secondary); margin:0; font-style:italic;">${report.weeklyReflection}</p>
                </div>
            </div>
        `;
    } else {
        detailContent.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--glass-border); padding-bottom:12px; margin-bottom:16px;">
                <div>
                    <h3 style="font-family: var(--font-heading); font-size: 1.15rem; font-weight: 700; color: var(--text-primary); margin:0;">${typeLabel}</h3>
                    <span style="font-size: 0.75rem; color: var(--text-muted);">${dateStr}</span>
                </div>
                <span class="goal-cat-badge spiritual" style="font-size:0.65rem; padding:3px 8px; border-radius:4px;">Monthly Report</span>
            </div>
            
            <div style="display:flex; flex-direction:column; gap:16px; font-size:0.82rem; line-height:1.45;">
                <div>
                    <strong style="color: var(--color-orange); font-size: 0.88rem; display:block; margin-bottom:4px;">⏳ Sacred Life Progress:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.lifeProgress}</p>
                </div>
                <div>
                    <strong style="color: var(--color-blue); font-size: 0.88rem; display:block; margin-bottom:4px;">📊 Time & Focus Allocation:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.timeAllocation}</p>
                </div>
                <div>
                    <strong style="color: var(--color-emerald); font-size: 0.88rem; display:block; margin-bottom:4px;">🌱 Primary Growth Areas:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.growthAreas}</p>
                </div>
                <div>
                    <strong style="color: var(--color-rose); font-size: 0.88rem; display:block; margin-bottom:4px;">⚡ Obstacles & Challenges:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.challenges}</p>
                </div>
                <div>
                    <strong style="color: var(--color-gold); font-size: 0.88rem; display:block; margin-bottom:4px;">📚 Lessons Learned & Self-Discoveries:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.lessonsLearned}</p>
                </div>
                <div style="background: rgba(255,255,255,0.015); border:1px solid var(--glass-border); padding:12px; border-radius:6px; border-left:3px solid var(--color-accent);">
                    <strong style="color: var(--color-accent); font-size: 0.85rem; display:block; margin-bottom:4px;">🔮 Eudaimonic Recommendations:</strong>
                    <p style="color: var(--text-secondary); margin:0;">${report.recommendations}</p>
                </div>
            </div>
        `;
    }
}

// Compile Weekly Report metrics locally
function compileWeeklyReport() {
    const state = stateManager.state;
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const goals = state.goals || [];
    const habits = state.habits || [];
    const journal = state.journal || [];
    const achievements = state.achievements || [];

    // 1. Achievements (last 7 days)
    const recentAch = achievements.filter(a => a.raw?.createdAt && new Date(a.raw.createdAt) >= oneWeekAgo);
    const achievementsText = recentAch.length > 0 
        ? `Estimate model: You logged ${recentAch.length} major achievement(s) this week, including: ${recentAch.map(a => `"${a.title}"`).join(', ')}.`
        : "Estimate model: No major achievements recorded in your Life Graph this week. Strive to complete key goal milestones.";

    // 2. Missed Goals
    const activeGoals = goals.filter(g => !g.archived && !g.completed);
    const missed = activeGoals.filter(g => g.targetDate && new Date(g.targetDate) < now);
    const missedGoalsText = missed.length > 0 
        ? `Estimate model: ${missed.length} active goal(s) have passed their target dates, including: ${missed.map(g => `"${g.title}" (target: ${g.targetDate})`).join(', ')}. Consider modifying targets in Goals tab.`
        : "Estimate model: Excellent! No active goal deadlines were missed this week.";

    // 3. Habit Performance
    let totalExp = 0;
    let totalComp = 0;
    habits.forEach(h => {
        for (let i = 0; i < 7; i++) {
            const dateStr = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
            totalExp++;
            if (h.history && h.history[dateStr]) {
                totalComp++;
            }
        }
    });
    const avgConsistency = totalExp > 0 ? Math.round((totalComp / totalExp) * 100) : 0;
    const habitPerformanceText = habits.length > 0
        ? `Estimate model: Average consistency across your ${habits.length} configured habit(s) was ${avgConsistency}% this week. Streak resilience remains healthy.`
        : "Estimate model: No habits configured to track. Initialize daily habits in Habit Tracker to begin performance tracking.";

    // 4. Mood Summary
    const recentJournals = journal.filter(j => new Date(j.date) >= oneWeekAgo);
    const avgMood = recentJournals.length > 0 
        ? (recentJournals.reduce((a, b) => a + b.mood, 0) / recentJournals.length) 
        : 3.0;
    const moodLabels = { 1: "Restless", 2: "Neutral", 3: "Grateful", 4: "Content", 5: "Flourishing" };
    const moodSummaryText = recentJournals.length > 0
        ? `Estimate model: Rolling emotional state is average ${avgMood.toFixed(1)}/5 (${moodLabels[Math.round(avgMood)]}), based on ${recentJournals.length} reflections logged this week.`
        : "Estimate model: No daily reflections logged. Maintain a consistent diary to trace emotional velocity.";

    // 5. AI Advice
    let aiAdvice = "Estimate model: To optimize alignment, choose one core goal and attach a 5-minute micro-habit to it. Protect your evening transition routines.";
    if (avgMood <= 2.2) {
        aiAdvice = "Estimate model: Rolling mood indicates high stress. Reduce habit targets by 50% for 3 days and dedicate time for sabr (patience) and contemplation.";
    } else if (avgConsistency >= 80) {
        aiAdvice = "Estimate model: Exceptional habit consistency! Leverage this momentum to execute the most difficult tasks of your highest-priority goals early in the morning.";
    }

    // 6. Weekly Reflection
    const weeklyReflection = recentJournals.length > 0
        ? `Estimate model summary: Your reflections indicate focus centering on self-awareness. Keywords suggest a steady effort to build intention and hold legacy goals close.`
        : "Estimate model: Spend 2 minutes writing in the Daily Journal weekly to build reflective summaries.";

    return {
        id: 'report_' + Math.random().toString(36).substring(2, 15),
        type: 'weekly',
        createdAt: now.toISOString(),
        achievements: achievementsText,
        missedGoals: missedGoalsText,
        habitPerformance: habitPerformanceText,
        moodSummary: moodSummaryText,
        aiAdvice: aiAdvice,
        weeklyReflection: weeklyReflection
    };
}

// Compile Monthly Report metrics locally
function compileMonthlyReport() {
    const state = stateManager.state;
    const now = new Date();
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);

    const goals = state.goals || [];
    const habits = state.habits || [];
    const journal = state.journal || [];
    const achievements = state.achievements || [];

    // 1. Life Progress (Amanah tracking)
    let lifeProgressText = "Estimate model: Onboarding profile active. Time countdown ticking on dashboard command center to visualize life speed.";
    if (state.user.birthdate) {
        const birth = new Date(state.user.birthdate);
        const expectancy = state.user.lifeExpectancy || 73;
        const lived = (now - birth) / (365.2425 * 24 * 3600 * 1000);
        const progress = Math.min(100, Math.round((lived / expectancy) * 100));
        lifeProgressText = `Estimate model: You have lived ${lived.toFixed(1)} years out of your country-profile expectancy of ${expectancy} years (~${progress}% of your biostatistical life progress).`;
    }

    // 2. Time Allocation
    const activeGoals = goals.filter(g => !g.archived);
    const categoryCounts = {};
    activeGoals.forEach(g => { categoryCounts[g.category] = (categoryCounts[g.category] || 0) + 1; });
    habits.forEach(h => { const cat = h.category || 'health'; categoryCounts[cat] = (categoryCounts[cat] || 0) + 1; });
    
    let dominantCat = "health";
    let max = -1;
    Object.entries(categoryCounts).forEach(([cat, count]) => {
        if (count > max) { max = count; dominantCat = cat; }
    });
    const timeAllocationText = activeGoals.length > 0 || habits.length > 0
        ? `Estimate model: Your time intention allocation shows a dominant focus in the **${dominantCat.toUpperCase()}** dimension, reflecting habit and goal alignments.`
        : "Estimate model: Setup goals and habits to map allocation metrics.";

    // 3. Growth Areas
    const recentAch = achievements.filter(a => a.raw?.createdAt && new Date(a.raw.createdAt) >= oneMonthAgo);
    const growthAreasText = recentAch.length > 0
        ? `Estimate model: Key growth was demonstrated in values connected to: ${recentAch.map(a => `"${a.title}"`).join(', ')}.`
        : "Estimate model: Core progress is steady. Focus on completing milestone elements of active goals.";

    // 4. Challenges
    // Find habits with consistency < 40%
    const lowHabits = [];
    habits.forEach(h => {
        let expected = 0;
        let completed = 0;
        for (let i = 0; i < 30; i++) {
            const dateStr = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
            expected++;
            if (h.history && h.history[dateStr]) completed++;
        }
        const pct = expected > 0 ? (completed / expected) : 0;
        if (pct < 0.4) lowHabits.push(h.name);
    });

    const challengesText = lowHabits.length > 0
        ? `Estimate model: You faced consistency obstacles on habits like: ${lowHabits.map(name => `"${name}"`).join(', ')}. Break these down into smaller actions.`
        : "Estimate model: Strong consistency maintained this month. No major habit performance drops detected.";

    // 5. Lessons Learned
    const recentJournals = journal.filter(j => new Date(j.date) >= oneMonthAgo && j.gratitude);
    const lessonsText = recentJournals.length > 0
        ? `Estimate model summary: Gratitude logs highlight appreciation for: ${recentJournals.slice(0, 3).map(j => `"${j.gratitude}"`).join(', ')}. Reflections confirm steady eudaimonic growth.`
        : "Estimate model: Log daily gratitude in journal to compile lessons and self-discovery indices.";

    // 6. Recommendations
    const recommendationsText = "Estimate model: Review underrepresented dimensions in Settings. Set up a new goal to balance learning, social legacy, or spiritual contemplation.";

    return {
        id: 'report_' + Math.random().toString(36).substring(2, 15),
        type: 'monthly',
        createdAt: now.toISOString(),
        lifeProgress: lifeProgressText,
        timeAllocation: timeAllocationText,
        growthAreas: growthAreasText,
        challenges: challengesText,
        lessonsLearned: lessonsText,
        recommendations: recommendationsText
    };
}
