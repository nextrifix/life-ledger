// Life Ledger Chronological Timeline Module
import { stateManager } from './state.js';

let activeFilter = 'all';

export function initTimeline() {
    const filterBtns = document.querySelectorAll('.timeline-filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-type');
            renderTimeline();
        });
    });

    // Subscribe to state changes for instant timeline updates
    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'timeline') {
            renderTimeline();
        }
    });
}

export function renderTimeline() {
    const state = stateManager.state;
    if (!state.user.onboardingCompleted) return;

    const container = document.getElementById('timeline-events-list');
    if (!container) return;

    const events = compileTimelineEvents(state);

    // Filter events
    const filteredEvents = events.filter(ev => {
        if (activeFilter === 'all') return true;
        if (activeFilter === 'summary') return ev.type === 'summary';
        return ev.type === activeFilter;
    });

    if (filteredEvents.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 40px 0; text-align: center;">
                <p class="empty-desc" style="font-size: 0.88rem; margin: 0; color: var(--text-muted);">No timeline events match the active filters.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredEvents.map(ev => {
        let badgeColor = 'var(--text-muted)';
        let icon = '⚡';
        
        switch (ev.type) {
            case 'birth':
                badgeColor = 'var(--color-orange)';
                icon = '👶';
                break;
            case 'milestone':
                badgeColor = 'var(--color-orange)';
                icon = '🎂';
                break;
            case 'goal':
                badgeColor = 'var(--color-blue)';
                icon = '🎯';
                break;
            case 'achievement':
                badgeColor = 'var(--color-gold)';
                icon = '🏆';
                break;
            case 'journal':
                badgeColor = 'var(--color-purple)';
                icon = ev.moodEmoji || '📝';
                break;
            case 'habit':
                badgeColor = 'var(--color-emerald)';
                icon = '🔄';
                break;
            case 'summary':
                badgeColor = 'var(--color-purple)';
                icon = '🕌';
                break;
            case 'calendar':
                badgeColor = 'var(--color-accent)';
                icon = '📅';
                break;
        }

        const borderStyle = ev.type === 'summary' 
            ? 'border-left: 4px solid var(--color-purple); background: rgba(139,92,246,0.02);' 
            : '';

        return `
            <div class="card timeline-event-card glass-panel" style="${borderStyle} padding: 16px; display: flex; flex-direction: column; gap: 8px;">
                <div class="timeline-event-dot ${ev.type}"></div>
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-size: 1.1rem;">${icon}</span>
                        <h4 style="font-family: var(--font-heading); font-size: 0.9rem; font-weight: 700; color: var(--text-primary); margin: 0;">${escapeHtml(ev.title)}</h4>
                    </div>
                    <span style="font-size: 0.72rem; font-weight: 600; color: ${badgeColor}; text-transform: uppercase;">${ev.dateStr}</span>
                </div>
                <p style="font-size: 0.82rem; color: var(--text-secondary); line-height: 1.45; margin: 0;">
                    ${ev.description}
                </p>
                ${ev.extraHtml || ''}
            </div>
        `;
    }).join('');
}

function compileTimelineEvents(state) {
    const events = [];
    const birthdate = new Date(state.user.birthdate);
    const country = state.user.country || "Global";

    // 1. Birth Event
    events.push({
        type: 'birth',
        date: birthdate,
        dateStr: formatDate(birthdate),
        title: "Journey Began (Birth)",
        description: `Assalamu Alaikum! Your timeline starts here in ${country}. Every day is a trust (Amanah) to build legacy.`
    });

    // 2. Age Milestones (every 5 years up to age 100)
    const today = new Date();
    
    for (let age = 5; age <= 100; age += 5) {
        const milestoneDate = new Date(birthdate);
        milestoneDate.setFullYear(birthdate.getFullYear() + age);
        
        if (milestoneDate <= today) {
            events.push({
                type: 'milestone',
                date: milestoneDate,
                dateStr: formatDate(milestoneDate),
                title: `Milestone: Turned ${age}`,
                description: `Completed ${age} years of life. Reflect on the time that has passed and how you can invest the days ahead.`
            });
        }
    }

    // 3. Goals Events
    const goals = state.goals || [];
    goals.forEach(g => {
        if (g.createdAt) {
            events.push({
                type: 'goal',
                date: new Date(g.createdAt),
                dateStr: formatDate(new Date(g.createdAt)),
                title: `Goal Set: ${g.title}`,
                description: `Created goal in category **${g.category}** with **${g.priority}** priority. Target completion date is ${g.targetDate || 'unspecified'}.`,
                extraHtml: `
                    <div style="height: 4px; background: rgba(255,255,255,0.05); border-radius: 2px; overflow: hidden; margin-top: 4px; width: 150px;">
                        <div style="width: ${g.progress}%; height: 100%; background: var(--color-blue);"></div>
                    </div>
                `
            });
        }
    });

    // 4. Habits Events
    const habits = state.habits || [];
    habits.forEach(h => {
        if (h.createdAt) {
            events.push({
                type: 'habit',
                date: new Date(h.createdAt),
                dateStr: formatDate(new Date(h.createdAt)),
                title: `Habit Initialized: ${h.name}`,
                description: `Began daily habit in category **${h.category || 'health'}** to stack consistent daily actions.`
            });
        }
    });

    // 5. Journal Entries (Mood changes & reflections)
    const journal = state.journal || [];
    const moodEmojis = { 1: '😞', 2: '😐', 3: '🙏', 4: '😌', 5: '🤩' };
    const moodTexts = { 1: 'Restless', 2: 'Neutral', 3: 'Grateful', 4: 'Content', 5: 'Flourishing' };
    
    journal.forEach(j => {
        const dateObj = new Date(j.date);
        events.push({
            type: 'journal',
            date: dateObj,
            dateStr: formatDate(dateObj),
            title: `Journal Reflection: ${moodTexts[j.mood] || 'Grateful'}`,
            moodEmoji: moodEmojis[j.mood],
            description: `"${escapeHtml(j.text)}"`,
            extraHtml: j.gratitude ? `
                <div style="margin-top: 6px; padding-left: 10px; border-left: 2px solid var(--color-gold); font-size: 0.78rem; color: var(--text-muted); font-style: italic;">
                    Gratitude: "${escapeHtml(j.gratitude)}"
                </div>
            ` : ''
        });
    });

    // 6. Achievements Events
    const achievements = state.achievements || [];
    achievements.forEach(a => {
        const dateObj = a.raw?.createdAt ? new Date(a.raw.createdAt) : today;
        events.push({
            type: 'achievement',
            date: dateObj,
            dateStr: formatDate(dateObj),
            title: `Achievement Logged: ${a.title}`,
            description: a.description || `Successfully achieved milestone in your Life Graph.`
        });
    });

    // 7. Calendar/Important Events
    const calendar = state.calendar || [];
    calendar.forEach(c => {
        const dateObj = new Date(c.date);
        events.push({
            type: 'calendar',
            date: dateObj,
            dateStr: formatDate(dateObj),
            title: `Calendar Event: ${c.title}`,
            description: c.description || `Milestone date in category **${c.category || 'general'}**.`
        });
    });

    // Sort events by date ascending
    events.sort((a, b) => a.date - b.date);

    // 8. Generate monthly and yearly AI Summaries
    const summaries = generateAISummaries(events, state.user.name || "Explorer");
    events.push(...summaries);

    // Sort again including summaries
    events.sort((a, b) => a.date - b.date);

    return events;
}

// Generates chronological AI Summaries for each month and year based on event activity
function generateAISummaries(events, username) {
    const summaries = [];
    const groupedByYear = {};

    // Group events by Year, then by Month
    events.forEach(ev => {
        if (ev.type === 'birth' || ev.type === 'milestone') return;
        const year = ev.date.getFullYear();
        const month = ev.date.getMonth();

        if (!groupedByYear[year]) {
            groupedByYear[year] = {
                events: [],
                months: {}
            };
        }
        groupedByYear[year].events.push(ev);

        if (!groupedByYear[year].months[month]) {
            groupedByYear[year].months[month] = [];
        }
        groupedByYear[year].months[month].push(ev);
    });

    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    // Generate monthly summaries
    Object.entries(groupedByYear).forEach(([year, yearData]) => {
        Object.entries(yearData.months).forEach(([monthIdx, monthEvents]) => {
            const monthName = monthNames[parseInt(monthIdx)];
            
            const journalLogs = monthEvents.filter(e => e.type === 'journal');
            const newGoals = monthEvents.filter(e => e.type === 'goal');
            const completedAch = monthEvents.filter(e => e.type === 'achievement');
            
            let summaryText = "";
            let avgMood = 3.2;

            if (journalLogs.length > 0 || completedAch.length > 0 || newGoals.length > 0) {
                const moodPhrase = avgMood >= 4.0 
                    ? "characterized by high emotional flourishing and positive momentum"
                    : (avgMood <= 2.2 ? "marked by high stress and the need for deliberate patience (Sabr)" : "characterized by balanced, steady emotional reflection");
                
                const goalPhrase = newGoals.length > 0 
                    ? `, setting ${newGoals.length} new life priority goal(s)` 
                    : "";
                
                const achPhrase = completedAch.length > 0 
                    ? `. You logged major milestone achievement(s) like: ${completedAch.map(a => `"${a.title}"`).join(', ')}` 
                    : "";

                summaryText = `Estimate model summary: During ${monthName} ${year}, ${username} was ${moodPhrase}${goalPhrase}${achPhrase}. Intentions centered heavily on executing consistent daily habits and mapping core alignment metrics.`;
                
                const lastEventDate = monthEvents[monthEvents.length - 1].date;
                const summaryDate = new Date(lastEventDate.getTime() + 1000);
                
                summaries.push({
                    type: 'summary',
                    date: summaryDate,
                    dateStr: `${monthName} ${year}`,
                    title: `AI Monthly Summary: ${monthName}`,
                    description: summaryText
                });
            }
        });

        // Generate yearly summary
        const yearEvents = yearData.events;
        const yearAchievements = yearEvents.filter(e => e.type === 'achievement');
        const yearGoals = yearEvents.filter(e => e.type === 'goal');

        if (yearEvents.length > 0) {
            const summaryText = `Estimate model summary: Year ${year} was a foundational period of intentional building. ${username} set ${yearGoals.length} priority targets and achieved ${yearAchievements.length} major Life Graph milestones. Daily routines and chronological logs demonstrate consistent commitment toward alignment.`;
            
            const lastEventDate = yearEvents[yearEvents.length - 1].date;
            const summaryDate = new Date(lastEventDate.getTime() + 2000);

            summaries.push({
                type: 'summary',
                date: summaryDate,
                dateStr: `YEAR ${year}`,
                title: `AI Yearly Summary: ${year}`,
                description: summaryText
            });
        }
    });

    return summaries;
}

function formatDate(date) {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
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
