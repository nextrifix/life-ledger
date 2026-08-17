// Life Ledger State Management & Firebase Firestore Syncing

// Country-based biostatistical average life expectancies (WHO data guidelines)
export const COUNTRY_LIFE_EXPECTANCY = {
    "JP": { name: "Japan", age: 84.3 },
    "CH": { name: "Switzerland", age: 83.4 },
    "KR": { name: "South Korea", age: 83.3 },
    "SG": { name: "Singapore", age: 83.2 },
    "ES": { name: "Spain", age: 83.2 },
    "AU": { name: "Australia", age: 83.0 },
    "IT": { name: "Italy", age: 83.0 },
    "FR": { name: "France", age: 82.5 },
    "CA": { name: "Canada", age: 81.7 },
    "GB": { name: "United Kingdom", age: 80.9 },
    "DE": { name: "Germany", age: 80.9 },
    "AE": { name: "United Arab Emirates", age: 78.7 },
    "CN": { name: "China", age: 77.4 },
    "US": { name: "United States", age: 77.3 },
    "BR": { name: "Brazil", age: 76.2 },
    "SA": { name: "Saudi Arabia", age: 75.4 },
    "MX": { name: "Mexico", age: 75.4 },
    "TR": { name: "Turkey", age: 75.0 },
    "RU": { name: "Russia", age: 71.3 },
    "EG": { name: "Egypt", age: 70.2 },
    "ID": { name: "Indonesia", age: 67.6 },
    "IN": { name: "India", age: 67.2 },
    "PK": { name: "Pakistan", age: 66.1 },
    "ZA": { name: "South Africa", age: 62.3 },
    "NG": { name: "Nigeria", age: 52.7 },
    "GLOBAL": { name: "Global Average", age: 73.0 }
};

const LOCAL_STORAGE_KEY = "life_ledger_state";

// Default initial state
const defaultState = {
    user: {
        name: "",
        birthdate: "",
        gender: "unspecified",
        country: "GLOBAL",
        lifeExpectancy: 73.0,
        islamicMode: true,
        onboardingCompleted: false
    },
    goals: [],
    habits: [],
    journal: [],
    chatHistory: [],
    health: [],
    calendar: [],
    contacts: [],
    learning: [],
    achievements: [],
    memories: [],
    values: [],
    edges: [],
    ai_reports: [],
    outbox: []
};

// Firestore variables
let db = null;
let firebaseInitialized = false;
let unsubscribers = { goals: null, habits: null, journal: null, chat: null, profile: null, health: null, calendar: null, contacts: null, learning: null, achievements: null, memories: null, values: null, edges: null, reports: null };

export function getClientUuid() {
    if (typeof stateManager !== 'undefined' && stateManager.currentUser) {
        return stateManager.currentUser.uid;
    }
    let clientUuid = localStorage.getItem('life_ledger_client_uuid');
    if (!clientUuid) {
        clientUuid = 'user_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
        localStorage.setItem('life_ledger_client_uuid', clientUuid);
    }
    return clientUuid;
}

// Default fallback Firebase config (public configurations for all users)
const DEFAULT_FIREBASE_CONFIG = {
    projectId: "life-ledger-97314",
    apiKey: "AIzaSyDs5yOgOpCsZwjRlCecBUq_ypdeAoPioVw",
    appId: "1:1034703609022:web:37cd6f2901a07e9c7a52ef"
};

// Attempt to initialize Firebase Firestore and Auth
export async function initFirebase() {
    const projectId = localStorage.getItem('life_ledger_fb_project_id') || DEFAULT_FIREBASE_CONFIG.projectId;
    const apiKey = localStorage.getItem('life_ledger_fb_api_key') || DEFAULT_FIREBASE_CONFIG.apiKey;
    const appId = localStorage.getItem('life_ledger_fb_app_id') || DEFAULT_FIREBASE_CONFIG.appId;

    if (!projectId || !apiKey || !appId) {
        console.log("Firebase keys not set. Running in local fallback mode.");
        return false;
    }

    try {
        console.log("Loading Firebase SDKs dynamically...");
        const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
        const { getFirestore, collection, onSnapshot, query, orderBy, doc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        const { getAuth, onAuthStateChanged } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        
        const firebaseConfig = {
            apiKey,
            authDomain: `${projectId}.firebaseapp.com`,
            projectId,
            storageBucket: `${projectId}.appspot.com`,
            appId
        };
        
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        firebaseInitialized = true;
        console.log("Firebase Firestore connected successfully!");
        
        // Setup Auth
        stateManager.auth = getAuth(app);
        const fs = { collection, onSnapshot, query, orderBy, doc };
        
        onAuthStateChanged(stateManager.auth, (user) => {
            stateManager.currentUser = user;
            if (user) {
                console.log("Firebase Auth User logged in:", user.uid);
                triggerMigrationCheck(user.uid);
            } else {
                console.log("Firebase Auth User logged out.");
                stateManager.saveOffline();
                stateManager.notify();
            }
            
            // Pivot listeners
            setupFirestoreSync(fs);
            
            // Alert navigation router
            if (window.routerNavigate) {
                window.routerNavigate();
            }
        });
        
        return true;
    } catch (e) {
        console.error("Firebase dynamic initialization failed:", e);
        return false;
    }
}

function setupFirestoreSync(fs) {
    const clientUuid = getClientUuid();

    // Clean active listeners
    if (unsubscribers.goals) unsubscribers.goals();
    if (unsubscribers.habits) unsubscribers.habits();
    if (unsubscribers.journal) unsubscribers.journal();
    if (unsubscribers.chat) unsubscribers.chat();
    if (unsubscribers.profile) unsubscribers.profile();
    if (unsubscribers.health) unsubscribers.health();
    if (unsubscribers.calendar) unsubscribers.calendar();
    if (unsubscribers.contacts) unsubscribers.contacts();
    if (unsubscribers.learning) unsubscribers.learning();
    if (unsubscribers.achievements) unsubscribers.achievements();
    if (unsubscribers.memories) unsubscribers.memories();
    if (unsubscribers.values) unsubscribers.values();
    if (unsubscribers.edges) unsubscribers.edges();

    // 1. Sync Goals in real time
    const goalsRef = fs.collection(db, 'users', clientUuid, 'goals');
    const goalsQuery = fs.query(goalsRef, fs.orderBy('createdAt', 'desc'));
    unsubscribers.goals = fs.onSnapshot(goalsQuery, (snapshot) => {
        const rawGoals = [];
        snapshot.forEach((doc) => {
            rawGoals.push({ id: doc.id, ...doc.data() });
        });
        stateManager.state.goals = evaluateJourneys(rawGoals);
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => {
        console.error("Goals sync error:", error);
    });

    // 2. Sync Habits in real time
    const habitsRef = fs.collection(db, 'users', clientUuid, 'habits');
    const habitsQuery = fs.query(habitsRef, fs.orderBy('createdAt', 'desc'));
    unsubscribers.habits = fs.onSnapshot(habitsQuery, (snapshot) => {
        const habits = [];
        snapshot.forEach((doc) => {
            habits.push({ id: doc.id, ...doc.data() });
        });
        stateManager.state.habits = habits;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => {
        console.error("Habits sync error:", error);
    });

    // 3. Sync Journal in real time
    const journalRef = fs.collection(db, 'users', clientUuid, 'journal');
    const journalQuery = fs.query(journalRef, fs.orderBy('date', 'desc'));
    unsubscribers.journal = fs.onSnapshot(journalQuery, (snapshot) => {
        const journal = [];
        snapshot.forEach((doc) => {
            journal.push({ id: doc.id, ...doc.data() });
        });
        stateManager.state.journal = journal;
        
        // Calculate rolling mood
        const recent = journal.slice(0, 7);
        const sum = recent.reduce((acc, curr) => acc + curr.mood, 0);
        stateManager.state.user.currentMood = recent.length > 0 ? Math.round(sum / recent.length) : 3;

        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => {
        console.error("Journal sync error:", error);
    });

    // 4. Sync Chat in real time
    const chatRef = fs.collection(db, 'users', clientUuid, 'chat');
    const chatQuery = fs.query(chatRef, fs.orderBy('timestamp', 'asc'));
    unsubscribers.chat = fs.onSnapshot(chatQuery, (snapshot) => {
        const chat = [];
        snapshot.forEach((doc) => {
            chat.push({ id: doc.id, ...doc.data() });
        });
        stateManager.state.chatHistory = chat;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => {
        console.error("Chat sync error:", error);
    });

    // 5. Sync Profile in real time
    const profileRef = fs.doc(db, 'users', clientUuid, 'profile', 'userData');
    unsubscribers.profile = fs.onSnapshot(profileRef, (docSnap) => {
        if (docSnap.exists()) {
            stateManager.state.user = { ...stateManager.state.user, ...docSnap.data() };
            stateManager.saveOffline();
            stateManager.notify();
        }
    }, (error) => {
        console.error("Profile sync error:", error);
    });

    // 6. Sync Health in real time
    const healthRef = fs.collection(db, 'users', clientUuid, 'health');
    unsubscribers.health = fs.onSnapshot(healthRef, (snapshot) => {
        const health = [];
        snapshot.forEach((doc) => { health.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.health = health;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Health sync error:", error); });

    // 7. Sync Calendar in real time
    const calendarRef = fs.collection(db, 'users', clientUuid, 'calendar');
    unsubscribers.calendar = fs.onSnapshot(calendarRef, (snapshot) => {
        const calendar = [];
        snapshot.forEach((doc) => { calendar.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.calendar = calendar;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Calendar sync error:", error); });

    // 8. Sync Contacts (Relationships) in real time
    const contactsRef = fs.collection(db, 'users', clientUuid, 'contacts');
    unsubscribers.contacts = fs.onSnapshot(contactsRef, (snapshot) => {
        const contacts = [];
        snapshot.forEach((doc) => { contacts.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.contacts = contacts;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Contacts sync error:", error); });

    // 9. Sync Learning in real time
    const learningRef = fs.collection(db, 'users', clientUuid, 'learning');
    unsubscribers.learning = fs.onSnapshot(learningRef, (snapshot) => {
        const learning = [];
        snapshot.forEach((doc) => { learning.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.learning = learning;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Learning sync error:", error); });

    // 10. Sync Achievements in real time
    const achievementsRef = fs.collection(db, 'users', clientUuid, 'achievements');
    unsubscribers.achievements = fs.onSnapshot(achievementsRef, (snapshot) => {
        const achievements = [];
        snapshot.forEach((doc) => { achievements.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.achievements = achievements;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Achievements sync error:", error); });

    // 11. Sync Memories in real time
    const memoriesRef = fs.collection(db, 'users', clientUuid, 'memories');
    unsubscribers.memories = fs.onSnapshot(memoriesRef, (snapshot) => {
        const memories = [];
        snapshot.forEach((doc) => { memories.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.memories = memories;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Memories sync error:", error); });

    // 12. Sync Values in real time
    const valuesRef = fs.collection(db, 'users', clientUuid, 'values');
    unsubscribers.values = fs.onSnapshot(valuesRef, (snapshot) => {
        const values = [];
        snapshot.forEach((doc) => { values.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.values = values;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Values sync error:", error); });

    // 13. Sync Graph Edges in real time
    const edgesRef = fs.collection(db, 'users', clientUuid, 'graph_edges');
    unsubscribers.edges = fs.onSnapshot(edgesRef, (snapshot) => {
        const edges = [];
        snapshot.forEach((doc) => { edges.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.edges = edges;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Edges sync error:", error); });

    // 14. Sync AI Reports in real time
    const reportsRef = fs.collection(db, 'users', clientUuid, 'ai_reports');
    unsubscribers.reports = fs.onSnapshot(reportsRef, (snapshot) => {
        const reports = [];
        snapshot.forEach((doc) => { reports.push({ id: doc.id, ...doc.data() }); });
        stateManager.state.ai_reports = reports;
        stateManager.saveOffline();
        stateManager.notify();
    }, (error) => { console.error("Reports sync error:", error); });

    // Try replaying any queued offline writes
    setTimeout(() => {
        stateManager.replayOutbox();
    }, 1000);
}

// Data Migration Handlers
async function triggerMigrationCheck(uid) {
    const migrationFlag = `life_ledger_migrated_${uid}`;
    if (localStorage.getItem(migrationFlag)) {
        return; // Already migrated
    }

    const localState = stateManager.state;
    // Check if local goals, habits or journal has actual data (exclude empty defaults)
    const hasLocalData = localState.goals.length > 0 || localState.habits.length > 0 || localState.journal.length > 0;

    if (!hasLocalData) {
        localStorage.setItem(migrationFlag, 'true');
        return;
    }

    // Show migration overlay
    const migrationModal = document.getElementById('migration-modal');
    if (migrationModal) {
        migrationModal.classList.add('active');
        
        const btnMerge = document.getElementById('btn-migrate-merge');
        const btnReplace = document.getElementById('btn-migrate-replace');
        const btnKeep = document.getElementById('btn-migrate-keep');

        const resolveMigration = async (mode) => {
            migrationModal.classList.remove('active');
            localStorage.setItem(migrationFlag, 'true');
            
            if (mode === 'merge') {
                await performDataMerge(uid);
            } else if (mode === 'replace') {
                await performDataReplace(uid);
            } else if (mode === 'keep') {
                await performDataKeep(uid);
            }
        };

        btnMerge.onclick = () => resolveMigration('merge');
        btnReplace.onclick = () => resolveMigration('replace');
        btnKeep.onclick = () => resolveMigration('keep');
    }
}

async function performDataMerge(uid) {
    console.log("Merging local data with cloud...");
    try {
        const { getDocs, setDoc, doc, collection } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        
        // 1. Merge Goals
        const goalsSnapshot = await getDocs(collection(db, 'users', uid, 'goals'));
        const cloudGoals = [];
        goalsSnapshot.forEach(docSnap => cloudGoals.push({ id: docSnap.id, ...docSnap.data() }));

        const localGoals = stateManager.state.goals;
        for (const localGoal of localGoals) {
            const exists = cloudGoals.some(cg => cg.id === localGoal.id || cg.title === localGoal.title);
            if (!exists) {
                const goalId = localGoal.id || 'goal_' + Math.random().toString(36).substring(2, 11);
                const cleanGoal = { ...localGoal };
                delete cleanGoal.id;
                await setDoc(doc(db, 'users', uid, 'goals', goalId), cleanGoal);
            }
        }

        // 2. Merge Habits
        const habitsSnapshot = await getDocs(collection(db, 'users', uid, 'habits'));
        const cloudHabits = [];
        habitsSnapshot.forEach(docSnap => cloudHabits.push({ id: docSnap.id, ...docSnap.data() }));

        const localHabits = stateManager.state.habits;
        for (const localHabit of localHabits) {
            const exists = cloudHabits.some(ch => ch.id === localHabit.id || ch.name === localHabit.name);
            if (!exists) {
                const habitId = localHabit.id || 'habit_' + Math.random().toString(36).substring(2, 11);
                const cleanHabit = { ...localHabit };
                delete cleanHabit.id;
                await setDoc(doc(db, 'users', uid, 'habits', habitId), cleanHabit);
            }
        }

        // 3. Merge Journal
        const journalSnapshot = await getDocs(collection(db, 'users', uid, 'journal'));
        const cloudJournal = [];
        journalSnapshot.forEach(docSnap => cloudJournal.push({ id: docSnap.id, ...docSnap.data() }));

        const localJournal = stateManager.state.journal;
        for (const localEntry of localJournal) {
            const exists = cloudJournal.some(cj => cj.date.startsWith(localEntry.date.substring(0, 10)));
            if (!exists) {
                const journalId = localEntry.id || 'entry_' + Math.random().toString(36).substring(2, 11);
                const cleanEntry = { ...localEntry };
                delete cleanEntry.id;
                await setDoc(doc(db, 'users', uid, 'journal', journalId), cleanEntry);
            }
        }
        
        // Sync profile
        await setDoc(doc(db, 'users', uid, 'profile', 'userData'), stateManager.state.user);
        console.log("Merge completed successfully!");
    } catch (e) {
        console.error("Migration Merge error:", e);
    }
}

async function performDataReplace(uid) {
    console.log("Replacing cloud data with local...");
    try {
        const { setDoc, doc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        
        for (const goal of stateManager.state.goals) {
            const goalId = goal.id || 'goal_' + Math.random().toString(36).substring(2, 11);
            const clean = { ...goal };
            delete clean.id;
            await setDoc(doc(db, 'users', uid, 'goals', goalId), clean);
        }

        for (const habit of stateManager.state.habits) {
            const habitId = habit.id || 'habit_' + Math.random().toString(36).substring(2, 11);
            const clean = { ...habit };
            delete clean.id;
            await setDoc(doc(db, 'users', uid, 'habits', habitId), clean);
        }

        for (const entry of stateManager.state.journal) {
            const entryId = entry.id || 'entry_' + Math.random().toString(36).substring(2, 11);
            const clean = { ...entry };
            delete clean.id;
            await setDoc(doc(db, 'users', uid, 'journal', entryId), clean);
        }

        await setDoc(doc(db, 'users', uid, 'profile', 'userData'), stateManager.state.user);
        console.log("Replace completed successfully!");
    } catch (e) {
        console.error("Migration Replace error:", e);
    }
}

async function performDataKeep(uid) {
    console.log("Keeping cloud only, resetting local buffers...");
    stateManager.state.goals = [];
    stateManager.state.habits = [];
    stateManager.state.journal = [];
    stateManager.saveOffline();
    stateManager.notify();
}

// Lightweight Cipher Obfuscation/De-obfuscation to protect user journal & health privacy in localStorage
function obfuscate(str) {
    if (!str) return '';
    try {
        const enc = btoa(encodeURIComponent(str));
        return enc.split('').reverse().join('');
    } catch (e) {
        return str;
    }
}

function deobfuscate(str) {
    if (!str) return '';
    try {
        const rev = str.split('').reverse().join('');
        return decodeURIComponent(atob(rev));
    } catch (e) {
        return str;
    }
}

export function evaluateJourneys(goals) {
    const now = new Date();
    return (goals || []).map(goal => {
        if (!goal.isJourney) {
            // Sensible defaults for backward compatibility
            return {
                ...goal,
                isJourney: false,
                journeyStatus: goal.completed ? 'Completed' : (goal.archived ? 'Archived' : 'Active'),
                liveRemainingText: goal.completed ? 'Completed' : 'Active'
            };
        }

        // Calculate end date based on start date, delay, and duration
        const start = new Date(goal.startDate || now.toISOString().split('T')[0]);
        const startWithDelay = new Date(start);
        const delayDays = parseInt(goal.delay) || 0;
        startWithDelay.setDate(startWithDelay.getDate() + delayDays);

        const durationVal = parseInt(goal.duration) || 30;
        const durationUnit = goal.durationUnit || 'days';
        const end = new Date(startWithDelay);

        if (durationUnit === 'days') {
            end.setDate(end.getDate() + durationVal);
        } else if (durationUnit === 'weeks') {
            end.setDate(end.getDate() + durationVal * 7);
        } else if (durationUnit === 'months') {
            end.setMonth(end.getMonth() + durationVal);
        } else if (durationUnit === 'years') {
            end.setFullYear(end.getFullYear() + durationVal);
        }

        const calculatedEndDate = end.toISOString().split('T')[0];

        // Automatic Status Transition
        let computedStatus = goal.journeyStatus || 'Active';
        let aiReflection = goal.aiReflection || "";

        if (goal.archived) {
            computedStatus = 'Archived';
        } else if (goal.progress === 100 || now >= end) {
            if (computedStatus !== 'Completed') {
                computedStatus = 'Completed';
                aiReflection = `Completion review: Journey "${goal.title}" has been successfully completed. Progress reached 100% on ${now.toLocaleDateString()}. Outstanding achievements were integrated into the Life Graph.`;
            }
        } else if (now < startWithDelay) {
            computedStatus = 'Waiting';
        } else if (computedStatus === 'Waiting' && now >= startWithDelay) {
            computedStatus = 'Active';
        }

        // Live remaining time text
        let liveRemainingText = "";
        if (computedStatus === 'Waiting') {
            const diffMs = startWithDelay - now;
            const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
            liveRemainingText = `Starts in ${diffDays} day${diffDays !== 1 ? 's' : ''}`;
        } else if (computedStatus === 'Completed') {
            liveRemainingText = "Completed";
        } else {
            const diffMs = end - now;
            const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
            if (diffDays < 0) {
                liveRemainingText = `Overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) !== 1 ? 's' : ''}`;
            } else {
                liveRemainingText = `${diffDays} day${diffDays !== 1 ? 's' : ''} left`;
            }
        }

        return {
            ...goal,
            journeyStatus: computedStatus,
            calculatedEndDate,
            liveRemainingText,
            aiReflection
        };
    });
}

class StateManager {
    constructor() {
        this.state = this.load();
        this.listeners = [];
        this.currentUser = null;
        this.auth = null;
    }

    load() {
        try {
            let data = localStorage.getItem(LOCAL_STORAGE_KEY);
            if (!data) return JSON.parse(JSON.stringify(defaultState));
            
            // Backward compatibility check
            if (!data.trim().startsWith('{')) {
                data = deobfuscate(data);
            }
            
            const parsed = JSON.parse(data);
            const journal = parsed.journal || [];
            const recent = journal.slice(0, 7);
            const sum = recent.reduce((acc, curr) => acc + curr.mood, 0);
            const currentMood = recent.length > 0 ? Math.round(sum / recent.length) : 3;
            
            const rawGoals = parsed.goals || [];
            const goals = evaluateJourneys(rawGoals);
            
            return {
                user: { currentMood, ...defaultState.user, ...parsed.user },
                goals: goals,
                habits: parsed.habits || [],
                journal: journal,
                chatHistory: parsed.chatHistory || [],
                health: parsed.health || [],
                calendar: parsed.calendar || [],
                contacts: parsed.contacts || [],
                learning: parsed.learning || [],
                achievements: parsed.achievements || [],
                memories: parsed.memories || [],
                values: parsed.values || [],
                edges: parsed.edges || [],
                ai_reports: parsed.ai_reports || [],
                outbox: parsed.outbox || []
            };
        } catch (e) {
            console.error("Failed to load state, resetting to default:", e);
            return JSON.parse(JSON.stringify(defaultState));
        }
    }

    saveOffline() {
        try {
            const rawString = JSON.stringify(this.state);
            const obfuscatedString = obfuscate(rawString);
            localStorage.setItem(LOCAL_STORAGE_KEY, obfuscatedString);
        } catch (e) {
            console.error("Failed to write state locally:", e);
        }
    }

    save() {
        this.saveOffline();
        this.notify();
    }

    pushToOutbox(op) {
        if (!this.state.outbox) this.state.outbox = [];
        this.state.outbox.push({
            id: Date.now() + Math.random(),
            ...op
        });
        this.save();
        window.dispatchEvent(new CustomEvent('outbox-updated', { detail: { size: this.state.outbox.length } }));
    }

    async replayOutbox() {
        if (!firebaseInitialized || !db || !this.state.outbox || this.state.outbox.length === 0) return;
        if (this._syncingOutbox) return;
        this._syncingOutbox = true;

        console.log(`Replaying ${this.state.outbox.length} pending local outbox changes...`);
        try {
            const { doc, setDoc, deleteDoc, updateDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
            const uuid = getClientUuid();

            const pending = [...this.state.outbox];
            for (const op of pending) {
                try {
                    if (op.type === 'ADD_NODE') {
                        const ref = doc(db, 'users', uuid, op.collection, op.tempId);
                        await setDoc(ref, op.data);
                    } else if (op.type === 'DELETE_NODE') {
                        const ref = doc(db, 'users', uuid, op.collection, op.docId);
                        await deleteDoc(ref);
                    } else if (op.type === 'ADD_EDGE') {
                        const ref = doc(db, 'users', uuid, 'graph_edges', op.tempId);
                        await setDoc(ref, op.data);
                    } else if (op.type === 'DELETE_EDGE') {
                        const ref = doc(db, 'users', uuid, 'graph_edges', op.edgeId);
                        await deleteDoc(ref);
                    } else if (op.type === 'UPDATE_GOAL') {
                        const ref = doc(db, 'users', uuid, 'goals', op.goalId);
                        await updateDoc(ref, op.fields);
                    } else if (op.type === 'UPDATE_HABIT_HISTORY') {
                        const ref = doc(db, 'users', uuid, 'habits', op.habitId);
                        await updateDoc(ref, { history: op.history });
                    } else if (op.type === 'SAVE_JOURNAL') {
                        const ref = doc(db, 'users', uuid, 'journal', op.tempId);
                        await setDoc(ref, op.entryData);
                    }

                    // Remove from outbox
                    this.state.outbox = this.state.outbox.filter(item => item.id !== op.id);
                    this.save();
                } catch (err) {
                    console.error("Reconciliation error on operation, stopping replay queue:", op, err);
                    break;
                }
            }
        } catch (e) {
            console.error("Error importing firestore modules for outbox replay:", e);
        } finally {
            this._syncingOutbox = false;
            window.dispatchEvent(new CustomEvent('outbox-updated', { detail: { size: this.state.outbox.length } }));
        }
    }

    subscribe(callback) {
        this.listeners.push(callback);
        return () => {
            this.listeners = this.listeners.filter(l => l !== callback);
        };
    }

    notify() {
        this.listeners.forEach(callback => callback(this.state));
    }

    // --- State Mutations ---

    isOnboarded() {
        return this.state.user.onboardingCompleted;
    }

    completeOnboarding(userData) {
        const baseExpectancy = COUNTRY_LIFE_EXPECTANCY[userData.country]?.age || 73.0;
        let adjustedExpectancy = baseExpectancy;
        
        if (userData.gender === "female") {
            adjustedExpectancy += 2.5;
        } else if (userData.gender === "male") {
            adjustedExpectancy -= 2.5;
        }

        this.state.user = {
            name: userData.name,
            birthdate: userData.birthdate,
            gender: userData.gender,
            country: userData.country,
            lifeExpectancy: adjustedExpectancy,
            islamicMode: userData.islamicMode,
            onboardingCompleted: true
        };
        this.save();
        this.syncUserProfile();
    }

    updateProfile(userData) {
        this.state.user = {
            ...this.state.user,
            name: userData.name,
            birthdate: userData.birthdate,
            gender: userData.gender,
            country: userData.country,
            lifeExpectancy: parseFloat(userData.lifeExpectancy) || 73.0,
            islamicMode: userData.islamicMode
        };
        this.save();
        this.syncUserProfile();
    }

    async syncUserProfile() {
        if (firebaseInitialized && db) {
            try {
                const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                await setDoc(doc(db, 'users', getClientUuid(), 'profile', 'userData'), this.state.user);
            } catch (e) {
                console.error("Firestore syncUserProfile error:", e);
            }
        }
    }

    // Goals CRUD
    async addGoal(goal) {
        const id = Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6);
        const goalData = {
            title: goal.title,
            description: goal.description || "",
            category: goal.category,
            priority: goal.priority,
            targetDate: goal.targetDate,
            progress: parseInt(goal.progress) || 0,
            completed: parseInt(goal.progress) === 100,
            archived: false,
            createdAt: new Date().toISOString(),
            // Preserve Time Journey fields
            isJourney: goal.isJourney || false,
            startDate: goal.startDate || null,
            delay: parseInt(goal.delay) || 0,
            duration: parseInt(goal.duration) || 0,
            durationUnit: goal.durationUnit || 'days',
            reviewSchedule: goal.reviewSchedule || 'daily',
            notificationsEnabled: goal.notificationsEnabled || false,
            milestones: goal.milestones || []
        };

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    await setDoc(doc(db, 'users', getClientUuid(), 'goals', id), goalData);
                } catch (e) {
                    console.warn("Firestore addGoal error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'ADD_NODE',
                        collection: 'goals',
                        tempId: id,
                        data: goalData
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'ADD_NODE',
                collection: 'goals',
                tempId: id,
                data: goalData
            });
        }
        this.addGoalLocalWithId(id, goalData);
    }

    addGoalLocalWithId(id, goalData) {
        const newGoal = { id, ...goalData };
        this.state.goals.push(newGoal);
        this.save();
    }

    async updateGoal(id, updatedFields) {
        if (updatedFields.progress !== undefined) {
            updatedFields.progress = parseInt(updatedFields.progress);
            updatedFields.completed = updatedFields.progress === 100;
        }
        updatedFields.updatedAt = new Date().toISOString();

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, updateDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    await updateDoc(doc(db, 'users', getClientUuid(), 'goals', id), updatedFields);
                } catch (e) {
                    console.warn("Firestore updateGoal error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'UPDATE_GOAL',
                        goalId: id,
                        fields: updatedFields
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'UPDATE_GOAL',
                goalId: id,
                fields: updatedFields
            });
        }
        this.updateGoalLocal(id, updatedFields);
    }

    updateGoalLocal(id, updatedFields) {
        this.state.goals = this.state.goals.map(goal => {
            if (goal.id === id) {
                return { ...goal, ...updatedFields };
            }
            return goal;
        });
        this.save();
    }

    async deleteGoal(id) {
        // Cascade delete graph edges connected to this goal (background task)
        (async () => {
            await this.cascadeDeleteEdges(id);

            if (firebaseInitialized && db) {
                try {
                    const { doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    await deleteDoc(doc(db, 'users', getClientUuid(), 'goals', id));
                } catch (e) {
                    console.warn("Firestore deleteGoal error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'DELETE_NODE',
                        collection: 'goals',
                        docId: id
                    });
                }
            } else {
                this.pushToOutbox({
                    type: 'DELETE_NODE',
                    collection: 'goals',
                    docId: id
                });
            }
        })();
        this.deleteGoalLocal(id);
    }

    deleteGoalLocal(id) {
        this.state.goals = this.state.goals.filter(goal => goal.id !== id);
        this.state.edges = this.state.edges.filter(edge => edge.sourceId !== id && edge.targetId !== id);
        this.save();
    }

    // Habits CRUD
    async addHabit(habit) {
        const id = Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6);
        const habitData = {
            name: habit.name,
            category: habit.category || "health",
            reminderTime: habit.reminderTime || "08:00",
            goalId: habit.goalId || null,
            history: {}, // Map of "YYYY-MM-DD" -> true
            createdAt: new Date().toISOString()
        };

        if (firebaseInitialized && db) {
            try {
                const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                await setDoc(doc(db, 'users', getClientUuid(), 'habits', id), habitData);
                if (habit.goalId) {
                    setTimeout(() => this.updateGoalProgressFromHabits(habit.goalId), 500);
                }
            } catch (e) {
                console.warn("Firestore addHabit error, queueing to outbox:", e);
                this.pushToOutbox({
                    type: 'ADD_NODE',
                    collection: 'habits',
                    tempId: id,
                    data: habitData
                });
            }
        } else {
            this.pushToOutbox({
                type: 'ADD_NODE',
                collection: 'habits',
                tempId: id,
                data: habitData
            });
        }
        this.addHabitLocalWithId(id, habitData);
    }

    addHabitLocalWithId(id, habitData) {
        const newHabit = { id, ...habitData };
        this.state.habits.push(newHabit);
        this.save();
        if (habitData.goalId) {
            this.updateGoalProgressFromHabits(habitData.goalId);
        }
    }

    async toggleHabitDay(id, dateStr) {
        const habit = this.state.habits.find(h => h.id === id);
        if (!habit) return;

        const history = { ...habit.history };
        if (history[dateStr]) {
            delete history[dateStr];
        } else {
            history[dateStr] = true;
        }

        if (firebaseInitialized && db) {
            try {
                const { doc, updateDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                await updateDoc(doc(db, 'users', getClientUuid(), 'habits', id), { history });
                if (habit.goalId) {
                    setTimeout(() => this.updateGoalProgressFromHabits(habit.goalId), 500);
                }
            } catch (e) {
                console.warn("Firestore toggleHabitDay error, queueing to outbox:", e);
                this.pushToOutbox({
                    type: 'UPDATE_HABIT_HISTORY',
                    habitId: id,
                    history
                });
            }
        } else {
            this.pushToOutbox({
                type: 'UPDATE_HABIT_HISTORY',
                habitId: id,
                history
            });
        }
        this.toggleHabitDayLocal(id, history);
    }

    toggleHabitDayLocal(id, history) {
        this.state.habits = this.state.habits.map(habit => {
            if (habit.id === id) {
                const updated = { ...habit, history };
                return updated;
            }
            return habit;
        });
        this.save();
        
        const habit = this.state.habits.find(h => h.id === id);
        if (habit && habit.goalId) {
            this.updateGoalProgressFromHabits(habit.goalId);
        }
    }

    async deleteHabit(id) {
        const habit = this.state.habits.find(h => h.id === id);
        const goalId = habit ? habit.goalId : null;

        // Cascade delete graph edges connected to this habit
        await this.cascadeDeleteEdges(id);

        if (firebaseInitialized && db) {
            try {
                const { doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                await deleteDoc(doc(db, 'users', getClientUuid(), 'habits', id));
                if (goalId) {
                    setTimeout(() => this.updateGoalProgressFromHabits(goalId), 500);
                }
            } catch (e) {
                console.warn("Firestore deleteHabit error, queueing to outbox:", e);
                this.pushToOutbox({
                    type: 'DELETE_NODE',
                    collection: 'habits',
                    docId: id
                });
            }
        } else {
            this.pushToOutbox({
                type: 'DELETE_NODE',
                collection: 'habits',
                docId: id
            });
        }
        this.deleteHabitLocal(id);
    }

    deleteHabitLocal(id) {
        const habit = this.state.habits.find(h => h.id === id);
        const goalId = habit ? habit.goalId : null;
        
        this.state.habits = this.state.habits.filter(habit => habit.id !== id);
        this.state.edges = this.state.edges.filter(edge => edge.sourceId !== id && edge.targetId !== id);
        this.save();

        if (goalId) {
            this.updateGoalProgressFromHabits(goalId);
        }
    }

    // Journal CRUD
    async saveJournalEntry(entry) {
        const dateStr = new Date().toISOString().split('T')[0];
        const existingIndex = this.state.journal.findIndex(j => j.date.startsWith(dateStr));
        
        const id = existingIndex >= 0 ? this.state.journal[existingIndex].id : Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6);
        
        const entryData = {
            date: new Date().toISOString(),
            text: entry.text,
            gratitude: entry.gratitude || "",
            mood: parseInt(entry.mood) || 3,
            prompt: entry.prompt || "",
            health: entry.health || null
        };

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    const docRef = doc(db, 'users', getClientUuid(), 'journal', id);
                    await setDoc(docRef, entryData);
                } catch (e) {
                    console.warn("Firestore saveJournalEntry error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'SAVE_JOURNAL',
                        tempId: id,
                        entryData
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'SAVE_JOURNAL',
                tempId: id,
                entryData
            });
        }
        this.saveJournalEntryLocalWithId(id, entryData, existingIndex);
    }

    saveJournalEntryLocalWithId(id, entryData, existingIndex) {
        const newEntry = { id, ...entryData };

        if (existingIndex >= 0) {
            this.state.journal[existingIndex] = newEntry;
        } else {
            this.state.journal.unshift(newEntry);
        }
        
        // Calculate rolling mood
        const recent = this.state.journal.slice(0, 7);
        const sum = recent.reduce((acc, curr) => acc + curr.mood, 0);
        this.state.user.currentMood = recent.length > 0 ? Math.round(sum / recent.length) : 3;

        this.save();
    }

    // Chat History CRUD
    async addChatMessage(message) {
        const chatData = {
            role: message.role, // 'user' or 'model'
            text: message.text,
            timestamp: new Date().toISOString()
        };

        // Always save locally immediately for optimistic UI updates
        this.addChatMessageLocal(chatData);

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { collection, addDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    await addDoc(collection(db, 'users', getClientUuid(), 'chat'), chatData);
                } catch (e) {
                    console.error("Firestore addChatMessage error:", e);
                }
            })();
        }
    }

    addChatMessageLocal(chatData) {
        const newMsg = { id: Date.now().toString(), ...chatData };
        if (!this.state.chatHistory) this.state.chatHistory = [];
        this.state.chatHistory.push(newMsg);
        this.save();
    }

    // --- Firebase Auth API wrappers ---
    async signIn(email, password) {
        if (!this.auth) throw new Error("Firebase Auth not configured. Setup keys in settings.");
        const { signInWithEmailAndPassword } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        return await signInWithEmailAndPassword(this.auth, email, password);
    }

    async signUp(email, password) {
        if (!this.auth) throw new Error("Firebase Auth not configured. Setup keys in settings.");
        const { createUserWithEmailAndPassword } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        return await createUserWithEmailAndPassword(this.auth, email, password);
    }

    async sendPasswordReset(email) {
        if (!this.auth) throw new Error("Firebase Auth not configured. Setup keys in settings.");
        const { sendPasswordResetEmail } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        await sendPasswordResetEmail(this.auth, email);
    }

    async logout() {
        if (!this.auth) throw new Error("Firebase Auth not configured. Setup keys in settings.");
        const { signOut } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        await signOut(this.auth);
    }

    async signInWithGoogle() {
        if (!this.auth) throw new Error("Firebase Auth not configured. Setup keys in settings.");
        const { signInWithPopup, GoogleAuthProvider } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
        const provider = new GoogleAuthProvider();
        return await signInWithPopup(this.auth, provider);
    }

    // Import/Export / Reset
    importLedger(jsonString) {
        try {
            const parsed = JSON.parse(jsonString);
            if (!parsed.user || !parsed.user.birthdate) {
                throw new Error("Invalid ledger format: missing core user data");
            }
            this.state = {
                user: { ...defaultState.user, ...parsed.user },
                goals: parsed.goals || [],
                habits: parsed.habits || [],
                journal: parsed.journal || [],
                chatHistory: parsed.chatHistory || []
            };
            this.save();
            return true;
        } catch (e) {
            console.error("Failed to import ledger data:", e);
            alert("Failed to import file. Make sure it is a valid Life Ledger backup.");
            return false;
        }
    }

    factoryReset() {
        this.state = JSON.parse(JSON.stringify(defaultState));
        localStorage.removeItem(LOCAL_STORAGE_KEY);
        this.notify();
    }

    async updateGoalProgressFromHabits(goalId) {
        if (!goalId) return;
        const goal = this.state.goals.find(g => g.id === goalId);
        if (!goal) return;

        const linkedHabits = this.state.habits.filter(h => h.goalId === goalId);
        if (linkedHabits.length === 0) return;

        // Calculate average completion rate over the last 30 days
        const now = new Date();
        const last30Keys = [];
        for (let i = 0; i < 30; i++) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            const y = d.getFullYear();
            const m = (d.getMonth() + 1).toString().padStart(2, '0');
            const date = d.getDate().toString().padStart(2, '0');
            last30Keys.push(`${y}-${m}-${date}`);
        }

        let totalCompletions = 0;
        linkedHabits.forEach(h => {
            const history = h.history || {};
            last30Keys.forEach(k => {
                if (history[k]) totalCompletions++;
            });
        });

        const totalPossible = linkedHabits.length * 30;
        const progressPct = Math.round((totalCompletions / totalPossible) * 100) || 0;

        if (goal.progress !== progressPct) {
            await this.updateGoal(goalId, { progress: progressPct });
        }
    }

    async addNode(collectionName, nodeData) {
        if (!this.state[collectionName]) {
            console.error(`Collection ${collectionName} does not exist in state.`);
            return null;
        }
        const id = Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6);
        const data = {
            ...nodeData,
            createdAt: new Date().toISOString()
        };

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    const docRef = doc(db, 'users', getClientUuid(), collectionName, id);
                    await setDoc(docRef, data);
                } catch (e) {
                    console.warn(`Firestore addNode error on ${collectionName}, queueing to outbox:`, e);
                    this.pushToOutbox({
                        type: 'ADD_NODE',
                        collection: collectionName,
                        tempId: id,
                        data
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'ADD_NODE',
                collection: collectionName,
                tempId: id,
                data
            });
        }
        this.addNodeLocalWithId(collectionName, id, data);
        return id;
    }

    addNodeLocalWithId(collectionName, id, data) {
        const newNode = { id, ...data };
        this.state[collectionName].push(newNode);
        this.save();
    }

    async cascadeDeleteEdges(id) {
        const edgesToDelete = (this.state.edges || []).filter(edge => edge.sourceId === id || edge.targetId === id);
        for (const edge of edgesToDelete) {
            this.deleteEdge(edge.id); // Non-blocking
        }
    }

    async deleteNode(collectionName, id) {
        // Cascade delete graph edges connected to this node
        this.cascadeDeleteEdges(id);

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    const docRef = doc(db, 'users', getClientUuid(), collectionName, id);
                    await deleteDoc(docRef);
                } catch (e) {
                    console.warn(`Firestore deleteNode error on ${collectionName}, queueing to outbox:`, e);
                    this.pushToOutbox({
                        type: 'DELETE_NODE',
                        collection: collectionName,
                        docId: id
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'DELETE_NODE',
                collection: collectionName,
                docId: id
            });
        }
        this.deleteNodeLocal(collectionName, id);
    }

    deleteNodeLocal(collectionName, id) {
        this.state[collectionName] = this.state[collectionName].filter(item => item.id !== id);
        // Automatically delete any associated edges
        this.state.edges = this.state.edges.filter(edge => edge.sourceId !== id && edge.targetId !== id);
        this.save();
    }

    async addEdge(sourceId, sourceType, targetId, targetType, relationshipType) {
        const id = 'edge_' + Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6);
        const edgeData = {
            sourceId,
            sourceType,
            targetId,
            targetType,
            relationshipType,
            createdAt: new Date().toISOString()
        };

        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    const docRef = doc(db, 'users', getClientUuid(), 'graph_edges', id);
                    await setDoc(docRef, edgeData);
                } catch (e) {
                    console.warn("Firestore addEdge error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'ADD_EDGE',
                        tempId: id,
                        data: edgeData
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'ADD_EDGE',
                tempId: id,
                data: edgeData
            });
        }
        this.addEdgeLocalWithId(id, edgeData);
    }

    addEdgeLocalWithId(id, edgeData) {
        this.state.edges.push({ id, ...edgeData });
        this.save();
    }

    async deleteEdge(id) {
        if (firebaseInitialized && db) {
            (async () => {
                try {
                    const { doc, deleteDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                    await deleteDoc(doc(db, 'users', getClientUuid(), 'graph_edges', id));
                } catch (e) {
                    console.warn("Firestore deleteEdge error, queueing to outbox:", e);
                    this.pushToOutbox({
                        type: 'DELETE_EDGE',
                        edgeId: id
                    });
                }
            })();
        } else {
            this.pushToOutbox({
                type: 'DELETE_EDGE',
                edgeId: id
            });
        }
        this.deleteEdgeLocal(id);
    }

    deleteEdgeLocal(id) {
        this.state.edges = this.state.edges.filter(edge => edge.id !== id);
        this.save();
    }
}

export const stateManager = new StateManager();

// Background Network Sync & Replay Heartbeats
window.addEventListener('online', () => {
    stateManager.replayOutbox();
});

setInterval(() => {
    stateManager.replayOutbox();
}, 30000);
