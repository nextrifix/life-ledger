// Life Ledger Life Graph Engine
import { stateManager } from './state.js';

export class LifeGraphEngine {
    // Get all nodes formatted as uniform objects for graph rendering
    getAllNodes() {
        const state = stateManager.state;
        const nodes = [];

        // 1. User profile node
        nodes.push({
            id: 'user_profile',
            type: 'user',
            label: state.user.name || 'Explorer',
            subtitle: 'Core Identity',
            details: `Expectancy: ${state.user.lifeExpectancy}y | Country: ${state.user.country}`
        });

        // 2. Goals
        (state.goals || []).forEach(g => {
            if (g.archived) return;
            nodes.push({
                id: g.id,
                type: 'goal',
                label: g.title,
                subtitle: `Goal (${g.category})`,
                details: `Progress: ${g.progress}% | Priority: ${g.priority}`,
                raw: g
            });
        });

        // 3. Habits
        (state.habits || []).forEach(h => {
            nodes.push({
                id: h.id,
                type: 'habit',
                label: h.name,
                subtitle: `Habit (${h.category})`,
                details: `Reminder: ${h.reminderTime}`,
                raw: h
            });
        });

        // 4. Journal Entries
        (state.journal || []).slice(0, 7).forEach(j => {
            const dateStr = j.date ? j.date.split('T')[0] : '';
            nodes.push({
                id: j.id,
                type: 'journal',
                label: `Reflection ${dateStr}`,
                subtitle: 'Journal Entry',
                details: `Mood: ${j.mood}/5 | Gratitude: ${j.gratitude ? 'Yes' : 'No'}`,
                raw: j
            });
        });

        // 5. Moods (derived or standalone)
        const moodLabels = { 1: "Restless", 2: "Neutral", 3: "Grateful", 4: "Content", 5: "Flourishing" };
        const rollingMood = state.user.currentMood || 3;
        nodes.push({
            id: 'rolling_mood',
            type: 'mood',
            label: moodLabels[rollingMood] || 'Grateful',
            subtitle: 'Emotional State',
            details: `7-Day Avg: ${rollingMood.toFixed(1)}/5`
        });

        // 6. Chat History (Represented as a node)
        nodes.push({
            id: 'ai_coach_node',
            type: 'ai_conversation',
            label: 'AI Coach Conversations',
            subtitle: 'Cognitive Engine',
            details: `Messages logged: ${(state.chatHistory || []).length}`
        });

        // 7. Health
        (state.health || []).forEach(h => {
            nodes.push({
                id: h.id,
                type: 'health',
                label: h.metric,
                subtitle: 'Health Metric',
                details: `Value: ${h.value} ${h.unit || ''} (${h.date})`,
                raw: h
            });
        });

        // 8. Calendar
        (state.calendar || []).forEach(c => {
            nodes.push({
                id: c.id,
                type: 'calendar',
                label: c.title,
                subtitle: `Calendar (${c.category || 'Event'})`,
                details: `${c.dateTime ? c.dateTime.replace('T', ' ') : ''}`,
                raw: c
            });
        });

        // 9. Contacts (Relationships)
        (state.contacts || []).forEach(c => {
            nodes.push({
                id: c.id,
                type: 'relationship',
                label: c.name,
                subtitle: `Contact (${c.relationshipType})`,
                details: `Last contact: ${c.lastContactDate || 'Never'}`,
                raw: c
            });
        });

        // 10. Learning
        (state.learning || []).forEach(l => {
            nodes.push({
                id: l.id,
                type: 'learning',
                label: l.topic,
                subtitle: `Learning (${l.status})`,
                details: `Progress: ${l.progress || 0}%`,
                raw: l
            });
        });

        // 11. Achievements
        (state.achievements || []).forEach(a => {
            nodes.push({
                id: a.id,
                type: 'achievement',
                label: a.title,
                subtitle: 'Achievement',
                details: `${a.dateAwarded || ''}: ${a.description || ''}`,
                raw: a
            });
        });

        // 12. Memories
        (state.memories || []).forEach(m => {
            nodes.push({
                id: m.id,
                type: 'memory',
                label: m.title,
                subtitle: 'Memory Log',
                details: `${m.date || ''} | Mood: ${m.moodRating || 3}/5`,
                raw: m
            });
        });

        // 13. Values
        (state.values || []).forEach(v => {
            nodes.push({
                id: v.id,
                type: 'value',
                label: v.title,
                subtitle: `Value (${v.priority})`,
                details: v.description || 'Core life guiding value',
                raw: v
            });
        });

        return nodes;
    }

    // Get all edges/relationships
    getAllEdges() {
        const state = stateManager.state;
        const edges = [...(state.edges || [])];

        // Automatically synthesize default edges to avoid forcing manual linking:
        
        // 2. Habits linked to Goals via habit.goalId
        (state.habits || []).forEach(h => {
            if (h.goalId) {
                edges.push({
                    id: `edge_auto_habit_goal_${h.id}`,
                    sourceId: h.id,
                    sourceType: 'habit',
                    targetId: h.goalId,
                    targetType: 'goal',
                    relationshipType: 'supports'
                });
            }
        });

        // 3. Journal entries link to rolling mood automatically
        (state.journal || []).slice(0, 7).forEach(j => {
            edges.push({
                id: `edge_auto_journal_mood_${j.id}`,
                sourceId: j.id,
                sourceType: 'journal',
                targetId: 'rolling_mood',
                targetType: 'mood',
                relationshipType: 'associated_mood'
            });
        });

        // 4. Rolling mood links to AI Coach node
        edges.push({
            id: 'edge_auto_mood_ai',
            sourceId: 'rolling_mood',
            sourceType: 'mood',
            targetId: 'ai_coach_node',
            targetType: 'ai_conversation',
            relationshipType: 'influences'
        });

        return edges;
    }

    // Heuristic calculations for alignment scores
    getAlignmentMetrics() {
        const nodes = this.getAllNodes();
        const edges = this.getAllEdges();

        const values = nodes.filter(n => n.type === 'value');
        const activeGoals = nodes.filter(n => n.type === 'goal' && !n.raw.completed);

        // Value Alignment Score: % of Values that have at least one Goal or Habit connected
        let alignedValues = 0;
        values.forEach(v => {
            const hasConnection = edges.some(e => 
                (e.sourceId === v.id || e.targetId === v.id) &&
                (e.sourceType === 'goal' || e.targetType === 'goal' || e.sourceType === 'habit' || e.targetType === 'habit')
            );
            if (hasConnection) alignedValues++;
        });
        const valueAlignment = values.length > 0 ? Math.round((alignedValues / values.length) * 100) : 0;

        // Habit Integrity: % of active goals with linked active habits
        let goalsWithHabits = 0;
        activeGoals.forEach(g => {
            const hasHabit = edges.some(e =>
                (e.sourceId === g.id || e.targetId === g.id) &&
                (e.sourceType === 'habit' || e.targetType === 'habit')
            );
            if (hasHabit) goalsWithHabits++;
        });
        const habitIntegrity = activeGoals.length > 0 ? Math.round((goalsWithHabits / activeGoals.length) * 100) : 0;

        // Goal Velocity: completion rate of active goals
        const allGoals = nodes.filter(n => n.type === 'goal');
        const completedGoals = allGoals.filter(n => n.raw && n.raw.completed).length;
        const goalVelocity = allGoals.length > 0 ? Math.round((completedGoals / allGoals.length) * 100) : 0;

        return {
            valueAlignment,
            habitIntegrity,
            goalVelocity
        };
    }

    // String serialization of the full graph for LLM prompts
    serializeForLLM() {
        const nodes = this.getAllNodes();
        const edges = this.getAllEdges();

        let serialization = "=== LIFE GRAPH SCHEMA ===\n";
        
        serialization += "\nNodes:\n";
        nodes.forEach(n => {
            serialization += `- [${n.type.toUpperCase()}] ID: "${n.id}", Label: "${n.label}" (${n.subtitle}) - Details: ${n.details}\n`;
        });

        serialization += "\nEdges (Relationships):\n";
        edges.forEach(e => {
            const src = nodes.find(n => n.id === e.sourceId);
            const tgt = nodes.find(n => n.id === e.targetId);
            const srcLabel = src ? src.label : e.sourceId;
            const tgtLabel = tgt ? tgt.label : e.targetId;
            serialization += `- Edge: "${srcLabel}" (${e.sourceType}) --[${e.relationshipType}]--> "${tgtLabel}" (${e.targetType})\n`;
        });

        const metrics = this.getAlignmentMetrics();
        serialization += `\nLife Alignment Metrics:\n`;
        serialization += `- Value Alignment: ${metrics.valueAlignment}%\n`;
        serialization += `- Habit Integrity: ${metrics.habitIntegrity}%\n`;
        serialization += `- Goal Velocity: ${metrics.goalVelocity}%\n`;

        return serialization;
    }
}

export const lifeGraphEngine = new LifeGraphEngine();
