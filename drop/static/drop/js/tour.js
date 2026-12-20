/* ============================================================================
   SpiddyWeb First-Time Interactive Spotlight Tour (Liquid Glass Edition)
   - Zero dependencies, mobile-first, smart viewport-safe positioning
   - Context-aware steps for Home (/), Upload (/upload/), Receive (/receive/)
   - Heavy haptic feedback on every step transition (via SpiddyHaptics)
   - Auto-launches ONCE per visitor (localStorage); replay via "?" or ?tour=1
   ============================================================================ */

(function () {
    'use strict';

    var STORAGE_KEY = 'spiddy_tour_v1_done';
    var state = {
        active: false,
        steps: [],
        index: 0,
        backdrop: null,
        ring: null,
        card: null,
        rafId: null,
    };

    function haptic(type, el) {
        if (window.SpiddyHaptics && typeof window.SpiddyHaptics.trigger === 'function') {
            window.SpiddyHaptics.trigger(type, el);
        }
    }

    function isDone() {
        try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { return false; }
    }

    function markDone() {
        try { localStorage.setItem(STORAGE_KEY, '1'); } catch (e) {}
    }

    function getStepsForPage() {
        var path = window.location.pathname || '/';

        // Skip live chat rooms completely
        if (path.indexOf('/room/') === 0) return [];

        if (path === '/upload/' || path.indexOf('/upload') === 0) {
            return [
                {
                    target: null,
                    badge: 'UPLOAD GUIDE',
                    title: 'Quick Upload Tour',
                    text: 'Share files up to 2 GB privately in seconds — no account, no trace. Let’s take a quick tour.',
                },
                {
                    target: '#dropZone',
                    badge: 'STEP 1',
                    title: 'Select or Drop Files',
                    text: 'Tap here or drag & drop single or multiple files (up to 2 GB). Multiple files auto-bundle into a ZIP.',
                },
                {
                    target: '#e2eEncryptToggle',
                    targetParent: true,
                    badge: 'STEP 2',
                    title: 'Stark E2E Security',
                    text: 'Set expiry, passcode, one-time delete, or enable AES-256-GCM encryption so even the server never reads your file.',
                },
                {
                    target: '#uploadSlider',
                    badge: 'STEP 3',
                    title: 'Slide to Upload',
                    text: 'Grab the glowing glass orb and slide right to launch your drop — feel the progressive haptics as you drag!',
                },
                {
                    target: '#lgTabBar',
                    badge: 'PRO TIP',
                    title: 'Swipe the Glass Bar',
                    text: 'Hold and swipe left or right across Home, Rooms, Upload & Download for instant switching with heavy haptic bumps.',
                },
            ];
        }

        if (path === '/receive/' || path.indexOf('/receive') === 0 || path.indexOf('/get/') === 0) {
            var hasSlider = Boolean(document.getElementById('downloadSlider'));
            if (hasSlider) {
                return [
                    {
                        target: '#downloadSlider',
                        badge: 'READY TO CATCH',
                        title: 'Slide to Download',
                        text: 'Drag the blue glass orb all the way right to start your download safely with haptic feedback.',
                    },
                    {
                        target: '#lgTabBar',
                        badge: 'PRO TIP',
                        title: 'Swipe the Glass Bar',
                        text: 'Hold and swipe left or right across Home, Rooms, Upload & Download anytime.',
                    },
                ];
            }
            return [
                {
                    target: null,
                    badge: 'DOWNLOAD GUIDE',
                    title: 'Catch a Secret Drop',
                    text: 'Got a 6-digit PIN from a friend? Here’s how to unlock and grab your file safely.',
                },
                {
                    target: '#pin-container',
                    badge: 'STEP 1',
                    title: 'Enter 6-Digit PIN',
                    text: 'Type or paste the secret 6-digit PIN (and passcode if the drop is locked).',
                },
                {
                    target: '#pinForm button[type="submit"]',
                    badge: 'STEP 2',
                    title: 'Unlock & Slide to Save',
                    text: 'Tap Retrieve File to preview it live and slide the glass orb to download before it self-destructs.',
                },
                {
                    target: '#lgTabBar',
                    badge: 'PRO TIP',
                    title: 'Swipe the Glass Bar',
                    text: 'Hold and swipe left or right across Rooms, Upload & Download anytime.',
                },
            ];
        }

        // Default: Home page (/) or other info pages
        return [
            {
                target: null,
                badge: 'WELCOME TO SPIDDY',
                title: 'Fast, Private File Drops',
                text: 'Send files up to 2 GB with a secret 6-digit PIN or live encrypted chat rooms. No signup — auto self-destructs in 24h.',
            },
            {
                target: '#lgTabBar',
                badge: 'NAVIGATION',
                title: 'Floating Liquid Glass Bar',
                text: 'Tap — or hold & swipe left/right — across Home, Rooms, Upload & Download. Every tab gives a strong haptic bump!',
            },
            {
                target: '#lgTabBar [data-tab="upload"]',
                badge: 'SEND',
                title: 'Slide to Upload',
                text: 'Upload up to 2 GB with optional passcode, one-time link, or E2E encryption — confirm by sliding the glass orb.',
            },
            {
                target: '#lgTabBar [data-tab="download"]',
                badge: 'RECEIVE',
                title: 'Catch with a 6-Digit PIN',
                text: 'Enter the PIN to preview files live, then slide right to download before the timer runs out.',
            },
            {
                target: '#lgTabBar [data-tab="rooms"]',
                badge: 'LIVE ROOMS',
                title: 'Spider-Verse Chat Rooms',
                text: 'Create or join temporary group rooms to chat, drop files, react with emojis & share voice notes in real time.',
            },
        ];
    }

    function resolveTarget(step) {
        if (!step || !step.target) return null;
        var el = document.querySelector(step.target);
        if (!el) return null;
        if (step.targetParent && el.parentElement) el = el.parentElement;
        var rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return null;
        return el;
    }

    function buildUI() {
        if (state.backdrop) return;

        var backdrop = document.createElement('div');
        backdrop.id = 'spiddyTourBackdrop';
        backdrop.className = 'spiddy-tour-backdrop';
        backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) endTour(true);
        });

        var ring = document.createElement('div');
        ring.id = 'spiddyTourRing';
        ring.className = 'spiddy-tour-ring';
        ring.setAttribute('aria-hidden', 'true');

        var card = document.createElement('div');
        card.id = 'spiddyTourCard';
        card.className = 'spiddy-tour-card';
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-label', 'SpiddyWeb guided tour');

        card.innerHTML =
            '<div class="spiddy-tour-top">' +
                '<span class="spiddy-tour-badge" id="spiddyTourBadge"></span>' +
                '<button type="button" class="spiddy-tour-skip" id="spiddyTourSkip">Skip</button>' +
            '</div>' +
            '<h3 class="spiddy-tour-title" id="spiddyTourTitle"></h3>' +
            '<p class="spiddy-tour-text" id="spiddyTourText"></p>' +
            '<div class="spiddy-tour-footer">' +
                '<div class="spiddy-tour-dots" id="spiddyTourDots"></div>' +
                '<div class="spiddy-tour-actions">' +
                    '<button type="button" class="spiddy-tour-btn spiddy-tour-btn-ghost" id="spiddyTourPrev">Back</button>' +
                    '<button type="button" class="spiddy-tour-btn spiddy-tour-btn-primary" id="spiddyTourNext">Next</button>' +
                '</div>' +
            '</div>';

        document.body.appendChild(backdrop);
        document.body.appendChild(ring);
        document.body.appendChild(card);

        document.getElementById('spiddyTourSkip').addEventListener('click', function () {
            haptic('snapBack', card);
            endTour(true);
        });
        document.getElementById('spiddyTourPrev').addEventListener('click', function () {
            haptic('tick', card);
            goStep(state.index - 1);
        });
        document.getElementById('spiddyTourNext').addEventListener('click', function () {
            if (state.index >= state.steps.length - 1) {
                haptic('success', card);
                endTour(true);
            } else {
                haptic('heavy', card);
                goStep(state.index + 1);
            }
        });

        state.backdrop = backdrop;
        state.ring = ring;
        state.card = card;
    }

    function positionElements(step) {
        var el = resolveTarget(step);
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var card = state.card;
        var ring = state.ring;
        var backdrop = state.backdrop;

        if (!el) {
            // Centered welcome card with full dimmed backdrop
            backdrop.classList.add('is-dimmed');
            ring.style.opacity = '0';
            card.style.left = '50%';
            card.style.top = '50%';
            card.style.transform = 'translate(-50%, -50%)';
            return;
        }

        // Scroll softly into view only if element isn't already visible
        var rect = el.getBoundingClientRect();
        var isFixed = window.getComputedStyle(el).position === 'fixed' || Boolean(el.closest('#lgTabBar'));
        if (!isFixed && (rect.top < 16 || rect.bottom > vh - 96)) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        // Measure after frame in case scroll adjusted
        function applyRect() {
            var r = el.getBoundingClientRect();
            var pad = 6;
            var left = Math.max(4, r.left - pad);
            var top = Math.max(4, r.top - pad);
            var width = Math.min(vw - 8, r.width + pad * 2);
            var height = Math.min(vh - 8, r.height + pad * 2);
            var isPill = el.id === 'lgTabBar' || el.id === 'uploadSlider' || el.id === 'downloadSlider' || el.classList.contains('lg-tab');

            // Ring uses a giant box-shadow cutout so backdrop highlights the element cleanly
            backdrop.classList.remove('is-dimmed');
            ring.style.opacity = '1';
            ring.style.left = left + 'px';
            ring.style.top = top + 'px';
            ring.style.width = width + 'px';
            ring.style.height = height + 'px';
            ring.style.borderRadius = isPill ? '9999px' : '16px';

            // Smart card placement (above or below target, strictly inside viewport)
            card.style.transform = 'none';
            var cardW = Math.min(320, vw - 24);
            var cardH = card.offsetHeight || 180;
            var gap = 14;

            var placeTop;
            var spaceBelow = vh - (top + height);
            var spaceAbove = top;
            if (spaceBelow >= cardH + gap + 12) {
                placeTop = top + height + gap;
            } else if (spaceAbove >= cardH + gap + 12) {
                placeTop = top - cardH - gap;
            } else {
                placeTop = Math.max(12, Math.min(vh - cardH - 12, vh / 2 - cardH / 2));
            }

            var targetCenter = left + width / 2;
            var placeLeft = Math.max(12, Math.min(vw - cardW - 12, targetCenter - cardW / 2));

            card.style.left = placeLeft + 'px';
            card.style.top = placeTop + 'px';
        }

        applyRect();
        setTimeout(function () {
            if (state.active && state.steps[state.index] === step) applyRect();
        }, 280);
    }

    function renderDots() {
        var dots = document.getElementById('spiddyTourDots');
        dots.innerHTML = '';
        for (var i = 0; i < state.steps.length; i++) {
            var d = document.createElement('span');
            d.className = 'spiddy-tour-dot' + (i === state.index ? ' is-active' : (i < state.index ? ' is-past' : ''));
            dots.appendChild(d);
        }
    }

    function goStep(idx) {
        if (!state.active) return;
        if (idx < 0) idx = 0;
        if (idx >= state.steps.length) {
            endTour(true);
            return;
        }
        state.index = idx;
        var step = state.steps[idx];

        document.getElementById('spiddyTourBadge').textContent = step.badge || ('STEP ' + (idx + 1));
        document.getElementById('spiddyTourTitle').textContent = step.title;
        document.getElementById('spiddyTourText').textContent = step.text;

        var prevBtn = document.getElementById('spiddyTourPrev');
        var nextBtn = document.getElementById('spiddyTourNext');
        prevBtn.style.visibility = idx === 0 ? 'hidden' : 'visible';
        nextBtn.textContent = idx === state.steps.length - 1 ? 'Got it ✓' : 'Next →';

        renderDots();
        positionElements(step);
    }

    function onKeyDown(e) {
        if (!state.active) return;
        if (e.key === 'Escape') {
            endTour(true);
        } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
            e.preventDefault();
            if (state.index >= state.steps.length - 1) {
                haptic('success', state.card);
                endTour(true);
            } else {
                haptic('heavy', state.card);
                goStep(state.index + 1);
            }
        } else if (e.key === 'ArrowLeft' && state.index > 0) {
            e.preventDefault();
            haptic('tick', state.card);
            goStep(state.index - 1);
        }
    }

    function onResizeOrScroll() {
        if (!state.active) return;
        if (state.rafId) cancelAnimationFrame(state.rafId);
        state.rafId = requestAnimationFrame(function () {
            positionElements(state.steps[state.index]);
        });
    }

    function startTour(force) {
        var rawSteps = getStepsForPage();
        // Keep welcome step (target === null) and any step whose element exists
        var validSteps = rawSteps.filter(function (s) {
            return s.target === null || Boolean(resolveTarget(s));
        });
        if (validSteps.length === 0) return;

        buildUI();
        state.steps = validSteps;
        state.index = 0;
        state.active = true;

        // Hide room modal if accidentally open
        var overlay = document.getElementById('roomModalOverlay');
        if (overlay && !overlay.classList.contains('hidden') && typeof window.closeRoomModal === 'function') {
            window.closeRoomModal();
        }

        document.body.classList.add('is-tour-open');
        state.backdrop.classList.add('is-open');
        state.card.classList.add('is-open');
        goStep(0);
        if (force) haptic('modal', state.card);

        window.addEventListener('resize', onResizeOrScroll);
        window.addEventListener('scroll', onResizeOrScroll, true);
        window.addEventListener('keydown', onKeyDown);
    }

    function endTour(save) {
        if (!state.active) return;
        state.active = false;
        if (save) markDone();
        document.body.classList.remove('is-tour-open');
        if (state.backdrop) state.backdrop.classList.remove('is-open', 'is-dimmed');
        if (state.ring) state.ring.style.opacity = '0';
        if (state.card) state.card.classList.remove('is-open');

        window.removeEventListener('resize', onResizeOrScroll);
        window.removeEventListener('scroll', onResizeOrScroll, true);
        window.removeEventListener('keydown', onKeyDown);
    }

    window.SpiddyTour = {
        start: function () { startTour(true); },
        end: function () { endTour(true); },
        reset: function () {
            try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
            startTour(true);
        },
    };

    function autoInit() {
        var params = new URLSearchParams(window.location.search);
        var forceQuery = params.get('tour') === '1';
        if (forceQuery) {
            setTimeout(function () { startTour(true); }, 500);
            return;
        }
        if (!isDone() && window.location.pathname.indexOf('/room/') !== 0) {
            // Brief delay so page animations & hero settle first
            setTimeout(function () { startTour(false); }, 950);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        autoInit();
    }
})();
