/* Interactive lesson viewer for Fatema's PowerPoint decks.
   The slides are pictures of the real .pptx slides; the clickable areas come
   from the hyperlinks inside the deck, placed at their own coordinates. */
(function () {
  var D = window.DECK;
  if (!D) return;

  var q = new URLSearchParams(location.search);
  var lang = q.get('lang') === 'ar' ? 'ar' : 'en';
  var root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';

  var S = {
    back:   { en: 'Portfolio', ar: 'البورتفوليو' },
    prev:   { en: 'Previous', ar: 'السابق' },
    next:   { en: 'Next', ar: 'التالي' },
    zoom:   { en: 'Zoom', ar: 'تكبير' },
    fit:    { en: 'Fit', ar: 'ملاءمة' },
    hint:   { en: 'Tap anything on the slide that looks like a button. It works here, as it does in PowerPoint.',
              ar: 'اضغط أي شيء في الشريحة يبدو زرًّا. يعمل هنا كما يعمل في باوربوينت.' },
    hintPhone:{ en: 'Tap the buttons on the slide; they work here. Tap Zoom to read a slide larger, or turn the phone sideways.',
              ar: 'اضغط أزرار الشريحة؛ تعمل هنا. اضغط «تكبير» لترى الشريحة أكبر، أو أدر الهاتف أفقيًّا.' },
    slideOf:{ en: 'Slide {n} of {t}', ar: 'شريحة {n} من {t}' },
    go:     { en: 'Go to slide {n}', ar: 'انتقل إلى الشريحة {n}' },
    alt:    { en: '{title}, slide {n}', ar: '{title}، الشريحة {n}' }
  };
  function t(k) { return S[k][lang]; }
  function arDigits(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'[+d]; });
  }
  function num(n) { return lang === 'ar' ? arDigits(n) : String(n); }
  function fill(s, map) { return s.replace(/\{(\w+)\}/g, function (_, k) { return map[k]; }); }

  var title = lang === 'ar' ? (D.titleAr || D.titleEn) : D.titleEn;

  var elName = document.querySelector('.lv-name');
  var elBack = document.querySelector('.lv-back');
  var elBackT = document.querySelector('.lv-back-t');
  var elCount = document.querySelector('.lv-count');
  var elZoom = document.querySelector('.lv-zoom');
  var elBar = document.querySelector('.lv-progress i');
  var elStage = document.getElementById('stage');
  var elFrame = document.getElementById('frame');
  var elImg = document.getElementById('img');
  var elHits = document.getElementById('hits');
  var elHint = document.getElementById('hint');
  var elPrev = document.getElementById('prev');
  var elNext = document.getElementById('next');

  elName.textContent = title;
  document.title = title + (lang === 'ar' ? ' — درس تفاعلي' : ' — interactive lesson') + ' · Fatema Sameh';
  elBackT.textContent = t('back');
  elBack.href = '../../index.html' + (lang === 'ar' ? '?lang=ar' : '') + '#decks';
  elBack.setAttribute('aria-label', lang === 'ar' ? 'العودة إلى البورتفوليو' : 'Back to the portfolio');
  elZoom.textContent = t('zoom');
  var portrait = window.matchMedia('(max-width:560px) and (orientation:portrait)').matches;
  elHint.textContent = portrait ? S.hintPhone[lang] : t('hint');
  elPrev.innerHTML = '<span class="arw" aria-hidden="true">\u2039</span><span class="lbl">' + t('prev') + '</span>';
  elNext.innerHTML = '<span class="lbl">' + t('next') + '</span><span class="arw" aria-hidden="true">\u203A</span>';

  // The frame keeps the deck's own proportions and fits whatever room is left.
  var ar = D.w && D.h ? D.w / D.h : 16 / 9;
  elFrame.style.setProperty('--ratio', (D.w && D.h ? D.w + ' / ' + D.h : '16 / 9'));
  function fit() {
    var w = elStage.clientWidth, h = elStage.clientHeight;
    if (!w || !h) return;
    var fw;
    if (elStage.classList.contains('is-zoomed')) {
      // Enlarged: at least as big as the screen is tall, so the slide is
      // readable and pans sideways.
      fw = Math.max(w * 1.8, h * ar);
    } else {
      fw = Math.min(w, h * ar);
    }
    elFrame.style.width = fw + 'px';
    elFrame.style.height = (fw / ar) + 'px';
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', function () { setTimeout(fit, 120); });
  if (window.ResizeObserver) new ResizeObserver(fit).observe(elStage);

  // Take the slide's own paper colour so a phone shows the lesson edge to edge.
  function samplePaper() {
    try {
      var cv = document.createElement('canvas');
      cv.width = 1; cv.height = 1;
      var ctx = cv.getContext('2d');
      ctx.drawImage(elImg, 2, 2, 8, 8, 0, 0, 1, 1);
      var d = ctx.getImageData(0, 0, 1, 1).data;
      elStage.style.setProperty('--slide-bg', 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')');
    } catch (e) {}
  }
  elImg.addEventListener('load', function () { samplePaper(); fit(); });

  var base = D.base || '';
  function src(n) { return base + (n < 10 ? '0' + n : '' + n) + '.webp'; }

  var preloaded = {};
  function preload(n) {
    if (n < 1 || n > D.count || preloaded[n]) return;
    preloaded[n] = true;
    var im = new Image(); im.src = src(n);
  }

  var current = 1;
  var trail = [1];
  var seenHint = false;

  function paintCount() {
    elCount.textContent = fill(t('slideOf'), { n: num(current), t: num(D.count) });
    elBar.style.width = (current / D.count * 100) + '%';
    elPrev.disabled = current <= 1 && trail.length <= 1;
    elNext.disabled = current >= D.count;
  }

  function buildHits(slide) {
    elHits.textContent = '';
    var links = (slide && slide.links) || [];
    links.forEach(function (l) {
      if (!l.to) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-hit';
      b.style.left = ((l.x + l.w / 2) * 100) + '%';
      b.style.top = ((l.y + l.h / 2) * 100) + '%';
      b.style.setProperty('--w', (l.w * 100) + '%');
      b.style.setProperty('--h', (l.h * 100) + '%');
      b.dataset.to = l.to;
      var label = l.tip ? l.tip : fill(t('go'), { n: num(l.to) });
      b.setAttribute('aria-label', label);
      b.title = label;
      elHits.appendChild(b);
    });
  }

  function render(n) {
    n = Math.max(1, Math.min(D.count, n));
    current = n;
    elImg.src = src(n);
    elImg.alt = fill(t('alt'), { title: title, n: num(n) });
    buildHits(D.slides[n - 1]);
    paintCount();
    preload(n + 1); preload(n - 1);
    try { history.replaceState(null, '', '#s=' + n); } catch (e) {}
  }

  function go(n) {
    n = Math.max(1, Math.min(D.count, n));
    if (trail[trail.length - 1] !== n) trail.push(n);
    render(n);
  }

  function step(d) {
    if (d > 0) {
      if (current < D.count) go(current + 1);
    } else {
      if (trail.length > 1) { trail.pop(); render(trail[trail.length - 1]); }
      else if (current > 1) render(current - 1);
    }
  }

  function hideHint() {
    if (seenHint) return;
    seenHint = true;
    elHint.classList.add('is-off');
    elHint.setAttribute('aria-hidden', 'true');
  }

  elHits.addEventListener('click', function (e) {
    var b = e.target.closest('.lv-hit');
    if (!b) return;
    hideHint();
    b.classList.add('is-pressed');
    setTimeout(function () { b.classList.remove('is-pressed'); }, 180);
    var to = +b.dataset.to;
    if (to) setTimeout(function () { go(to); }, 60);
  });

  elPrev.addEventListener('click', function () { hideHint(); step(-1); });
  elNext.addEventListener('click', function () { hideHint(); step(1); });

  elZoom.addEventListener('click', function () {
    var on = elStage.classList.toggle('is-zoomed');
    elZoom.setAttribute('aria-pressed', on ? 'true' : 'false');
    elZoom.textContent = on ? t('fit') : t('zoom');
    if (!on) elStage.scrollTo(0, 0);
    fit();
  });

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var rtl = lang === 'ar';
    if (e.key === 'ArrowRight') { hideHint(); step(rtl ? -1 : 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { hideHint(); step(rtl ? 1 : -1); e.preventDefault(); }
    else if (e.key === 'PageDown' || e.key === ' ') { hideHint(); step(1); e.preventDefault(); }
    else if (e.key === 'PageUp') { hideHint(); step(-1); e.preventDefault(); }
    else if (e.key === 'Home') { hideHint(); go(1); e.preventDefault(); }
    else if (e.key === 'End') { hideHint(); go(D.count); e.preventDefault(); }
  });

  // A pasted #s= link, or the browser's own back button, moves the lesson too.
  window.addEventListener('hashchange', function () {
    var mm = /^#s=(\d+)$/.exec(location.hash || '');
    if (!mm) return;
    var n = Math.max(1, Math.min(D.count, +mm[1]));
    if (n === current) return;
    if (trail[trail.length - 1] !== n) trail.push(n);
    render(n);
  });

  // Swipe: left goes forward in English, right goes forward in Arabic.
  var sx = 0, sy = 0, tracking = false;
  elStage.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { tracking = false; return; }
    tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  elStage.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var dx = e.changedTouches[0].clientX - sx;
    var dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    hideHint();
    var forward = lang === 'ar' ? dx > 0 : dx < 0;
    step(forward ? 1 : -1);
  }, { passive: true });

  var m = /^#s=(\d+)$/.exec(location.hash || '');
  var start = m ? +m[1] : 1;
  fit();
  render(start);
})();
