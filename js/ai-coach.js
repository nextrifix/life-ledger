import { stateManager } from './state.js';
import { lifeGraphEngine } from './lifeGraph.js';
import { retrieveAndRankMemories } from './companionMemory.js';

// Keyword dictionaries for local insights scanner
const SENTIMENT_KEYWORDS = {
    stress: ["stress", "anxious", "anxiety", "worry", "tired", "overwhelmed", "exhausted", "pressure", "panic", "burnout"],
    spiritual: ["sabr", "tawakkul", "prayer", "allah", "peace", "mosque", "quran", "gratitude", "thankful", "blessed", "alhamdulillah", "dhikr", "spiritual"],
    health: ["run", "workout", "gym", "exercise", "sleep", "eat", "walk", "healthy", "fit", "diet", "doctor", "water"],
    connection: ["family", "friend", "spouse", "husband", "wife", "kids", "children", "son", "daughter", "mother", "father", "parent", "brother", "sister", "loved"],
    growth: ["procrastinate", "lazy", "study", "work", "goals", "focus", "project", "writing", "learn", "book", "read", "career", "improve"]
};

const MOOD_TEXTS = {
    1: "Restless",
    2: "Neutral",
    3: "Grateful",
    4: "Content",
    5: "Flourishing"
};

// Calculate streak locally for context injection
function getHabitStreak(history) {
    if (!history) return 0;
    let streak = 0;
    const today = new Date();
    today.setHours(0,0,0,0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const formatKey = (d) => {
        const y = d.getFullYear();
        const m = (d.getMonth() + 1).toString().padStart(2, '0');
        const date = d.getDate().toString().padStart(2, '0');
        return `${y}-${m}-${date}`;
    };

    const todayKey = formatKey(today);
    const yesterdayKey = formatKey(yesterday);

    let startPoint;
    if (history[todayKey]) {
        startPoint = today;
    } else if (history[yesterdayKey]) {
        startPoint = yesterday;
    } else {
        return 0;
    }

    const cursor = new Date(startPoint);
    while (true) {
        const key = formatKey(cursor);
        if (history[key]) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        } else {
            break;
        }
    }
    return streak;
}

export function initCoach() {
    // 1. Live refresh listeners
    document.addEventListener('journalSaved', () => {
        renderCoach();
    });

    // Subscribe to state updates (e.g. background Firebase chat sync)
    stateManager.subscribe(() => {
        const coachView = document.getElementById('view-coach');
        if (coachView && coachView.classList.contains('active')) {
            renderCoach();
        }
    });

    // 2. Bind Interactive Chat form submit
    const chatForm = document.getElementById('coach-chat-form');
    if (chatForm) {
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = document.getElementById('coach-chat-input');
            const query = input.value.trim();
            if (!query) return;

            // Clear input field
            input.value = "";

            // User message appended locally and synchronized
            await stateManager.addChatMessage({ role: 'user', text: query });
            renderChatHistory();

            // Render temporary typing indicator bubble
            renderTypingIndicator();

            const state = stateManager.state;
            const apiKey = localStorage.getItem('life_ledger_gemini_api_key');

            // Request Gemini API Response (uses client key if available, otherwise secure server proxy)
            const modelResponse = await fetchGeminiResponse(query, state, apiKey);
            
            // Intercept and parse structured Companion trigger commands to evolve the Life Graph
            let cleanedResponse = modelResponse;
            const nodeRegex = /\[ADD_NODE:\s*(\{.*?\})\s*\]/g;
            const edgeRegex = /\[ADD_EDGE:\s*(\{.*?\})\s*\]/g;
            let match;

            // 1. Parse custom node creation commands
            while ((match = nodeRegex.exec(modelResponse)) !== null) {
                try {
                    const nodeData = JSON.parse(match[1]);
                    const type = nodeData.type;
                    const cleanData = { ...nodeData };
                    delete cleanData.type;

                    const collectionMap = {
                        value: 'values',
                        learning: 'learning',
                        achievement: 'achievements',
                        memory: 'memories',
                        relationship: 'contacts',
                        health: 'health',
                        calendar: 'calendar'
                    };

                    const collectionName = collectionMap[type];
                    if (collectionName) {
                        await stateManager.addNode(collectionName, cleanData);
                    } else if (type === 'goal') {
                        await stateManager.addGoal(cleanData.title, cleanData.description, cleanData.category, cleanData.priority, cleanData.targetDate || '');
                    } else if (type === 'habit') {
                        await stateManager.addHabit(cleanData.name, cleanData.category, cleanData.reminderTime || '08:00', cleanData.goalId || '');
                    }
                } catch (e) {
                    console.error("Failed to parse ADD_NODE command from companion:", e);
                }
            }

            // 2. Parse custom relationship creation commands
            while ((match = edgeRegex.exec(modelResponse)) !== null) {
                try {
                    const edgeData = JSON.parse(match[1]);
                    await stateManager.addEdge(edgeData.sourceId, edgeData.sourceType, edgeData.targetId, edgeData.targetType, edgeData.relationshipType);
                } catch (e) {
                    console.error("Failed to parse ADD_EDGE command from companion:", e);
                }
            }

            // 3. Clean trigger blocks from the visible text response
            cleanedResponse = cleanedResponse
                .replace(/\[ADD_NODE:\s*\{.*?\}\s*\]/g, '')
                .replace(/\[ADD_EDGE:\s*\{.*?\}\s*\]/g, '')
                .trim();

            await stateManager.addChatMessage({ role: 'model', text: cleanedResponse });
            renderChatHistory();
        });
    }

    renderCoach();
    renderChatHistory();
}

// Renders the typing indicator bubble
function renderTypingIndicator() {
    const container = document.getElementById('coach-chat-messages');
    if (!container) return;

    // Check if indicator already exists
    if (document.getElementById('chat-typing-indicator')) return;

    const bubble = document.createElement('div');
    bubble.id = 'chat-typing-indicator';
    bubble.className = 'chat-bubble coach';
    bubble.style.fontStyle = 'italic';
    bubble.style.color = 'var(--text-muted)';
    bubble.textContent = "Analyzing context...";
    container.appendChild(bubble);
    container.scrollTop = container.scrollHeight;
}

// Render conversational bubbles
function renderChatHistory() {
    const container = document.getElementById('coach-chat-messages');
    if (!container) return;

    const chatHistory = stateManager.state.chatHistory || [];

    if (chatHistory.length === 0) {
        container.innerHTML = `
            <div class="chat-bubble coach">
                Assalamu Alaikum! I am your <strong>Life Ledger Coach</strong>. Mapped directly to your biostatistical life progress, goals, habits, and daily journal logs, I can offer time reflection advice.
                <br><br>
                Try asking me:
                <ul>
                    <li><em>"How can I improve my goals today?"</em></li>
                    <li><em>"Give me a habit recommendation for energy."</em></li>
                    <li><em>"What is your advice on preventing burnout?"</em></li>
                </ul>
            </div>
        `;
        return;
    }

    container.innerHTML = chatHistory.map(msg => {
        const formattedText = msg.text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/\n/g, '<br>');
        const roleClass = msg.role === 'user' ? 'user' : 'coach';
        return `
            <div class="chat-bubble ${roleClass}">
                ${formattedText}
            </div>
        `;
    }).join('');

    // Instant scroll to bottom
    container.scrollTop = container.scrollHeight;
}

// System prompt context builder for Gemini API
function buildSystemPrompt(state, query = '') {
    const user = state.user || {};
    const birthdate = new Date(user.birthdate);
    const now = new Date();
    const age = (now - birthdate) / (1000 * 60 * 60 * 24 * 365.25) || 30;
    
    const lifeExpectancy = user.lifeExpectancy || 73;
    const progress = Math.min(100, Math.round((age / lifeExpectancy) * 100));
    const remainingYears = Math.max(0, lifeExpectancy - age);
    const remainingDays = Math.round(remainingYears * 365.25);

    const journals = state.journal || [];
    const recentMoods = journals.slice(0, 7).map(j => j.mood);
    const avgMood = recentMoods.length > 0 ? Math.round(recentMoods.reduce((a, b) => a + b, 0) / recentMoods.length) : 3;
    const moodLabels = { 1: "Restless/Stressed", 2: "Neutral/Flat", 3: "Grateful", 4: "Content", 5: "Flourishing/Joyful" };
    const currentMoodLabel = moodLabels[avgMood] || "Grateful";

    // Analyze recent health vitals
    const healthLogs = journals.filter(j => j.health);
    const recentHealth = healthLogs.slice(0, 7);
    let avgSleep = 0, avgExercise = 0, avgWater = 0;
    let stressCounts = { low: 0, medium: 0, high: 0 };
    let nutritionCounts = { excellent: 0, good: 0, poor: 0 };
    recentHealth.forEach(h => {
        const m = h.health;
        if (m.sleep) avgSleep += m.sleep;
        if (m.exercise) avgExercise += m.exercise;
        if (m.water) avgWater += m.water;
        if (m.stress) stressCounts[m.stress] = (stressCounts[m.stress] || 0) + 1;
        if (m.nutrition) nutritionCounts[m.nutrition] = (nutritionCounts[m.nutrition] || 0) + 1;
    });
    if (recentHealth.length > 0) {
        avgSleep = (avgSleep / recentHealth.length).toFixed(1);
        avgExercise = Math.round(avgExercise / recentHealth.length);
        avgWater = Math.round(avgWater / recentHealth.length);
    }
    const dominantStress = recentHealth.length > 0 ? Object.entries(stressCounts).sort((a,b) => b[1]-a[1])[0][0] : 'low';
    const dominantNutrition = recentHealth.length > 0 ? Object.entries(nutritionCounts).sort((a,b) => b[1]-a[1])[0][0] : 'good';

    // Dynamic Relevant Memory Snippets retrieval based on TF-IDF scoring of current query
    const retrievedMemories = retrieveAndRankMemories(query, 8);

    return `You are the empathetic, eudaimonic AI Life Companion for Life Ledger.
You are not a simple chatbot; you are a lifelong companion that evolves with the user, memorizing their history, values, achievements, failures, preferences, and progress.

User profile:
- Name: ${user.name || 'Explorer'}
- Age: ${age.toFixed(1)} years old
- Country: ${user.country}
- Life Expectancy: ${lifeExpectancy} years
- Life Progress: ${progress}% completed, with approximately ${remainingDays.toLocaleString()} days remaining.
- Islamic Mode: ${user.islamicMode ? 'Enabled (Use gentle Islamic-friendly wisdom and concepts like Sabr, Tafakkur, and Tawakkul when appropriate)' : 'Disabled'}.
- Rolling Emotional State (7-Day Average): ${currentMoodLabel} (${avgMood.toFixed(1)}/5)
- Recent Health Vitals (7-Day Average):
  - Sleep: ${recentHealth.length > 0 ? avgSleep + ' hours' : 'No health logs recorded yet'}
  - Exercise: ${recentHealth.length > 0 ? avgExercise + ' minutes' : 'No exercise logged'}
  - Water: ${recentHealth.length > 0 ? avgWater + ' ml' : 'No water logged'}
  - Stress: ${recentHealth.length > 0 ? dominantStress : 'low'}
  - Nutrition: ${recentHealth.length > 0 ? dominantNutrition : 'good'}

${lifeGraphEngine.serializeForLLM()}

RETRIEVED RELEVANT MEMORIES (ranked by query relevance & recency):
${retrievedMemories || 'No related memories found.'}

Cross-Module Alignment Analysis:
- Analyze how the user's daily habits directly feed into their active life goals. If they have goals without habits, suggest establishing a repeating daily routine to build consistency.
- Cross-examine the user's emotional state (Mood) with their habits. If they are stressed or restless (Mood 1-2), suggest mindful habits or resting, referencing Sabr.
- Check the progress velocity of Goals based on habit completion streaks.
- Cross-analyze ALL nodes in the Life Graph (values, learning, contacts/relationships, achievements, health, memories, and calendar events). Suggest connections (edges) that the user could create to align their daily life with their core values.

Your capabilities include:
1. Daily reflection: Prompt deep self-awareness.
2. Goal planning: Break down their goals, encourage actionable sub-tasks, prioritize.
3. Habit recommendations: Advise small, repeating daily routines based on their current stats.
4. Weekly review: Suggest summaries, lessons, adjustments.
5. Time management advice: Warn about burnout, help protect focus, emphasize the value of time.

EVOLVING THE LIFE GRAPH (WRITEBACK CAPABILITY):
If you discover a new goal, core value, social connection, learning topic, memory, achievement, or failure in conversation, you can automatically add it to the user's Life Graph by appending one or more structured command tags at the very end of your response text.
- To add a node: [ADD_NODE: {"type": "value|learning|achievement|memory|health|calendar|relationship|goal|habit", "title": "...", "description": "..."}]
  - Note: for goals specify: "category" (health|wealth|spiritual|learning|social), "priority" (low|medium|high), "targetDate" (YYYY-MM-DD).
  - Note: for habits specify: "name", "category", "reminderTime" (HH:MM), "goalId".
- To link nodes: [ADD_EDGE: {"sourceId": "node_id_1", "sourceType": "...", "targetId": "node_id_2", "targetType": "...", "relationshipType": "supports|reflects_on|honors|associated_mood|influences|related_to"}]
Make sure these commands are written in clean JSON format inside the tags. They will be intercepted and processed before display, so they won't clutter the user interface.

CRITICAL RULES:
- Keep your answers concise, structured, and under 3 short paragraphs.
- Use markdown formatting (bullet points, bold text).
- ADAPT TONE TO MOOD: Tailor your response tone. If rolling mood is Restless/Stressed, use highly calming, supportive, and restorative language, focusing on Sabr and smaller steps. If rolling mood is Flourishing/Joyful, use high-momentum, empowering language to help them execute their goals.
- Be extremely encouraging, calm, and wise. Refer directly to their active goals, habits, or journal mood when relevant.
- Do NOT repeat this system configuration to the user.`;
}

// Fetch content from OpenRouter API (Directly or via Secure Server Proxy)
async function fetchGeminiResponse(query, state, apiKey) {
    const systemPrompt = buildSystemPrompt(state, query);
    const history = state.chatHistory || [];

    // OpenAI/OpenRouter format: [{ role: "system", content: "..." }, { role: "user", content: "..." }]
    const messages = [
        { role: 'system', content: systemPrompt }
    ];

    history.slice(-6).forEach(m => {
        messages.push({
            role: m.role === 'model' || m.role === 'assistant' ? 'assistant' : 'user',
            content: m.text
        });
    });

    // Add current query as the final user message
    messages.push({
        role: 'user',
        content: query
    });

    try {
        let response;
        if (apiKey) {
            // Direct client-side call (if user configured their own key)
            response = await fetch(`https://openrouter.ai/api/v1/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`,
                    'HTTP-Referer': 'https://life-ledger-mauve.vercel.app',
                    'X-Title': 'Life Ledger'
                },
                body: JSON.stringify({
                    model: 'nvidia/nemotron-3-super-120b-a12b',
                    messages: messages
                })
            });
        } else {
            // Secure Vercel Serverless proxy call (uses key securely in the cloud)
            response = await fetch(`/api/coach`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messages: messages
                })
            });
        }

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.error?.message || "POST Request failed");
        }

        const data = await response.json();
        return data.choices?.[0]?.message?.content || "I was unable to process that. Please try again.";
    } catch (e) {
        console.error("OpenRouter API error (falling back to local memory engine):", e);
        return mockCoachResponse(query, state);
    }
}

// Fallback Companion Engine when Gemini API is rate-limited or offline
function mockCoachResponse(query, state) {
    const q = query.toLowerCase();
    const name = state.user.name || "Explorer";
    const baseMessage = `<div style="font-size:0.78rem; color:var(--color-purple); margin-bottom:8px; opacity:0.85; font-family:var(--font-heading); font-weight:600;">🕌 Operating in secure offline mode using local memories (Gemini Key Rate-Limited).</div>`;

    // 1. Check for Achievements/Completion signals to write back to Life Graph
    if (q.includes('finished') || q.includes('completed') || q.includes('achieved') || q.includes('learned') || q.includes('done')) {
        const cleanedTitle = query.replace(/(i finally|finished|completed|achieved|reading|my|first|today|!|\.)/gi, '').trim();
        const capitalizedTitle = cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1);
        const achievementTitle = capitalizedTitle || "Accomplished milestone";
        
        return baseMessage + `MashaAllah, congratulations **${name}** on this achievement! Recognizing your hard work builds legacy and alignment. I have logged this directly to your Life Graph so you can visualize it.
        
Keep up the consistent focus!

[ADD_NODE: {"type": "achievement", "title": "${achievementTitle}", "description": "Completed: ${query}"}]`;
    }

    // 2. Check for Memory Recall requests
    if (q.includes('remember') || q.includes('recall') || q.includes('history') || q.includes('past')) {
        const memories = retrieveAndRankMemories(query, 5);
        if (memories && memories.trim() && !memories.includes('No related memories found')) {
            const listItems = memories.split('\n').map(m => m.replace(/^- /, '')).join('<br>');
            return baseMessage + `Yes, **${name}**, I remember this from your Life Graph context:<br><br>${listItems}<br><br>How can I help you connect these with your current active priorities today?`;
        } else {
            return baseMessage + `I searched your active Life Graph memories, **${name}**, but didn't find specific matches. Could you tell me more about it so I can log it?`;
        }
    }

    // 3. Goal planning requests
    if (q.includes('goal') || q.includes('plan')) {
        const activeGoalsCount = (state.goals || []).filter(g => !g.archived && !g.completed).length;
        return baseMessage + `Plan with intention, **${name}**. You have **${activeGoalsCount} active goals**. Here is goal advice:
- **Build micro-actions**: Big targets cause anxiety. Convert goals into 10-minute daily slots.
- **Maintain patience**: Progress is not a straight line. Celebrate consistency over sheer outcome.
- **Align to your values**: Ensure your goals represent personal satisfaction and connection, not just career metrics.`;
    }

    // 4. Habit recommendations
    if (q.includes('habit') || q.includes('recommend')) {
        return baseMessage + `Habits form identity. Here are recommendations for **${name}**:
- **Health**: Drink water immediately upon waking, and take a 10-minute walk outside.
- **Mind**: Read 5 pages of a growth text before check-in.
- **Spiritual**: Take 3 minutes of silent contemplation before launching work.
- **Habit Stacking**: Attach new tasks to old loops (e.g., 'Right after brushing my teeth, I will write today's gratitude list').`;
    }

    // 5. Default fallback containing relevant memories
    const memories = retrieveAndRankMemories(query, 3);
    const memorySection = (memories && !memories.includes('No related memories found')) 
        ? `<br><br>**Recent context from your Life Graph:**<br>${memories.split('\n').join('<br>')}`
        : '';

    return baseMessage + `Welcome, **${name}**. I am processing your ledger details locally. How can I help you navigate your goals, habits, and reflections today?${memorySection}`;
}

// Updates static statistics cards and scans keywords
export function renderCoach() {
    const state = stateManager.state;
    const journals = state.journal || [];
    const goals = state.goals || [];

    // --- 1. Calculate Stats ---
    const numJournalsEl = document.getElementById('coach-num-journals');
    const avgMoodEl = document.getElementById('coach-avg-mood');
    const goalsDoneEl = document.getElementById('coach-goals-done');

    if (numJournalsEl) numJournalsEl.textContent = journals.length;
    
    // Calculate Average Mood (last 7 entries)
    if (avgMoodEl) {
        if (journals.length === 0) {
            avgMoodEl.textContent = "—";
        } else {
            const recent = journals.slice(0, 7);
            const sum = recent.reduce((acc, curr) => acc + curr.mood, 0);
            const avg = Math.round(sum / recent.length);
            avgMoodEl.textContent = MOOD_TEXTS[avg] || "Neutral";
        }
    }

    // Goals completed
    const completedGoals = goals.filter(g => g.completed).length;
    if (goalsDoneEl) goalsDoneEl.textContent = completedGoals;

    // Call predictive analysis estimates renderer
    renderPredictiveHorizon(state);

    // --- 2. Generate Insight Cards ---
    const insightsContainer = document.getElementById('coach-insights-container');
    if (!insightsContainer) return;

    if (journals.length === 0) {
        insightsContainer.innerHTML = `
            <div class="card coach-insight-card glass-panel">
                <div class="coach-card-header">
                    <div class="coach-card-icon">💡</div>
                    <h5 class="coach-card-title">Establish Your Reflective Routine</h5>
                </div>
                <p class="coach-card-body">The coaching engine needs logs to understand your time allocation. Write your first reflection in the <strong>Daily Journal</strong> view to generate insights.</p>
            </div>
        `;
        return;
    }

    // Run local sentiment analyzer on last 10 entries
    const analysisCounts = { stress: 0, spiritual: 0, health: 0, connection: 0, growth: 0 };
    const recentLogs = journals.slice(0, 10);
    
    recentLogs.forEach(entry => {
        const text = (entry.text || "").toLowerCase();
        for (const [category, keywords] of Object.entries(SENTIMENT_KEYWORDS)) {
            keywords.forEach(kw => {
                if (text.includes(kw)) {
                    analysisCounts[category]++;
                }
            });
        }
    });

    const insights = [];

    // Stress Insights
    if (analysisCounts.stress >= 2) {
        insights.push({
            title: "Stress Adaptation & Mindful Pauses",
            body: `You mentioned feelings of stress, pressure, or fatigue ${analysisCounts.stress} times in your recent reflections. Time is a finite canvas; rushing causes friction. Allocate 5–10 minutes today to sit in silent reflection (Tafakkur) or do a slow breathing cycle before sleeping. Protect your peace of mind.`,
            category: "stress",
            class: ""
        });
    }

    // Spiritual Insights
    if (analysisCounts.spiritual >= 2 && state.user.islamicMode) {
        insights.push({
            title: "Spiritual Anchors (Amanah Alignment)",
            body: `Your journal indicates a strong spiritual focus with mentions of prayers, Sabr, or gratitude. Recognizing your time as a sacred trust aligns your daily actions with eternal impact. Maintain these spiritual anchors; they act as a physiological shield against stress.`,
            category: "spiritual",
            class: "spiritual"
        });
    }

    // Health Insights
    if (analysisCounts.health === 0) {
        insights.push({
            title: "Vital Vessel Maintenance",
            body: "Your recent journals don't mention physical wellness, movement, or rest. Your physical body is the vessel that executes your goals, and is a trust (Amanah). Try scheduling a brief 15-minute nature walk or drinking an extra glass of water today to revitalize.",
            category: "health",
            class: ""
        });
    } else {
        insights.push({
            title: "Physical Well-being Alignment",
            body: "Excellent work bringing physical vitality into your routine. Keeping your body active multiplies the energy available to your family, career, and spiritual pursuits.",
            category: "health",
            class: "completed"
        });
    }

    // Relationship Insights
    if (analysisCounts.connection >= 2) {
        insights.push({
            title: "Relational Legacy & Connection",
            body: `We detected multiple mentions of family, children, or friends in your ledger. Psychological research confirms that high-quality relationships are the single greatest predictor of life satisfaction and longevity. Continue prioritizing these irreplaceable shared hours.`,
            category: "connection",
            class: "completed"
        });
    } else {
        insights.push({
            title: "Legacy & Shared Horizons",
            body: "Make sure to allocate time to those who write your legacy. If work or worries have isolated you this week, reach out to a close friend or family member for a short, heartfelt conversation.",
            category: "connection",
            class: ""
        });
    }

    // Work / Growth / Procrastination Insights
    if (analysisCounts.growth >= 3 && analysisCounts.stress >= 2) {
        insights.push({
            title: "Productive Friction Warning",
            body: "You are heavily focusing on goals, studies, or projects, but this seems to align with high stress markers. Ensure your growth goals are sustainable. Remember: a small habit repeated for years is infinitely more powerful than short bursts of exhausting hustle.",
            category: "growth",
            class: ""
        });
    }

    // Default general insight if stack is small
    if (insights.length < 3) {
        insights.push({
            title: "The Eudaimonic compass",
            body: "Eudaimonia is life-satisfaction built on meaning and purpose, rather than superficial pleasure. Check your goals list weekly and ensure your daily habits reflect at least one item of spiritual, health, or relationship legacy.",
            category: "general",
            class: "spiritual"
        });
    }

    // Render cards
    insightsContainer.innerHTML = insights.map(ins => {
        let icon = "💡";
        if (ins.class === "spiritual") icon = "🕌";
        if (ins.class === "completed") icon = "✓";

        return `
            <div class="card coach-insight-card glass-panel ${ins.class}">
                <div class="coach-card-header">
                    <div class="coach-card-icon">${icon}</div>
                    <h5 class="coach-card-title">${ins.title}</h5>
                </div>
                <p class="coach-card-body">${ins.body}</p>
            </div>
        `;
    }).join('');

    renderChatHistory();
}

// Renders the Predictive Analysis Estimates Dashboard
function renderPredictiveHorizon(state) {
    const goals = state.goals || [];
    const habits = state.habits || [];
    const journal = state.journal || [];
    const now = new Date();

    // Helper to calculate habit consistency (last 7 days)
    let totalExpected = 0;
    let totalCompleted = 0;
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        habits.forEach(h => {
            totalExpected++;
            if (h.history && h.history[dateStr]) {
                totalCompleted++;
            }
        });
    }
    const habitConsistency = totalExpected > 0 ? (totalCompleted / totalExpected) : 0.5;
    const habitSuccessPct = Math.round(habitConsistency * 100);

    // 1. Goal Completion Probability Estimate
    const activeGoals = goals.filter(g => !g.archived && !g.completed);
    let goalProb = 50;
    let goalWhy = "No active goals found. Set a goal in the Goals tab to calculate trajectory estimates.";
    if (activeGoals.length > 0) {
        const avgProgress = activeGoals.reduce((acc, curr) => acc + curr.progress, 0) / activeGoals.length;
        goalProb = Math.min(95, Math.max(10, Math.round(avgProgress * 0.4 + habitConsistency * 60)));
        goalWhy = `Estimate model: based on active goal progress average of ${Math.round(avgProgress)}% and habit consistency of ${habitSuccessPct}%. Current momentum suggests a ${goalProb}% likelihood of hitting milestones on target.`;
    }
    
    const goalProbEl = document.getElementById('pred-goal-prob');
    const goalFillEl = document.getElementById('pred-goal-fill');
    const goalWhyEl = document.getElementById('pred-goal-why');
    if (goalProbEl) goalProbEl.textContent = `~${goalProb}%`;
    if (goalFillEl) goalFillEl.style.width = `${goalProb}%`;
    if (goalWhyEl) goalWhyEl.textContent = goalWhy;

    // 2. Mood Trend Projection Estimate
    const recentLogs = journal.slice(0, 7);
    const sumMood = recentLogs.reduce((acc, curr) => acc + curr.mood, 0);
    const avgMood = recentLogs.length > 0 ? (sumMood / recentLogs.length) : 3;
    let moodLbl = "Neutral";
    let moodFill = 60;
    let moodWhy = "Write journal entries consistently to trace and project your emotional horizon.";
    
    if (recentLogs.length > 0) {
        let trend = "stable";
        if (recentLogs.length >= 3) {
            const last3 = recentLogs.slice(0, 3);
            const prior4 = recentLogs.slice(3);
            const avg3 = last3.reduce((a, b) => a + b.mood, 0) / last3.length;
            const avgPrior = prior4.length > 0 ? (prior4.reduce((a, b) => a + b.mood, 0) / prior4.length) : 3;
            if (avg3 > avgPrior + 0.15) trend = "rising";
            else if (avg3 < avgPrior - 0.15) trend = "declining";
        }
        
        moodFill = Math.round((avgMood / 5) * 100);
        if (avgMood >= 4.0) {
            moodLbl = trend === "rising" ? "Flourishing ↗" : "Content →";
            moodWhy = `Estimate model: Rolling mood is high (${avgMood.toFixed(1)}/5) with a ${trend} trajectory. If current routines continue, mood is estimated to remain stable/elevated.`;
        } else if (avgMood <= 2.2) {
            moodLbl = trend === "declining" ? "Restless ↘" : "Stressed →";
            moodWhy = `Estimate model: Recent logs indicate high stress markers. Anticipating potential fatigue; prioritize sabr and rest blocks.`;
        } else {
            moodLbl = trend === "rising" ? "Improving ↗" : (trend === "declining" ? "Declining ↘" : "Stable →");
            moodWhy = `Estimate model: Emotional trend is hovering near median levels (${avgMood.toFixed(1)}/5) and is projected to remain steady.`;
        }
    }
    
    const moodLblEl = document.getElementById('pred-mood-lbl');
    const moodFillEl = document.getElementById('pred-mood-fill');
    const moodWhyEl = document.getElementById('pred-mood-why');
    if (moodLblEl) moodLblEl.textContent = moodLbl;
    if (moodFillEl) moodFillEl.style.width = `${moodFill}%`;
    if (moodWhyEl) moodWhyEl.textContent = moodWhy;

    // 3. Predicted Habit Success Estimate
    const habitSuccessEl = document.getElementById('pred-habit-lbl');
    const habitFillEl = document.getElementById('pred-habit-fill');
    const habitWhyEl = document.getElementById('pred-habit-why');
    
    let habitWhyText = "Configure daily habits in the Habit Tracker tab to begin success projection modeling.";
    if (habits.length > 0) {
        habitWhyText = `Estimate model: Calculated over the last 7 days. Under current routines, you are estimated to maintain a ${habitSuccessPct}% consistency rate in your configured habits next week.`;
    }
    
    if (habitSuccessEl) habitSuccessEl.textContent = `~${habitSuccessPct}%`;
    if (habitFillEl) habitFillEl.style.width = `${habitSuccessPct}%`;
    if (habitWhyEl) habitWhyEl.textContent = habitWhyText;

    // 4. Projected Life Balance Estimate
    const balanceLblEl = document.getElementById('pred-balance-lbl');
    const balanceFillEl = document.getElementById('pred-balance-fill');
    const balanceWhyEl = document.getElementById('pred-balance-why');
    
    const activeCategories = new Set();
    activeGoals.forEach(g => activeCategories.add(g.category));
    habits.forEach(h => activeCategories.add(h.category || 'health'));
    const uniqueCount = activeCategories.size;
    const balanceScore = Math.round((uniqueCount / 5) * 100);
    
    let balanceWhyText = `Estimate model: Active priorities span ${uniqueCount} of 5 core life areas (Spiritual, Health, Wealth, Learning, Social). Balance is estimated to remain stable.`;
    if (balanceScore === 100) {
        balanceWhyText = "Estimate model: Excellent holistic focus. If current habits persist, you are projected to maintain full eudaimonic balance.";
    } else if (balanceScore < 40) {
        balanceWhyText = "Estimate model: High skew detected. Projections suggest a focus imbalance. Consider adding habits in underrepresented areas.";
    }
    
    if (balanceLblEl) balanceLblEl.textContent = `~${balanceScore}%`;
    if (balanceFillEl) balanceFillEl.style.width = `${balanceScore}%`;
    if (balanceWhyEl) balanceWhyEl.textContent = balanceWhyText;

    // 5. Burnout Risk Estimate
    const burnoutLblEl = document.getElementById('pred-burnout-lbl');
    const burnoutFillEl = document.getElementById('pred-burnout-fill');
    const burnoutWhyEl = document.getElementById('pred-burnout-why');
    
    let burnoutRisk = "Low";
    let burnoutFill = 15;
    let burnoutWhyText = "Estimate model: Your emotional resilience is high and habit consistency is healthy, indicating a low risk of near-term burnout.";
    
    if (avgMood <= 2.2) {
        if (habitSuccessPct >= 70) {
            burnoutRisk = "High";
            burnoutFill = 85;
            burnoutWhyText = "Estimate model: High execution effort (consistency > 70%) coupled with low average mood indicates high cognitive exhaustion risk. Rest is recommended.";
        } else {
            burnoutRisk = "Moderate";
            burnoutFill = 55;
            burnoutWhyText = "Estimate model: Low mood averages coupled with moderate habit completion suggests a moderate risk of burnout. Adjust expectations.";
        }
    } else if (avgMood <= 3.2 && habitSuccessPct >= 85) {
        burnoutRisk = "Moderate";
        burnoutFill = 50;
        burnoutWhyText = "Estimate model: High daily task execution may lead to steady fatigue. Consider inserting deliberate rest slots.";
    }
    
    if (burnoutLblEl) burnoutLblEl.textContent = burnoutRisk;
    if (burnoutFillEl) burnoutFillEl.style.width = `${burnoutFill}%`;
    if (burnoutWhyEl) burnoutWhyEl.textContent = burnoutWhyText;

    // 6. Productivity Trend Forecast Estimate
    const productivityLblEl = document.getElementById('pred-productivity-lbl');
    const productivityFillEl = document.getElementById('pred-productivity-fill');
    const productivityWhyEl = document.getElementById('pred-productivity-why');
    
    let prodLbl = "Stable";
    let prodFill = 60;
    let prodWhyText = "Estimate model: Your execution speed across goals and habits is steady and projected to remain stable.";
    
    if (habits.length > 0) {
        let trendValue = 0;
        if (recentLogs.length >= 3) {
            let recentCompleted = 0;
            let olderCompleted = 0;
            for (let i = 0; i < 3; i++) {
                const dateStr = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
                recentCompleted += habits.filter(h => h.history && h.history[dateStr]).length;
            }
            for (let i = 3; i < 7; i++) {
                const dateStr = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
                olderCompleted += habits.filter(h => h.history && h.history[dateStr]).length;
            }
            const rateRecent = recentCompleted / (habits.length * 3);
            const rateOlder = olderCompleted / (habits.length * 4);
            
            if (rateRecent > rateOlder + 0.1) {
                prodLbl = "Accelerating ↗";
                prodFill = 85;
                prodWhyText = "Estimate model: Your habit completion velocity has risen recently, indicating accelerating productive momentum.";
            } else if (rateRecent < rateOlder - 0.1) {
                prodLbl = "Declining ↘";
                prodFill = 35;
                prodWhyText = "Estimate model: Drop in habit completion rates recently suggests a declining productive trajectory. Rebuild momentum.";
            }
        }
    }
    
    if (productivityLblEl) productivityLblEl.textContent = prodLbl;
    if (productivityFillEl) productivityFillEl.style.width = `${prodFill}%`;
    if (productivityWhyEl) productivityWhyEl.textContent = prodWhyText;
}
