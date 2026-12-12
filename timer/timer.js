(() => {
    'use strict';

    const MAX_SECONDS = 999 * 3600 + 59 * 60 + 59; // 999:59:59, the most the inputs can express

    const $ = (selector) => document.querySelector(selector);

    const screens = { setup: $('#setup'), timer: $('#running'), finished: $('#finished') };
    const inputs = { hours: $('#hours'), minutes: $('#minutes'), seconds: $('#seconds') };
    const timeLeft = $('#timeleft');
    const pauseButton = $('#pause');
    const againButton = $('#again');
    const errorMessage = $('#error');

    // --- helpers -----------------------------------------------------------

    const showScreen = (name) => {
        Object.entries(screens).forEach(([key, element]) => {
            element.hidden = key !== name;
        });
    };

    const requestFullscreen = () => {
        const root = document.documentElement;
        const request = root.requestFullscreen || root.webkitRequestFullscreen
            || root.mozRequestFullScreen || root.msRequestFullscreen;
        if (!request) return;
        try {
            // Browsers may refuse (no user gesture, iframe, ...). That must not break the timer.
            Promise.resolve(request.call(root)).catch(() => {});
        } catch (error) { /* ignore */ }
    };

    const toWholeNumber = (value) => {
        const number = Math.floor(Number(value));
        return Number.isFinite(number) && number > 0 ? number : 0;
    };

    /** Total seconds from the three inputs. Values above 59 simply roll over (90 s -> 1 min 30 s). */
    const readTotalSeconds = () => {
        const total = toWholeNumber(inputs.hours.value) * 3600
            + toWholeNumber(inputs.minutes.value) * 60
            + toWholeNumber(inputs.seconds.value);
        return Math.min(total, MAX_SECONDS);
    };

    const pad = (number) => String(number).padStart(2, '0');

    const formatTime = (totalSeconds) => {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor(totalSeconds / 60) % 60;
        const seconds = totalSeconds % 60;
        return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    };

    // --- timer state -------------------------------------------------------
    // The end time is stored as a timestamp, so the countdown stays correct even when the
    // browser throttles timers (background tab, sleeping phone). Counting ticks would drift.

    let timeoutId = null;
    let endAt = 0; // performance.now() value at which the timer reaches zero (while running)
    let remainingMs = 0; // time left while paused
    let paused = false;
    let shownText = '';

    const render = (ms) => {
        const text = formatTime(Math.ceil(Math.max(ms, 0) / 1000));
        if (text === shownText) return;
        shownText = text;
        timeLeft.textContent = text;
    };

    // Wake up exactly when the displayed second changes (and at zero) instead of polling.
    const schedule = (ms) => {
        clearTimeout(timeoutId);
        if (ms <= 0) {
            finish();
            return;
        }
        timeoutId = setTimeout(tick, (ms % 1000 || 1000) + 2);
    };

    const finish = () => {
        clearTimeout(timeoutId);
        render(0);
        showScreen('finished');
        againButton.focus();
    };

    const tick = () => {
        const left = endAt - performance.now();
        if (left <= 0) {
            finish();
        } else {
            render(left);
            schedule(left);
        }
    };

    const start = (totalSeconds) => {
        clearTimeout(timeoutId);
        remainingMs = totalSeconds * 1000;
        endAt = performance.now() + remainingMs;
        paused = false;
        shownText = '';
        setPausedState(false);
        showScreen('timer');
        requestFullscreen();
        render(remainingMs);
        schedule(remainingMs);
        pauseButton.focus();
    };

    const setPausedState = (value) => {
        paused = value;
        screens.timer.classList.toggle('is-paused', value);
        pauseButton.setAttribute('aria-pressed', String(value));
    };

    const togglePause = () => {
        if (paused) {
            endAt = performance.now() + remainingMs;
            setPausedState(false);
            schedule(remainingMs);
        } else {
            clearTimeout(timeoutId);
            remainingMs = Math.max(endAt - performance.now(), 0);
            setPausedState(true);
            render(remainingMs);
        }
    };

    // --- events ------------------------------------------------------------

    $('#config').addEventListener('submit', (event) => {
        event.preventDefault();
        const totalSeconds = readTotalSeconds();
        errorMessage.hidden = totalSeconds > 0;
        if (totalSeconds > 0) start(totalSeconds);
        else inputs.minutes.focus();
    });

    Object.values(inputs).forEach((input) => {
        input.addEventListener('input', () => { errorMessage.hidden = true; });
    });

    // Background tabs throttle timers; catch up as soon as the tab is visible again.
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !paused && !screens.timer.hidden) tick();
    });

    pauseButton.addEventListener('click', togglePause);

    $('#reset').addEventListener('click', () => {
        Object.values(inputs).forEach((input) => { input.value = 0; });
    });

    againButton.addEventListener('click', () => location.reload());
})();
