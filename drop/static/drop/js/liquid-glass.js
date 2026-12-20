/* ============================================================================
   SpiddyWeb Heavy Haptics & Liquid Glass Interactive Engine
   - Heavy, sensitive haptic feedback via navigator.vibrate() + iOS switch tick
     fallback + subtle tactile micro-recoil for devices without haptic motors
   - Grab-and-swipe Liquid Glass floating tab bar with per-tab haptic detents
   - Draggable SlideToConfirm with progressive drag detents & strong snap haptics
   ============================================================================ */

(function () {
    'use strict';

    // ========================================================================
    // 0. HEAVY HAPTICS ENGINE (Android vibrate + iOS switch fallback + recoil)
    // ========================================================================
    var HAPTIC_PATTERNS = {
        tick: 24,                        // sensitive crisp detent (swipe/scrub)
        tabTick: 34,                     // strong pill-crossing bump on tab bar
        sliderStep: 28,                  // progressive step while sliding
        tap: 32,                         // normal tap / click
        heavy: [55, 22, 75],             // strong double-thump confirm
        dragStart: 30,                   // tactile grab feel
        success: [65, 28, 95, 28, 125],  // heavy celebration burst
        error: [85, 38, 85, 38, 110],    // strong triple-buzz shake
        snapBack: 22,                    // spring return bump
        modal: [36, 20, 48],             // modal open/close thump
    };

    var supportsVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    var lastHapticAt = 0;
    var iosSwitchInput = null;
    var iosSwitchLabel = null;

    // Hidden iOS Safari 17.4+/18+ Taptic Engine switch fallback
    function ensureIosTapticSwitch() {
        if (iosSwitchInput || !document.body) return;
        try {
            var wrap = document.createElement('div');
            wrap.setAttribute('aria-hidden', 'true');
            wrap.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;left:-9999px;top:-9999px;';
            var input = document.createElement('input');
            input.type = 'checkbox';
            input.id = 'spiddyHapticSwitch';
            input.setAttribute('switch', '');
            input.tabIndex = -1;
            var label = document.createElement('label');
            label.htmlFor = 'spiddyHapticSwitch';
            wrap.appendChild(input);
            wrap.appendChild(label);
            document.body.appendChild(wrap);
            iosSwitchInput = input;
            iosSwitchLabel = label;
        } catch (e) {}
    }

    // Subtle visual tactile impulse (gives feedback feel even without a motor)
    function microRecoil(targetEl, strength) {
        if (!targetEl || !targetEl.animate) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        try {
            var amp = strength === 'heavy' ? 3.5 : (strength === 'error' ? 5 : 1.6);
            var kf = strength === 'error'
                ? [
                    { transform: 'translate3d(0,0,0)' },
                    { transform: 'translate3d(-' + amp + 'px,0,0)' },
                    { transform: 'translate3d(' + amp + 'px,0,0)' },
                    { transform: 'translate3d(0,0,0)' },
                ]
                : [
                    { transform: 'scale(1)' },
                    { transform: 'scale(' + (1 - amp * 0.008).toFixed(4) + ')' },
                    { transform: 'scale(1)' },
                ];
            // Only animate elements whose transform isn't owned by our spring RAF loop
            if (targetEl.classList.contains('lg-lens') || targetEl.classList.contains('lg-slide-thumb')) {
                return;
            }
            targetEl.animate(kf, { duration: strength === 'error' ? 180 : 120, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        } catch (e) {}
    }

    function triggerHaptic(type, targetEl) {
        var now = performance.now();
        var isRapidTick = type === 'tick' || type === 'sliderStep' || type === 'tabTick';
        if (isRapidTick && now - lastHapticAt < 26) return;
        lastHapticAt = now;

        var pattern = HAPTIC_PATTERNS[type] !== undefined ? HAPTIC_PATTERNS[type] : (Array.isArray(type) || typeof type === 'number' ? type : HAPTIC_PATTERNS.tap);

        // 1. Android / Chrome / Edge hardware vibration (full strong intensity)
        if (supportsVibrate) {
            try {
                if (!navigator.userActivation || navigator.userActivation.hasBeenActive) {
                    navigator.vibrate(pattern);
                }
            } catch (e) {}
        } else {
            // 2. iOS Safari Taptic switch fallback
            ensureIosTapticSwitch();
            if (iosSwitchLabel) {
                try { iosSwitchLabel.click(); } catch (e) {}
            }
        }

        // 3. Visual tactile pulse for desktop / non-motor devices
        if (targetEl) {
            if (type === 'error') microRecoil(targetEl, 'error');
            else if (type === 'heavy' || type === 'success' || type === 'tabTick') microRecoil(targetEl, 'heavy');
            else microRecoil(targetEl, 'light');
        }
    }

    // Damped harmonic spring integrator
    function Spring(initial, stiffness, damping) {
        this.value = initial;
        this.target = initial;
        this.velocity = 0;
        this.stiffness = stiffness || 380;
        this.damping = damping || 28;
    }
    Spring.prototype.step = function (dt) {
        var clampedDt = Math.min(dt, 0.032);
        var force = (this.target - this.value) * this.stiffness;
        var drag = this.velocity * this.damping;
        this.velocity += (force - drag) * clampedDt;
        this.value += this.velocity * clampedDt;
        var done = Math.abs(this.target - this.value) < 0.08 && Math.abs(this.velocity) < 0.08;
        if (done) {
            this.value = this.target;
            this.velocity = 0;
        }
        return done;
    };

    // ========================================================================
    // 1. FLOATING LIQUID GLASS TAB BAR (with Grab & Swipe + Strong Haptics)
    // ========================================================================
    function initLiquidTabBar() {
        var bar = document.getElementById('lgTabBar');
        if (!bar || bar.dataset.lgInit === '1') return;
        bar.dataset.lgInit = '1';

        var lens = bar.querySelector('.lg-lens');
        var tabs = Array.prototype.slice.call(bar.querySelectorAll('.lg-tab'));
        if (!lens || tabs.length === 0) return;

        var activeTab = bar.querySelector('.lg-tab.is-active') || null;
        var currentTarget = activeTab;
        var lastHoveredTab = activeTab;

        var xSpring = new Spring(0, 420, 30);
        var wSpring = new Spring(0, 420, 32);
        var oSpring = new Spring(activeTab ? 1 : 0, 280, 26);
        var rafId = null;
        var lastTime = performance.now();

        // Scrub / swipe state
        var isScrubbing = false;
        var hasCaptured = false;
        var scrubPointerId = null;
        var scrubStartX = 0;
        var scrubMoved = false;
        var scrubTab = null;
        var suppressNextClick = false;

        function measureTab(el) {
            var barRect = bar.getBoundingClientRect();
            var rect = el.getBoundingClientRect();
            return {
                x: rect.left - barRect.left,
                w: rect.width,
                cx: rect.left - barRect.left + rect.width / 2,
                tint: el.getAttribute('data-tint') || 'default',
            };
        }

        function findTabAtClientX(clientX) {
            var best = null;
            var bestDist = Infinity;
            for (var i = 0; i < tabs.length; i++) {
                var r = tabs[i].getBoundingClientRect();
                if (clientX >= r.left && clientX <= r.right) return tabs[i];
                var cx = r.left + r.width / 2;
                var d = Math.abs(clientX - cx);
                if (d < bestDist) {
                    bestDist = d;
                    best = tabs[i];
                }
            }
            return best;
        }

        function applyLens(scrubScale) {
            var speed = Math.abs(xSpring.velocity);
            var stretchX = 1 + Math.min(speed / 2200, 0.11);
            var squashY = 1 - Math.min(speed / 4000, 0.06);
            if (scrubScale) {
                stretchX *= 1.045;
                squashY *= 1.06;
            }
            lens.style.width = Math.max(0, wSpring.value).toFixed(2) + 'px';
            lens.style.transform =
                'translate3d(' + xSpring.value.toFixed(2) + 'px, 0, 0) scale(' +
                stretchX.toFixed(3) + ', ' + squashY.toFixed(3) + ')';
            lens.style.opacity = Math.max(0, Math.min(1, oSpring.value)).toFixed(3);
        }

        function tick(now) {
            var dt = (now - lastTime) / 1000;
            lastTime = now;
            var d1 = xSpring.step(dt);
            var d2 = wSpring.step(dt);
            var d3 = oSpring.step(dt);
            applyLens(isScrubbing);
            if (!d1 || !d2 || !d3 || isScrubbing) {
                rafId = requestAnimationFrame(tick);
            } else {
                rafId = null;
            }
        }

        function wake() {
            if (!rafId) {
                lastTime = performance.now();
                rafId = requestAnimationFrame(tick);
            }
        }

        function setVisualActive(el) {
            tabs.forEach(function (t) {
                t.classList.toggle('is-active', t === el);
            });
        }

        function moveLensTo(el, instant) {
            if (!el) {
                oSpring.target = 0;
                wake();
                return;
            }
            var m = measureTab(el);
            lens.setAttribute('data-tint', m.tint);
            currentTarget = el;
            if (instant) {
                xSpring.value = xSpring.target = m.x;
                wSpring.value = wSpring.target = m.w;
                oSpring.value = oSpring.target = 1;
                xSpring.velocity = wSpring.velocity = oSpring.velocity = 0;
                applyLens(isScrubbing);
            } else {
                if (oSpring.value < 0.05) {
                    xSpring.value = m.x;
                    wSpring.value = m.w;
                }
                xSpring.target = m.x;
                wSpring.target = m.w;
                oSpring.target = 1;
                wake();
            }
        }

        function activateTab(el) {
            if (!el) return;
            triggerHaptic('heavy', bar);
            var tabKey = el.getAttribute('data-tab');
            if (tabKey === 'rooms') {
                setVisualActive(el);
                moveLensTo(el, false);
                if (typeof window.openRoomModal === 'function') {
                    window.openRoomModal();
                }
            } else {
                var href = el.getAttribute('href');
                if (href) {
                    setVisualActive(el);
                    moveLensTo(el, false);
                    // Short beat so user feels the heavy haptic & sees the lens arrive
                    setTimeout(function () {
                        window.location.href = href;
                    }, 95);
                }
            }
        }

        if (activeTab) {
            moveLensTo(activeTab, true);
        }

        // Pointer spotlight sheen + hover preview
        bar.addEventListener('pointermove', function (e) {
            var r = bar.getBoundingClientRect();
            var px = ((e.clientX - r.left) / r.width) * 100;
            var py = ((e.clientY - r.top) / r.height) * 100;
            bar.style.setProperty('--lg-px', px.toFixed(1) + '%');
            bar.style.setProperty('--lg-py', py.toFixed(1) + '%');

            if (!isScrubbing) return;
            if (scrubPointerId !== null && e.pointerId !== scrubPointerId) return;

            var delta = Math.abs(e.clientX - scrubStartX);
            if (delta > 10) {
                scrubMoved = true;
                bar.classList.add('is-scrubbing');
                // Capture pointer ONLY once user actually starts swiping — never steal simple taps!
                if (!hasCaptured) {
                    hasCaptured = true;
                    try { bar.setPointerCapture(e.pointerId); } catch (err) {}
                }
            }
            if (!scrubMoved) return;

            // Magnetically glide the pill directly under the finger / cursor
            var over = findTabAtClientX(e.clientX);
            if (over) {
                var om = measureTab(over);
                var pad = 6;
                var minX = pad;
                var maxX = Math.max(pad, r.width - om.w - pad);
                var desiredX = (e.clientX - r.left) - om.w / 2;
                xSpring.target = Math.max(minX, Math.min(maxX, desiredX));
                wSpring.target = om.w;
                oSpring.target = 1;
                lens.setAttribute('data-tint', om.tint);
                wake();

                if (over !== scrubTab) {
                    scrubTab = over;
                    setVisualActive(over);
                    // STRONG sensitive haptic bump every time the pill crosses to a new tab!
                    triggerHaptic('tabTick', bar);
                }
            }
        });

        bar.addEventListener('pointerdown', function (e) {
            if (e.button && e.button !== 0) return;
            isScrubbing = true;
            hasCaptured = false;
            scrubPointerId = e.pointerId;
            scrubStartX = e.clientX;
            scrubMoved = false;
            scrubTab = findTabAtClientX(e.clientX);
            if (scrubTab) {
                moveLensTo(scrubTab, false);
                triggerHaptic('dragStart', bar);
            }
        });

        function finishScrub(e) {
            if (!isScrubbing) return;
            if (scrubPointerId !== null && e.pointerId !== scrubPointerId) return;
            isScrubbing = false;
            bar.classList.remove('is-scrubbing');
            if (hasCaptured) {
                hasCaptured = false;
                try { bar.releasePointerCapture(e.pointerId); } catch (err) {}
            }
            scrubPointerId = null;

            var target = findTabAtClientX(e.clientX) || scrubTab;
            if (scrubMoved && target) {
                suppressNextClick = true;
                setTimeout(function () { suppressNextClick = false; }, 220);
                // If user swiped to a different tab or released deliberately, activate it!
                if (target !== activeTab || target.getAttribute('data-tab') === 'rooms') {
                    activateTab(target);
                } else {
                    moveLensTo(target, false);
                    triggerHaptic('snapBack', bar);
                }
            } else {
                // Clean tap: native click on <a> / <button> handles navigation immediately!
                if (target) moveLensTo(target, false);
            }
            scrubMoved = false;
        }

        bar.addEventListener('pointerup', finishScrub);
        bar.addEventListener('pointercancel', finishScrub);

        tabs.forEach(function (tab) {
            tab.addEventListener('pointerenter', function (e) {
                if (isScrubbing || e.pointerType === 'touch') return;
                moveLensTo(tab, false);
                if (tab !== lastHoveredTab) {
                    lastHoveredTab = tab;
                    triggerHaptic('tick');
                }
            });
            tab.addEventListener('focus', function () {
                moveLensTo(tab, false);
            });
            tab.addEventListener('click', function (e) {
                if (suppressNextClick) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                triggerHaptic('heavy', bar);
                moveLensTo(tab, false);
                if (tab.getAttribute('data-tab') === 'rooms') {
                    setVisualActive(tab);
                }
            });
        });

        bar.addEventListener('pointerleave', function () {
            if (isScrubbing) return;
            lastHoveredTab = activeTab;
            if (bar.dataset.modalOpen === '1') {
                var roomsTab = bar.querySelector('[data-tab="rooms"]');
                if (roomsTab) {
                    moveLensTo(roomsTab, false);
                    return;
                }
            }
            moveLensTo(activeTab, false);
        });

        window.addEventListener('resize', function () {
            if (currentTarget && oSpring.target > 0) {
                moveLensTo(currentTarget, true);
            }
        });

        // Sync Rooms modal state with the lens
        window.syncLiquidTabBarModal = function (isOpen) {
            bar.dataset.modalOpen = isOpen ? '1' : '0';
            triggerHaptic('modal', bar);
            if (isOpen) {
                var roomsTab = bar.querySelector('[data-tab="rooms"]');
                setVisualActive(roomsTab);
                moveLensTo(roomsTab, false);
            } else {
                setVisualActive(activeTab);
                moveLensTo(activeTab, false);
            }
        };
    }

    // ========================================================================
    // 2. LIQUID GLASS SLIDE TO CONFIRM (with Progressive Heavy Haptic Detents)
    // ========================================================================
    function createSlideController(root, options) {
        options = options || {};
        if (!root || root._lgSlide) return root && root._lgSlide;

        var thumb = root.querySelector('.lg-slide-thumb');
        var fill = root.querySelector('.lg-slide-fill');
        var label = root.querySelector('.lg-slide-label');
        var defaultText = root.getAttribute('data-label') || 'Slide to confirm';
        var threshold = parseFloat(root.getAttribute('data-threshold') || '0.84');

        var posSpring = new Spring(0, 440, 32);
        var dragging = false;
        var startClientX = 0;
        var startPos = 0;
        var currentPos = 0;
        var maxDist = 1;
        var busy = false;
        var done = false;
        var disabled = root.classList.contains('is-disabled');
        var rafId = null;
        var lastTime = performance.now();
        var lastPointerX = 0;
        var lastPointerTime = 0;
        var dragVelocity = 0;
        var lastDetent = -1;
        var crossedThreshold = false;

        function measureMax() {
            var trackW = root.clientWidth;
            var thumbW = thumb.offsetWidth || 44;
            var pad = 8; // 4px left + 4px right
            maxDist = Math.max(1, trackW - thumbW - pad);
            return maxDist;
        }

        function setVisual(pos, vel) {
            currentPos = Math.max(0, Math.min(maxDist, pos));
            var progress = maxDist > 0 ? currentPos / maxDist : 0;
            var thumbW = thumb.offsetWidth || 44;
            var speed = Math.abs(vel || 0);
            var stretch = dragging ? (1 + Math.min(speed / 1700, 0.14)) : (1 + Math.min(speed / 2500, 0.08));
            var squash = dragging ? (1 - Math.min(speed / 3400, 0.08)) : (1 - Math.min(speed / 4200, 0.04));

            thumb.style.transform =
                'translate3d(' + currentPos.toFixed(2) + 'px, 0, 0) scale(' +
                stretch.toFixed(3) + ', ' + squash.toFixed(3) + ')';
            fill.style.width = (currentPos + thumbW + 4).toFixed(2) + 'px';
            if (currentPos <= 0.5 && !busy && !done) {
                fill.style.width = '0px';
            }

            if (!busy && !done) {
                var labelOpacity = Math.max(0, 1 - progress * 1.35);
                label.style.opacity = labelOpacity.toFixed(3);
                label.style.transform = 'translate3d(' + (progress * 14).toFixed(1) + 'px, 0, 0)';
            }

            // Sensitive progressive haptic detents every ~10% of the slide!
            if (dragging) {
                var detent = Math.floor(progress * 10);
                if (detent !== lastDetent && detent >= 1 && detent <= 9) {
                    lastDetent = detent;
                    // Strength ramps up heavily as the user approaches the end (20ms -> 52ms!)
                    triggerHaptic(18 + detent * 4);
                }
                if (progress >= threshold && !crossedThreshold) {
                    crossedThreshold = true;
                    triggerHaptic([45, 18, 65], root);
                } else if (progress < threshold - 0.05 && crossedThreshold) {
                    crossedThreshold = false;
                }
            }

            thumb.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
        }

        function tick(now) {
            var dt = (now - lastTime) / 1000;
            lastTime = now;
            var settled = posSpring.step(dt);
            setVisual(posSpring.value, posSpring.velocity);
            if (!settled && !dragging) {
                rafId = requestAnimationFrame(tick);
            } else {
                rafId = null;
            }
        }

        function springTo(target) {
            measureMax();
            posSpring.value = currentPos;
            posSpring.target = Math.max(0, Math.min(maxDist, target));
            posSpring.velocity = dragging ? dragVelocity * 0.45 : posSpring.velocity;
            if (!rafId) {
                lastTime = performance.now();
                rafId = requestAnimationFrame(tick);
            }
        }

        function setLabelContent(text, withSpinner) {
            if (withSpinner) {
                label.innerHTML = '';
                var sp = document.createElement('span');
                sp.className = 'lg-slide-spinner';
                sp.setAttribute('aria-hidden', 'true');
                label.appendChild(sp);
                var txt = document.createElement('span');
                txt.textContent = text;
                label.appendChild(txt);
            } else {
                label.textContent = text;
            }
            label.style.opacity = '1';
            label.style.transform = 'translate3d(0, 0, 0)';
        }

        function reset(nextText, isError) {
            busy = false;
            done = false;
            lastDetent = -1;
            crossedThreshold = false;
            root.classList.remove('is-busy', 'is-done', 'is-dragging');
            root.classList.toggle('is-error', Boolean(isError));
            setLabelContent(nextText || defaultText, false);
            springTo(0);
            if (isError) {
                triggerHaptic('error', root);
                root.classList.remove('is-shake');
                void root.offsetWidth;
                root.classList.add('is-shake');
                setTimeout(function () {
                    root.classList.remove('is-shake');
                }, 480);
            } else {
                triggerHaptic('snapBack', root);
            }
            setTimeout(function () {
                if (!busy && !done) {
                    root.classList.remove('is-error');
                    if (isError && nextText && nextText !== defaultText) {
                        setLabelContent(defaultText, false);
                    }
                }
            }, 2400);
        }

        function setBusy(text) {
            busy = true;
            done = false;
            measureMax();
            root.classList.remove('is-dragging', 'is-error', 'is-done');
            root.classList.add('is-busy');
            springTo(maxDist);
            setLabelContent(text || 'Working…', true);
        }

        function setDone(text) {
            busy = false;
            done = true;
            measureMax();
            root.classList.remove('is-dragging', 'is-error', 'is-busy');
            root.classList.add('is-done');
            springTo(maxDist);
            setLabelContent(text || 'Done ✓', false);
            triggerHaptic('success', root);
        }

        function setDisabled(flag, text) {
            disabled = Boolean(flag);
            root.classList.toggle('is-disabled', disabled);
            thumb.disabled = disabled;
            if (text) setLabelContent(text, false);
        }

        function completeConfirm() {
            if (busy || done || disabled) return;
            measureMax();
            dragging = false;
            lastDetent = -1;
            crossedThreshold = false;
            root.classList.remove('is-dragging');
            if (typeof options.onConfirm === 'function') {
                var res = options.onConfirm(controller);
                if (res === false) {
                    reset(defaultText, true);
                    return;
                }
                if (typeof res === 'string') {
                    reset(res, true);
                    return;
                }
            }
            triggerHaptic('heavy', root);
            if (!busy && !done) {
                setBusy(root.getAttribute('data-busy-label') || 'Processing…');
            }
        }

        function onPointerDown(e) {
            if (busy || done || disabled) return;
            if (e.button && e.button !== 0) return;
            e.preventDefault();
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            measureMax();
            dragging = true;
            lastDetent = 0;
            crossedThreshold = false;
            root.classList.add('is-dragging');
            root.classList.remove('is-error');
            startClientX = e.clientX;
            startPos = currentPos;
            lastPointerX = e.clientX;
            lastPointerTime = performance.now();
            dragVelocity = 0;
            triggerHaptic('dragStart', root);
            try { thumb.setPointerCapture(e.pointerId); } catch (err) {}
        }

        function onPointerMove(e) {
            if (!dragging) return;
            var now = performance.now();
            var dt = Math.max(1, now - lastPointerTime) / 1000;
            dragVelocity = (e.clientX - lastPointerX) / dt;
            lastPointerX = e.clientX;
            lastPointerTime = now;
            setVisual(startPos + (e.clientX - startClientX), dragVelocity);
        }

        function onPointerUp(e) {
            if (!dragging) return;
            dragging = false;
            root.classList.remove('is-dragging');
            try { thumb.releasePointerCapture(e.pointerId); } catch (err) {}
            var progress = maxDist > 0 ? currentPos / maxDist : 0;
            if (progress >= threshold) {
                completeConfirm();
            } else {
                triggerHaptic('snapBack');
                springTo(0);
            }
        }

        thumb.addEventListener('pointerdown', onPointerDown);
        thumb.addEventListener('pointermove', onPointerMove);
        thumb.addEventListener('pointerup', onPointerUp);
        thumb.addEventListener('pointercancel', onPointerUp);

        thumb.addEventListener('keydown', function (e) {
            if (busy || done || disabled) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                completeConfirm();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                measureMax();
                var next = currentPos + maxDist * 0.25;
                triggerHaptic('sliderStep');
                if (next >= maxDist * threshold) {
                    completeConfirm();
                } else {
                    springTo(next);
                }
            }
        });

        window.addEventListener('resize', function () {
            measureMax();
            if (busy || done) {
                currentPos = maxDist;
                setVisual(maxDist, 0);
            } else if (!dragging && currentPos > maxDist) {
                springTo(0);
            }
        });

        var controller = {
            root: root,
            reset: reset,
            setBusy: setBusy,
            setDone: setDone,
            setDisabled: setDisabled,
            setLabel: function (text, withSpinner) {
                setLabelContent(text, Boolean(withSpinner));
            },
            shake: function (errText) {
                reset(errText || defaultText, true);
            },
            isBusy: function () { return busy; },
            isDone: function () { return done; },
            setOptions: function (nextOpts) {
                options = Object.assign({}, options, nextOpts || {});
            },
        };

        root._lgSlide = controller;
        return controller;
    }

    // ========================================================================
    // 3. ON-SCROLL ANIMATIONS, PROGRESS BAR, PARALLAX & HEAVY SCROLL HAPTICS
    // ========================================================================
    function initScrollFX() {
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // 3a. Top Scroll Progress Hairline Bar
        var progBar = null;
        if (!document.getElementById('spiddyScrollProgress')) {
            var progWrap = document.createElement('div');
            progWrap.id = 'spiddyScrollProgress';
            progWrap.className = 'spiddy-scroll-progress';
            progWrap.setAttribute('aria-hidden', 'true');
            progBar = document.createElement('div');
            progBar.className = 'spiddy-scroll-progress-bar';
            progWrap.appendChild(progBar);
            document.body.appendChild(progWrap);
        } else {
            progBar = document.querySelector('#spiddyScrollProgress .spiddy-scroll-progress-bar');
        }

        function flashBumpUI() {
            if (progBar) {
                progBar.classList.add('is-bump');
                clearTimeout(flashBumpUI._t1);
                flashBumpUI._t1 = setTimeout(function () {
                    progBar.classList.remove('is-bump');
                }, 170);
            }
            var tabWrap = document.querySelector('.lg-tabbar-wrap');
            if (tabWrap) {
                tabWrap.classList.add('is-scroll-bump');
                clearTimeout(flashBumpUI._t2);
                flashBumpUI._t2 = setTimeout(function () {
                    tabWrap.classList.remove('is-scroll-bump');
                }, 190);
            }
        }

        // 3b. Staggered Scroll Reveal via IntersectionObserver (fast, crisp, zero lag)
        var animTargets = [];
        var heroEls = Array.prototype.slice.call(document.querySelectorAll('[data-page-hero] [data-reveal]'));
        var revealEls = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
        var groups = Array.prototype.slice.call(document.querySelectorAll('[data-stagger-group]'));
        var sections = Array.prototype.slice.call(document.querySelectorAll('main section, footer'));

        // Immediately animate above-the-fold hero elements with smooth stagger
        heroEls.forEach(function (el, i) {
            if (reduced) return;
            el.classList.add('spiddy-anim-ready');
            el.style.setProperty('--spiddy-delay', Math.min(i * 65, 360) + 'ms');
            requestAnimationFrame(function () {
                requestAnimationFrame(function () {
                    el.classList.add('spiddy-anim-in');
                });
            });
        });

        // Tag non-hero reveal elements
        revealEls.forEach(function (el) {
            if (reduced) return;
            if (el.closest('[data-page-hero]') || el.closest('nav')) return;
            el.classList.add('spiddy-anim-ready');
            el.style.setProperty('--spiddy-delay', '0ms');
            animTargets.push(el);
        });

        // Tag stagger-group children (cards)
        groups.forEach(function (group) {
            if (reduced) return;
            var children = Array.prototype.slice.call(group.querySelectorAll('[data-page-card], :scope > *'));
            var inHero = Boolean(group.closest('[data-page-hero]'));
            children.forEach(function (child, i) {
                child.classList.add('spiddy-anim-ready');
                child.style.setProperty('--spiddy-delay', Math.min(i * 60, 360) + 'ms');
                if (inHero) {
                    requestAnimationFrame(function () {
                        requestAnimationFrame(function () {
                            child.classList.add('spiddy-anim-in');
                        });
                    });
                } else {
                    animTargets.push(child);
                }
            });
        });

        if ('IntersectionObserver' in window) {
            // Reveal observer (re-animates crisply when entering viewport!)
            var revealIO = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('spiddy-anim-in');
                    } else if (entry.boundingClientRect.top > window.innerHeight * 0.92) {
                        // Reset only elements below the fold so scrolling down always replays smoothly
                        entry.target.classList.remove('spiddy-anim-in');
                    }
                });
            }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

            animTargets.forEach(function (el) {
                // If already visible on load, reveal immediately
                var r = el.getBoundingClientRect();
                if (r.top < window.innerHeight * 0.95) {
                    requestAnimationFrame(function () { el.classList.add('spiddy-anim-in'); });
                }
                revealIO.observe(el);
            });

            // Section divider draw + STRONG section-crossing scroll haptic!
            var lastSectionEl = null;
            var lastSectionHapticAt = 0;
            var secIO = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('spiddy-sec-in');
                        var now = performance.now();
                        if (entry.target !== lastSectionEl && window.scrollY > 40 && now - lastSectionHapticAt > 260) {
                            lastSectionEl = entry.target;
                            lastSectionHapticAt = now;
                            triggerHaptic([38, 16, 48]);
                            flashBumpUI();
                        }
                    }
                });
            }, { threshold: 0.25 });

            sections.forEach(function (s) { secIO.observe(s); });
        } else {
            animTargets.forEach(function (el) { el.classList.add('spiddy-anim-in'); });
            sections.forEach(function (s) { s.classList.add('spiddy-sec-in'); });
        }

        // 3c. Continuous Scroll Progress + Parallax + Scroll Detent & End-Stop Haptics
        var lastScrollY = window.scrollY || 0;
        var lastDetentBucket = Math.floor(lastScrollY / 220);
        var hitTop = lastScrollY <= 2;
        var hitBottom = false;
        var scrollRaf = null;
        var scrollIdleTimer = null;
        var tabWrapEl = document.querySelector('.lg-tabbar-wrap');
        var heroCardImg = document.querySelector('[data-page-hero] .md\\:flex img');

        function updateOnScroll() {
            scrollRaf = null;
            var y = window.scrollY || 0;
            var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            var pct = Math.max(0, Math.min(100, (y / docH) * 100));

            if (progBar) {
                progBar.style.width = pct.toFixed(2) + '%';
            }

            // Gentle hero parallax depth on desktop
            if (!reduced && heroCardImg && y < 700) {
                var shift = y * 0.14;
                var scale = 1 - Math.min(y / 2800, 0.08);
                heroCardImg.style.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';
            }

            // Reactive floating tab bar micro-dip when scrolling down fast
            var dy = y - lastScrollY;
            if (tabWrapEl && Math.abs(dy) > 4) {
                if (dy > 0 && y > 60) {
                    tabWrapEl.classList.add('is-scroll-down');
                } else {
                    tabWrapEl.classList.remove('is-scroll-down');
                }
                clearTimeout(scrollIdleTimer);
                scrollIdleTimer = setTimeout(function () {
                    tabWrapEl.classList.remove('is-scroll-down');
                }, 190);
            }

            // Mechanical dial detent haptic every ~220px of scrolling
            var bucket = Math.floor(y / 220);
            if (bucket !== lastDetentBucket && Math.abs(dy) > 2) {
                lastDetentBucket = bucket;
                triggerHaptic(22);
                flashBumpUI();
            }

            // Solid end-stop haptic at very top / bottom of page
            if (y <= 2 && !hitTop) {
                hitTop = true;
                triggerHaptic([42, 18, 56]);
                flashBumpUI();
            } else if (y > 24) {
                hitTop = false;
            }
            if (docH > 120 && y >= docH - 6 && !hitBottom) {
                hitBottom = true;
                triggerHaptic([48, 20, 62]);
                flashBumpUI();
            } else if (y < docH - 40) {
                hitBottom = false;
            }

            lastScrollY = y;
        }

        window.addEventListener('scroll', function () {
            if (!scrollRaf) {
                scrollRaf = requestAnimationFrame(updateOnScroll);
            }
        }, { passive: true });

        updateOnScroll();
    }

    // Global sensitive haptic listener on buttons, links, checkboxes & inputs
    function initGlobalHaptics() {
        document.addEventListener('pointerdown', function (e) {
            var el = e.target.closest('button, a, [role="button"], input[type="checkbox"], input[type="radio"], select, summary');
            if (!el) return;
            // Tab bar & slider thumbs manage their own richer haptic curves
            if (el.closest('#lgTabBar') || el.closest('.lg-slide')) return;
            triggerHaptic('tap', el);
        }, { passive: true });
    }

    // Public API
    window.SpiddyHaptics = {
        trigger: triggerHaptic,
        patterns: HAPTIC_PATTERNS,
        supported: supportsVibrate,
    };

    window.SpiddyLiquidGlass = {
        initTabBar: initLiquidTabBar,
        initSlide: createSlideController,
        initScrollFX: initScrollFX,
        haptic: triggerHaptic,
    };

    function boot() {
        ensureIosTapticSwitch();
        initLiquidTabBar();
        initGlobalHaptics();
        initScrollFX();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
