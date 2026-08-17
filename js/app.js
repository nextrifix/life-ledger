// Life Ledger Main Coordinator & Router Module
import { stateManager, initFirebase } from './state.js';
import { renderIcons } from './icons.js';
import { initDashboard, destroyDashboard, updateDashboard, renderAnalyticsTab } from './dashboard.js';
import { initGoals, renderGoals } from './goals.js';
import { initHabits, renderHabits } from './habits.js';
import { initJournal, renderJournalHistory } from './journal.js';
import { initCoach, renderCoach } from './ai-coach.js';
import { initLifeGraph, renderLifeGraph } from './lifeGraphView.js';
import { populateCountryDropdowns, initSettings } from './settings.js';
import { initTimeline, renderTimeline } from './timeline.js';
import { initReviews, renderReviews } from './reviews.js';
import { initSyncIndicator } from './sync.js';

// Active Tab Manager
let currentTab = 'dashboard';

// Setup Tab Routing Navigation
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.app-view');
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const sidebar = document.querySelector('.sidebar');

    // Route handler function based on URL hash
    const handleRoute = () => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        const targetTab = ['landing', 'dashboard', 'goals', 'habits', 'journal', 'coach', 'lifegraph', 'timeline', 'analytics', 'reviews', 'settings', 'docs'].includes(hash) ? hash : 'dashboard';

        const isPublicRoute = ['landing', 'docs'].includes(targetTab);

        if (isPublicRoute) {
            // Dismiss blocking modals for public routes
            const authModal = document.getElementById('auth-modal');
            if (authModal) authModal.classList.remove('active');
            const onboardingOverlay = document.getElementById('onboarding-modal');
            if (onboardingOverlay) onboardingOverlay.classList.remove('active');
        } else {
            // If onboarding is not completed, force them to remain on onboarding
            if (!stateManager.isOnboarded()) {
                const onboardingOverlay = document.getElementById('onboarding-modal');
                if (onboardingOverlay) onboardingOverlay.classList.add('active');
                return;
            }

            // Firebase Auth Route Guard
            const authModal = document.getElementById('auth-modal');
            if (stateManager.auth && !stateManager.currentUser) {
                // Firebase is configured, but user is not authenticated
                if (authModal) authModal.classList.add('active');
                
                const navLogout = document.getElementById('nav-logout');
                if (navLogout) navLogout.style.display = 'none';
                const settingsSignout = document.getElementById('btn-settings-signout');
                if (settingsSignout) settingsSignout.style.display = 'none';
                const settingsLogin = document.getElementById('btn-settings-login');
                if (settingsLogin) settingsLogin.style.display = 'inline-block';
                const settingsStatus = document.getElementById('settings-auth-status');
                if (settingsStatus) settingsStatus.textContent = "Firebase configured. Sign in to sync your profile.";
                
                const onboardingOverlay = document.getElementById('onboarding-modal');
                if (onboardingOverlay) onboardingOverlay.classList.remove('active');
                return;
            } else {
                if (authModal) authModal.classList.remove('active');

                const settingsStatus = document.getElementById('settings-auth-status');
                const navLogout = document.getElementById('nav-logout');
                const settingsSignout = document.getElementById('btn-settings-signout');
                const settingsLogin = document.getElementById('btn-settings-login');

                if (stateManager.auth && stateManager.currentUser) {
                    if (settingsStatus) settingsStatus.textContent = `Signed in as: ${stateManager.currentUser.email || 'Google User'}`;
                    if (navLogout) navLogout.style.display = 'flex';
                    if (settingsSignout) settingsSignout.style.display = 'inline-block';
                    if (settingsLogin) settingsLogin.style.display = 'none';
                } else {
                    if (settingsStatus) settingsStatus.textContent = "Running in local offline mode. Add Firebase credentials to enable sync.";
                    if (navLogout) navLogout.style.display = 'none';
                    if (settingsSignout) settingsSignout.style.display = 'none';
                    if (settingsLogin) settingsLogin.style.display = 'none';
                }
            }
        }

        // Switch Nav Indicators
        navItems.forEach(n => {
            if (n.getAttribute('data-tab') === targetTab) {
                n.classList.add('active');
            } else {
                n.classList.remove('active');
            }
        });

        // Switch active view with smooth scale/fade transitions
        views.forEach(v => {
            if (v.id === `view-${targetTab}`) {
                v.classList.add('active');
                requestAnimationFrame(() => {
                    // Let rendering thread catch class change before fading in
                    setTimeout(() => v.classList.add('fade-in'), 10);
                });
            } else {
                v.classList.remove('active');
                v.classList.remove('fade-in');
            }
        });

        currentTab = targetTab;

        // Trigger specific page initiations on arrival
        triggerTabActions(targetTab);

        // On mobile, auto-close sidebar menu after click
        if (sidebar && sidebar.classList.contains('mobile-active')) {
            sidebar.classList.remove('mobile-active');
        }
    };

    // Sidebar items click triggers hash change
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetTab = item.getAttribute('data-tab');
            window.location.hash = targetTab;
        });
    });

    // Listen for hashchange events to support browser history navigation
    window.addEventListener('hashchange', handleRoute);

    // Initial routing on page load
    const initialHash = window.location.hash.replace('#', '');
    const isInitialPublic = ['landing', 'docs'].includes(initialHash);
    if (stateManager.isOnboarded() || isInitialPublic) {
        handleRoute();
    } else {
        window.location.hash = 'landing';
    }

    // Expose handleRoute globally to let onboarding redirect to the initial route
    window.routerNavigate = handleRoute;

    // Mobile Hamburger Toggle
    if (mobileMenuBtn && sidebar) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            sidebar.classList.toggle('mobile-active');
        });

        // Close sidebar on tapping main body content outside
        document.addEventListener('click', (e) => {
            if (sidebar.classList.contains('mobile-active') && !sidebar.contains(e.target) && e.target !== mobileMenuBtn) {
                sidebar.classList.remove('mobile-active');
            }
        });
    }
}

// Setup User Sign In/Up Panel UI Triggers
function setupAuthentication() {
    const authModal = document.getElementById('auth-modal');
    
    const linkShowSignup = document.getElementById('link-show-signup');
    const linkShowSignin = document.getElementById('link-show-signin');
    const linkShowForgot = document.getElementById('link-show-forgot');
    const linkForgotBackSignin = document.getElementById('link-forgot-back-signin');

    const panelSignin = document.getElementById('auth-signin-panel');
    const panelSignup = document.getElementById('auth-signup-panel');
    const panelForgot = document.getElementById('auth-forgot-panel');

    const showPanel = (panelName) => {
        panelSignin.classList.add('hidden');
        panelSignup.classList.add('hidden');
        panelForgot.classList.add('hidden');

        if (panelName === 'signin') panelSignin.classList.remove('hidden');
        if (panelName === 'signup') panelSignup.classList.remove('hidden');
        if (panelName === 'forgot') panelForgot.classList.remove('hidden');
    };

    if (linkShowSignup) linkShowSignup.addEventListener('click', (e) => { e.preventDefault(); showPanel('signup'); });
    if (linkShowSignin) linkShowSignin.addEventListener('click', (e) => { e.preventDefault(); showPanel('signin'); });
    if (linkShowForgot) linkShowForgot.addEventListener('click', (e) => { e.preventDefault(); showPanel('forgot'); });
    if (linkForgotBackSignin) linkForgotBackSignin.addEventListener('click', (e) => { e.preventDefault(); showPanel('signin'); });

    // Submit Sign In Form
    const signinForm = document.getElementById('auth-signin-form');
    if (signinForm) {
        signinForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('signin-email').value;
            const password = document.getElementById('signin-password').value;
            const submitBtn = document.getElementById('btn-signin-submit');

            const originalText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid rgba(255,255,255,0.3); border-radius:50%; border-top-color:#fff; animation: spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> Signing In...`;

            try {
                await stateManager.signIn(email, password);
            } catch (err) {
                alert(`Sign In Failed: ${err.message}`);
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        });
    }

    // Submit Sign Up Form
    const signupForm = document.getElementById('auth-signup-form');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('signup-email').value;
            const password = document.getElementById('signup-password').value;
            const submitBtn = document.getElementById('btn-signup-submit');

            const originalText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid rgba(255,255,255,0.3); border-radius:50%; border-top-color:#fff; animation: spin 0.8s linear infinite; margin-right:8px; vertical-align:middle;"></span> Registering...`;

            try {
                await stateManager.signUp(email, password);
                showPanel('signin');
                alert("Account created successfully! Please sign in with your email.");
            } catch (err) {
                alert(`Sign Up Failed: ${err.message}`);
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        });
    }

    // Submit Forgot Password Form
    const forgotForm = document.getElementById('auth-forgot-form');
    if (forgotForm) {
        forgotForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('forgot-email').value;
            const submitBtn = document.getElementById('btn-forgot-submit');

            const originalText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `Sending...`;

            try {
                await stateManager.sendPasswordReset(email);
                alert("Password reset email sent! Please check your inbox.");
                showPanel('signin');
            } catch (err) {
                alert(`Reset Error: ${err.message}`);
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        });
    }

    // Google Sign In trigger
    const btnGoogle = document.getElementById('btn-google-signin');
    if (btnGoogle) {
        btnGoogle.addEventListener('click', async () => {
            try {
                await stateManager.signInWithGoogle();
            } catch (err) {
                alert(`Google Sign In Failed: ${err.message}`);
            }
        });
    }

    // Sign Out Action triggers
    const btnSignoutSettings = document.getElementById('btn-settings-signout');
    const btnSignoutSidebar = document.getElementById('nav-logout');

    const handleSignout = async () => {
        if (confirm("Are you sure you want to sign out? Your browser cache will remain active.")) {
            try {
                await stateManager.logout();
            } catch (err) {
                console.error("Sign Out failed:", err);
            }
        }
    };

    if (btnSignoutSettings) btnSignoutSettings.addEventListener('click', handleSignout);
    if (btnSignoutSidebar) btnSignoutSidebar.addEventListener('click', handleSignout);

    // Sign In Button settings panel
    const btnSettingsLogin = document.getElementById('btn-settings-login');
    if (btnSettingsLogin) {
        btnSettingsLogin.addEventListener('click', () => {
            if (authModal) authModal.classList.add('active');
        });
    }
}

// Trigger renders and scripts only when target tabs are activated
function triggerTabActions(tab) {
    switch (tab) {
        case 'dashboard':
            updateDashboard();
            break;
        case 'goals':
            renderGoals();
            break;
        case 'habits':
            renderHabits();
            break;
        case 'journal':
            renderJournalHistory();
            break;
        case 'coach':
            renderCoach();
            break;
        case 'lifegraph':
            renderLifeGraph();
            break;
        case 'timeline':
            renderTimeline();
            break;
        case 'analytics':
            renderAnalyticsTab();
            break;
        case 'reviews':
            renderReviews();
            break;
    }
}

// Setup Theme Toggle Manager (persisted in localStorage)
function setupThemeManager() {
    const themeBtn = document.getElementById('theme-toggle-btn');
    const savedTheme = localStorage.getItem('life_ledger_theme') || 'dark';

    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        document.body.classList.remove('dark-theme');
        updateThemeIcon('light');
    } else {
        document.body.classList.add('dark-theme');
        document.body.classList.remove('light-theme');
        updateThemeIcon('dark');
    }

    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const isLight = document.body.classList.toggle('light-theme');
            document.body.classList.toggle('dark-theme', !isLight);
            
            const nextTheme = isLight ? 'light' : 'dark';
            localStorage.setItem('life_ledger_theme', nextTheme);
            updateThemeIcon(nextTheme);
        });
    }
}

function updateThemeIcon(theme) {
    const iconSpan = document.querySelector('#theme-toggle-btn .nav-icon');
    if (iconSpan) {
        iconSpan.setAttribute('data-icon', theme === 'light' ? 'moon' : 'sun');
        renderIcons(); // Re-render target icon SVG
    }
}

// Onboarding Slide Controller (Global access for onclick events)
window.onboardingNext = function(currentSlideId, nextSlideId) {
    const currentSlide = document.getElementById(currentSlideId);
    const nextSlide = document.getElementById(nextSlideId);
    if (currentSlide && nextSlide) {
        currentSlide.classList.remove('active');
        nextSlide.classList.add('active');
    }
};

// Setup Onboarding Validation Form
async function setupOnboarding() {
    const onboardingOverlay = document.getElementById('onboarding-modal');
    const onboardingForm = document.getElementById('onboarding-form');

    if (!stateManager.isOnboarded()) {
        onboardingOverlay.classList.add('active');
    } else {
        onboardingOverlay.classList.remove('active');
        await initializeModules();
    }

    if (onboardingForm) {
        onboardingForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const userData = {
                name: document.getElementById('onboard-name').value,
                birthdate: document.getElementById('onboard-birthdate').value,
                gender: document.getElementById('onboard-gender').value,
                country: document.getElementById('onboard-country').value,
                islamicMode: document.getElementById('onboard-islamic-mode').checked
            };

            stateManager.completeOnboarding(userData);
            
            // Hide Wizard & Init Modules
            onboardingOverlay.classList.remove('active');
            await initializeModules();
            
            // Redirect to the hash route that was loaded or default to dashboard
            if (window.routerNavigate) {
                window.routerNavigate();
            } else {
                updateDashboard();
            }
        });
    }
}

// Initialize individual module sub-logics
async function initializeModules() {
    await initFirebase();
    initDashboard();
    initGoals();
    initHabits();
    initJournal();
    initCoach();
    initLifeGraph();
    initTimeline();
    initReviews();
    initSyncIndicator();
    initSettings();
}

// App Entry Point
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Populate standard dropdown elements (Countries etc)
    populateCountryDropdowns();

    // 2. Load SVGs Icon templates
    renderIcons();

    // 3. Onboarding Gate & System Start (initializes state before navigation binds)
    await setupOnboarding();

    // 4. Setup Authentication forms & triggers
    setupAuthentication();

    // 5. Setup Navigation & Layout Controls
    setupNavigation();
    setupThemeManager();
    initInteractiveBehaviors();
});

function initInteractiveBehaviors() {
    // 1. Cursor Glow Card effect (Delegated & optimized local hover tracking)
    document.addEventListener('mouseover', (e) => {
        const card = e.target.closest('.glow-card');
        if (!card || card.dataset.glowBound) return;
        card.dataset.glowBound = "true";

        let rect = card.getBoundingClientRect();
        
        const updateGlow = (evt) => {
            const x = evt.clientX - rect.left;
            const y = evt.clientY - rect.top;
            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);
        };

        card.addEventListener('mousemove', updateGlow);
        card.addEventListener('mouseleave', () => {
            card.removeEventListener('mousemove', updateGlow);
            delete card.dataset.glowBound;
        }, { once: true });
    });

    // 2. Magnetic Buttons (Delegated & optimized spring pull proximity helper)
    document.addEventListener('mouseover', (e) => {
        const btn = e.target.closest('.btn-magnetic');
        if (!btn || btn.dataset.magBound) return;
        btn.dataset.magBound = "true";

        let rect = btn.getBoundingClientRect();
        let centerX = rect.left + rect.width / 2;
        let centerY = rect.top + rect.height / 2;

        const updateMagnetic = (evt) => {
            const distanceX = evt.clientX - centerX;
            const distanceY = evt.clientY - centerY;
            const distance = Math.hypot(distanceX, distanceY);

            if (distance < 60) {
                const pullX = distanceX * 0.15;
                const pullY = distanceY * 0.15;
                btn.style.transform = `translate(${pullX}px, ${pullY}px) scale(1.02)`;
            } else {
                btn.style.transform = '';
            }
        };

        btn.addEventListener('mousemove', updateMagnetic);
        btn.addEventListener('mouseleave', () => {
            btn.removeEventListener('mousemove', updateMagnetic);
            btn.style.transform = '';
            delete btn.dataset.magBound;
        }, { once: true });
    });

    // 3. Landing Page redirects
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('btn-landing-dashboard')) {
            window.location.hash = 'dashboard';
        }
        if (e.target.classList.contains('btn-landing-docs')) {
            window.location.hash = 'docs';
        }
    });

    // 4. Scroll Reveal Tracker (Using High-Performance IntersectionObserver)
    const revealElements = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        revealElements.forEach(el => observer.observe(el));
    } else {
        const revealOnScroll = () => {
            const windowHeight = window.innerHeight;
            revealElements.forEach(el => {
                const elementTop = el.getBoundingClientRect().top;
                if (elementTop < windowHeight - 40) {
                    el.classList.add('active');
                }
            });
        };
        window.addEventListener('scroll', revealOnScroll);
        revealOnScroll();
    }
}
