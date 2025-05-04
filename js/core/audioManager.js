// File: js/core/audioManager.js

/**
 * Handles loading and playing sound effects.
 */

const soundEffects = {};
const soundPool = {};
const POOL_SIZE = 5; // Number of Audio instances per sound
let isSoundEnabled = true; // TODO: Add a UI toggle for this
const SOUND_BASE_PATH = 'assets/sounds/';

const soundManifest = [
    'click_subtle', 'click_confirm', 'toggle_on', 'toggle_off',
    'panel_slide_in', 'panel_slide_out', 'modal_open', 'modal_close',
    'drag_enter', 'drop_success', 'generate_start', 'generate_success',
    'ui_error', 'command_execute', 'command_navigate', 'config_save',
    'config_load', 'config_delete', 'pattern_add', 'tree_expand',
    'tree_collapse', 'bookmark_add', 'bookmark_remove'
];

/**
 * Preloads sound effects defined in the manifest.
 */
export function preloadSounds() {
    console.log("[AudioManager] Preloading sounds...");
    soundManifest.forEach(name => {
        soundPool[name] = [];
        for (let i = 0; i < POOL_SIZE; i++) {
            const audio = new Audio(`${SOUND_BASE_PATH}${name}.mp3`);
            audio.preload = 'auto';
            audio.load(); // Start loading
            audio.addEventListener('error', (e) => {
                console.warn(`[AudioManager] Failed to load sound: ${name}.wav`, e);
                // Optionally remove from pool or mark as failed
            });
            audio.addEventListener('canplaythrough', () => {
                // Optional: Log successful preloading
                // console.log(`[AudioManager] Sound loaded: ${name}.wav`);
            }, { once: true });
            soundPool[name].push({ audio: audio, available: true });
        }
    });
    console.log("[AudioManager] Sound preloading initiated.");
}

/**
 * Plays a specified sound effect.
 * @param {string} name - The name of the sound effect (without extension).
 * @param {number} [volume=0.7] - Volume level (0.0 to 1.0).
 */
export function playSound(name, volume = 0.7) {
    if (!isSoundEnabled || !soundPool[name]) {
        if (!soundPool[name]) console.warn(`[AudioManager] Sound not found in pool: ${name}`);
        return;
    }

    const poolEntry = soundPool[name].find(entry => entry.available);

    if (poolEntry) {
        const audio = poolEntry.audio;
        poolEntry.available = false; // Mark as busy

        audio.volume = Math.max(0, Math.min(1, volume));
        audio.currentTime = 0; // Rewind to start

        audio.play().then(() => {
            // Playback started successfully
        }).catch(error => {
            // Ignore common interruption errors if playing rapidly
            if (error.name !== 'AbortError') {
                console.error(`[AudioManager] Error playing sound ${name}:`, error);
            }
            // Make available again immediately on error
            poolEntry.available = true;
        });

        // Use 'ended' event to mark as available again
        const onEnded = () => {
            poolEntry.available = true;
            audio.removeEventListener('ended', onEnded);
            audio.removeEventListener('pause', onEnded); // Also mark available if paused unexpectedly
        };
        audio.addEventListener('ended', onEnded, { once: true });
        audio.addEventListener('pause', onEnded, { once: true });

    } else {
        // console.warn(`[AudioManager] No available audio instance for sound: ${name}. Consider increasing POOL_SIZE.`);
        // Optional: Could create a temporary Audio object here as a fallback, but might cause delays.
    }
}

/**
 * Toggles the global sound enabled state.
 * @param {boolean} [enable] - Optional. Force enable/disable state. Toggles if omitted.
 * @returns {boolean} The new sound enabled state.
 */
export function toggleSound(enable) {
    isSoundEnabled = (enable !== undefined) ? enable : !isSoundEnabled;
    console.log(`[AudioManager] Sound ${isSoundEnabled ? 'enabled' : 'disabled'}.`);
    // TODO: Update UI toggle if one exists
    return isSoundEnabled;
}

/**
 * Checks if sound is currently enabled.
 * @returns {boolean} True if sound is enabled, false otherwise.
 */
export function isSoundEnabledCheck() {
    return isSoundEnabled;
}