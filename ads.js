(function () {
  window.AGELIUS_ADS_CONFIG = {
    enabled: false,
    publisherId: 'ca-pub-5384675685161579',
    hubBannerSlotId: '', // Add your responsive Display ad unit slot ID if AdSense is later approved
    testMode: false, // Set true to test H5 adBreak() with data-adbreak-test="on"
    frequencyHint: '30s'
  };

  let initialized = false;

  function isActive() {
    const cfg = window.AGELIUS_ADS_CONFIG;
    return Boolean(
      cfg &&
      cfg.enabled === true &&
      typeof cfg.publisherId === 'string' &&
      cfg.publisherId.startsWith('ca-pub-') &&
      !cfg.publisherId.includes('XXXX')
    );
  }

  function hydrateHubBanner(cfg) {
    const slot = document.getElementById('hub-ad-slot');
    if (!slot) return;

    const ins = slot.querySelector('ins.adsbygoogle');
    if (!ins || !cfg.hubBannerSlotId || String(cfg.hubBannerSlotId).includes('XXXX')) {
      return;
    }

    ins.setAttribute('data-ad-client', cfg.publisherId);
    ins.setAttribute('data-ad-slot', String(cfg.hubBannerSlotId));
    slot.hidden = false;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (_) {
      // Ad blockers or pending script load should not break the hub UI.
    }
  }

  function init() {
    if (initialized || !isActive()) return;
    initialized = true;

    const cfg = window.AGELIUS_ADS_CONFIG;
    window.adsbygoogle = window.adsbygoogle || [];

    if (typeof window.adBreak !== 'function') {
      window.adBreak = function (o) {
        window.adsbygoogle.push(o);
      };
    }
    if (typeof window.adConfig !== 'function') {
      window.adConfig = function (o) {
        window.adsbygoogle.push(o);
      };
    }

    const existingScript = document.querySelector('script[src*="adsbygoogle.js"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src =
        'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
        encodeURIComponent(cfg.publisherId);
      script.crossOrigin = 'anonymous';
      script.setAttribute('data-ad-frequency-hint', cfg.frequencyHint || '30s');
      if (cfg.testMode) {
        script.setAttribute('data-adbreak-test', 'on');
      }
      document.head.appendChild(script);
    } else {
      existingScript.setAttribute('data-ad-frequency-hint', cfg.frequencyHint || '30s');
      if (cfg.testMode) {
        existingScript.setAttribute('data-adbreak-test', 'on');
      }
    }

    window.adConfig({ preloadAdBreaks: 'on' });
    hydrateHubBanner(cfg);
  }

  function triggerBreak(options) {
    const opts = options || {};
    const afterBreak = typeof opts.afterBreak === 'function' ? opts.afterBreak : function () {};

    if (!isActive() || typeof window.adBreak !== 'function') {
      afterBreak();
      return;
    }

    let finished = false;
    let suspendedAudio = false;
    const audioCtx = opts.audioCtx || null;

    function finishOnce() {
      if (finished) return;
      finished = true;
      clearTimeout(fallbackTimer);
      afterBreak();
    }

    // Prevent game freeze if an ad blocker suppresses adsbygoogle.js callbacks.
    const fallbackTimer = setTimeout(finishOnce, 1500);

    try {
      window.adBreak({
        type: opts.type || 'next',
        name: opts.name || 'transition',
        beforeAd: function () {
          if (audioCtx && audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
            audioCtx.suspend().catch(function () {});
            suspendedAudio = true;
          }
          if (typeof opts.beforeAd === 'function') {
            opts.beforeAd();
          }
        },
        afterAd: function () {
          if (suspendedAudio && audioCtx && typeof audioCtx.resume === 'function') {
            audioCtx.resume().catch(function () {});
          }
          if (typeof opts.afterAd === 'function') {
            opts.afterAd();
          }
        },
        adBreakDone: function () {
          finishOnce();
        }
      });
    } catch (_) {
      finishOnce();
    }
  }

  window.AgeliusAds = {
    isActive: isActive,
    init: init,
    triggerBreak: triggerBreak
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
