import { stateManager } from './state.js';

const STOP_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'to', 'in', 
    'on', 'at', 'of', 'for', 'with', 'my', 'i', 'me', 'you', 'he', 'she', 'they',
    'we', 'it', 'about', 'how', 'do', 'does', 'did', 'have', 'has', 'had'
]);

function tokenize(text) {
    if (!text) return [];
    return text.toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter(word => word && !STOP_WORDS.has(word));
}

export function retrieveAndRankMemories(query, limit = 8) {
    const state = stateManager.state;
    const queryTokens = tokenize(query);

    if (queryTokens.length === 0) {
        // Fallback: return recent values, goals, and journal summaries
        return getDefaultContext(state, limit);
    }

    const memoryPool = [];

    // Helper to push items to pool
    const addPoolItem = (type, id, title = '', content = '', dateStr = '', extra = {}) => {
        const safeTitle = String(title || '');
        const safeContent = String(content || '');
        let score = 0;
        
        queryTokens.forEach(token => {
            if (safeTitle.toLowerCase().includes(token)) score += 10;
            if (safeContent.toLowerCase().includes(token)) score += 5;
        });

        // Boost based on query mentioning type
        const queryLower = query.toLowerCase();
        if (queryLower.includes(type)) score += 8;

        if (score > 0) {
            memoryPool.push({
                type,
                id,
                title: safeTitle,
                content: safeContent,
                dateStr,
                extra,
                score
            });
        }
    };

    // 1. Value nodes
    (state.values || []).forEach(v => {
        addPoolItem('value', v.id, v.title, v.description || '', v.createdAt);
    });

    // 2. Goal nodes
    (state.goals || []).forEach(g => {
        if (g.archived) return;
        const desc = `Progress: ${g.progress}%, Completed: ${g.completed}, Category: ${g.category}, Priority: ${g.priority}`;
        addPoolItem('goal', g.id, g.title, desc, g.createdAt);
    });

    // 3. Habit nodes
    (state.habits || []).forEach(h => {
        const desc = `Category: ${h.category}, GoalId: ${h.goalId || 'none'}`;
        addPoolItem('habit', h.id, h.name, desc, h.createdAt);
    });

    // 4. Journal Entries
    (state.journal || []).forEach(j => {
        const desc = String(`Mood rating: ${j.mood}/5. Gratitude: ${j.gratitude || 'none'}. Excerpt: ${j.text || ''}`).replace(/<[^>]*>/g, '');
        addPoolItem('journal', j.id, `Journal Entry ${j.date ? j.date.split('T')[0] : ''}`, desc, j.date);
    });

    // 5. Learning
    (state.learning || []).forEach(l => {
        const desc = `Status: ${l.status}, Progress: ${l.progress}%. Notes: ${l.notes || ''}`;
        addPoolItem('learning', l.id, l.topic, desc, l.createdAt);
    });

    // 6. Achievements
    (state.achievements || []).forEach(a => {
        addPoolItem('achievement', a.id, a.title, a.description || '', a.dateAwarded);
    });

    // 7. Memory nodes
    (state.memories || []).forEach(m => {
        addPoolItem('memory', m.id, m.title, m.description || '', m.date);
    });

    // 8. Health
    (state.health || []).forEach(h => {
        addPoolItem('health', h.id, `Health Metric: ${h.metric}`, `Value: ${h.value} ${h.unit || ''}`, h.date);
    });

    // 9. Calendar Events
    (state.calendar || []).forEach(c => {
        addPoolItem('calendar', c.id, c.title, c.description || '', c.dateTime);
    });

    // 10. Contacts (Relationships)
    (state.contacts || []).forEach(c => {
        addPoolItem('relationship', c.id, c.name, `Relationship: ${c.relationshipType}`, c.createdAt);
    });

    // 11. Conversation history (except the very recent ones)
    const chatHistory = state.chatHistory || [];
    chatHistory.slice(0, -6).forEach(ch => {
        if (ch.role === 'user') {
            addPoolItem('chat_history', ch.id, `User Message`, ch.text, ch.timestamp);
        }
    });

    // Sort by score (descending) and then recency
    memoryPool.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.dateStr || 0) - new Date(a.dateStr || 0);
    });

    const topRanked = memoryPool.slice(0, limit);

    if (topRanked.length === 0) {
        return getDefaultContext(state, limit);
    }

    return formatMemories(topRanked);
}

function getDefaultContext(state, limit) {
    // Default context when no keywords match: pick core values, high-priority goals, and latest achievements/journal
    const pool = [];
    
    // Core values
    (state.values || []).slice(0, 3).forEach(v => {
        pool.push(`- [VALUE] "${v.title || ''}": ${v.description || ''}`);
    });

    // Active goals
    (state.goals || []).filter(g => !g.archived && !g.completed).slice(0, 3).forEach(g => {
        pool.push(`- [GOAL] "${g.title || ''}" (${g.progress || 0}% progress, priority: ${g.priority || 'medium'})`);
    });

    // Recent achievement
    (state.achievements || []).slice(0, 2).forEach(a => {
        pool.push(`- [ACHIEVEMENT] "${a.title || ''}": ${a.description || ''}`);
    });

    // Latest journal mood
    const latestJournal = (state.journal || [])[0];
    if (latestJournal) {
        const dateStr = latestJournal.date ? latestJournal.date.split('T')[0] : '';
        const excerptText = String(latestJournal.text || '').replace(/<[^>]*>/g, '').slice(0, 80);
        pool.push(`- [LATEST JOURNAL: ${dateStr}] Mood: ${latestJournal.mood}/5, Excerpt: "${excerptText}..."`);
    }

    return pool.slice(0, limit).join('\n');
}

function formatMemories(rankedItems) {
    return rankedItems.map(item => {
        const cleanType = item.type.toUpperCase();
        const datePart = item.dateStr ? ` (${item.dateStr.split('T')[0]})` : '';
        return `- [${cleanType}${datePart}] "${item.title}": ${item.content}`;
    }).join('\n');
}
