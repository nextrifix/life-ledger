// Synchronization and Network Status Controller for Life Ledger
import { stateManager } from './state.js';

export function initSyncIndicator() {
    const badge = document.getElementById('sync-status-badge');
    const dot = document.getElementById('sync-status-dot');
    const text = document.getElementById('sync-status-text');

    if (!badge || !dot || !text) {
        console.warn("Sync status DOM elements not found in header.");
        return;
    }

    function updateIndicator() {
        const isOnline = navigator.onLine;
        const outboxSize = (stateManager.state.outbox || []).length;

        if (!isOnline) {
            // Offline Mode
            badge.style.background = 'rgba(239, 68, 68, 0.05)';
            badge.style.borderColor = 'rgba(239, 68, 68, 0.2)';
            badge.style.color = 'var(--color-rose)';
            dot.style.background = 'var(--color-rose)';
            dot.style.boxShadow = '0 0 8px var(--color-rose)';
            text.textContent = outboxSize > 0 ? `Offline (${outboxSize} pending)` : 'Offline';
        } else if (outboxSize > 0) {
            // Syncing / Replaying Outbox
            badge.style.background = 'rgba(59, 130, 246, 0.05)';
            badge.style.borderColor = 'rgba(59, 130, 246, 0.2)';
            badge.style.color = 'var(--color-blue)';
            dot.style.background = 'var(--color-blue)';
            dot.style.boxShadow = '0 0 8px var(--color-blue)';
            text.textContent = `Syncing (${outboxSize} left)`;
        } else {
            // Synced / Online
            badge.style.background = 'rgba(16, 185, 129, 0.05)';
            badge.style.borderColor = 'rgba(16, 185, 129, 0.2)';
            badge.style.color = 'var(--color-emerald)';
            dot.style.background = 'var(--color-emerald)';
            dot.style.boxShadow = '0 0 8px var(--color-emerald)';
            text.textContent = 'Synced';
        }
    }

    // Attach listeners
    window.addEventListener('online', updateIndicator);
    window.addEventListener('offline', updateIndicator);
    window.addEventListener('outbox-updated', updateIndicator);
    
    // Subscribe to state manager changes
    stateManager.subscribe(updateIndicator);

    // Initial update
    updateIndicator();
}
