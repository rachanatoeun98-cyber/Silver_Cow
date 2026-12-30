"use strict";

/* ==========================================================
   Silver Cow by Rickkh: page behaviour
   Sections: helpers, state, hero crystals, marquee, word fill,
   travelling tube, scroll effects, nav, menu, video, buttons,
   language (EN/KM), order, gallery, reviews, FAQ, back to top, init
   ========================================================== */

document.documentElement.classList.add("js");

/* ---------- Helpers ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const easeOutBack = (t) => {
    const c1 = 1.25, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const desktop = matchMedia("(min-width: 900px)");
const finePointer = matchMedia("(pointer: fine)");

/* ---------- State ---------- */
const view = { w: innerWidth, h: innerHeight };
const pointer = { x: 0, y: 0 };          // -0.5 to 0.5 from the screen centre
const intro = { start: 0, duration: 1700 };

const el = {
    nav: $("#nav"),
    menu: $("#menu"),
    burger: $("#burger"),
    tube: $("#tube"),
    crystalBox: $("#crystals"),
    marquee: $("#marqueeTrack"),
    parallax: $$("[data-parallax]"),
    draws: $$("[data-draw], [data-in]"),
    stageWrap: $("#stageWrap"),
    stage: $("#stage"),
    chapters: $$(".chapter"),
    reveals: $$("[data-reveal]"),
    clip: $("#clip"),
    sections: $$("main section[id], footer[id]"),
    links: $$("[data-link]"),
    themed: $$("[data-theme]:not(#nav)"),
    toTop: $("#toTop"),
    turn: $("#turn"),
    progress: $("#navProgress"),
};

/* ---------- Hero crystals ---------- */
function seeded(seed) {
    return () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCrystals() {
    const rand = seeded(11);
    const shapes = ["a", "b", "c"];

    for (let i = 0; i < 7; i++) {
        const depth = rand();                      // 0 far away, 1 close
        const node = document.createElement("i");
        node.className = `salt salt-${shapes[i % 3]}`;
        if (depth > 0.8) node.classList.add("salt-near");

        node.style.setProperty("--x", `${(rand() * 94).toFixed(1)}%`);
        node.style.setProperty("--y", `${(rand() * 76).toFixed(1)}%`);
        node.style.setProperty("--sz", `${Math.round(20 + depth * 46)}px`);
        node.style.setProperty("--rot", `${Math.round(rand() * 360)}deg`);
        node.style.setProperty("--delay", `${(0.9 + rand() * 0.9).toFixed(2)}s`);
        node.dataset.depth = depth.toFixed(2);
        el.crystalBox.appendChild(node);
    }
}

function updateCrystals(y) {
    if (y > view.h * 1.2) return;
    $$(".salt", el.crystalBox).forEach((node) => {
        const d = Number(node.dataset.depth);
        const tx = pointer.x * d * 46;
        const ty = -y * d * 0.22 + pointer.y * d * 30;
        node.style.setProperty("--tx", `${tx.toFixed(1)}px`);
        node.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    });
}

/* ---------- Marquee ---------- */
function buildMarquee() {
    const items = TXT[language.current].marquee;
    const group = items
        .map((text) => `<span${/[ក-៿]/.test(text) ? ' lang="km"' : ""}>${text}</span><i class="gem"></i>`)
        .join("");
    const half = `<div>${group.repeat(3)}</div>`;
    el.marquee.innerHTML = half + half;      // two equal halves, so the loop is seamless
}

/* ---------- About: rules draw in, details drift ---------- */
function initDraw() {
    const observer = new IntersectionObserver(
        (entries) => entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
        }),
        { threshold: 0.4 }
    );
    el.draws.forEach((node) => observer.observe(node));
}

// Small vertical drift, so images sit at slightly different depths while scrolling
function updateParallax() {
    if (reduceMotion.matches) return;
    el.parallax.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const offset = rect.top + rect.height / 2 - view.h / 2;
        node.style.translate = `0 ${(offset * Number(node.dataset.parallax)).toFixed(1)}px`;
    });
}

/* ---------- Travelling tube ---------- */
const tube = {
    anchors: [],
    cur: null,
};

function readAnchors() {
    tube.anchors = $$("[data-tube]")
        .map((node) => {
            const [x, y, s, r, o] = node.dataset.tube.split(",").map(Number);
            const rect = node.getBoundingClientRect();
            const top = rect.top + scrollY;
            const start = top - (view.h - Math.min(rect.height, view.h)) / 2;
            const end = node.hasAttribute("data-hold") ? Math.max(start, top + rect.height - view.h) : start;
            return { x, y, s, r, o, spin: Number(node.dataset.spin || 0), start, end };
        })
        .sort((a, b) => a.start - b.start);
}

function anchorState(a, y) {
    const p = a.end > a.start ? clamp((y - a.start) / (a.end - a.start)) : 0;
    return { x: a.x, y: a.y, s: a.s, r: a.r + a.spin * p, o: a.o };
}

function desktopTarget(y) {
    const list = tube.anchors;
    if (!list.length) return { x: 0, y: 0, s: 1, r: 0, o: 1 };
    if (y <= list[0].end) return anchorState(list[0], y);

    for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const next = list[i];
        if (y < next.start) {
            const t = smooth(clamp((y - prev.end) / Math.max(1, next.start - prev.end)));
            const a = anchorState(prev, prev.end);
            const b = anchorState(next, next.start);
            return {
                x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t),
                r: lerp(a.r, b.r, t), o: lerp(a.o, b.o, t),
            };
        }
        if (y <= next.end) return anchorState(next, y);
    }
    return anchorState(list[list.length - 1], y);
}

// On small screens the tube only lives in the hero; other sections show their own copy
function mobileTarget(y) {
    const t = clamp(y / (view.h * 0.7));
    return { x: lerp(-22, -12, t), y: lerp(-9, -16, t), s: lerp(1, 0.85, t), r: lerp(0, 6, t), o: 1 - t };
}

function drawTube(now, dt, y) {
    const target = desktop.matches ? desktopTarget(y) : mobileTarget(y);
    if (!tube.cur) tube.cur = { ...target };

    const k = reduceMotion.matches ? 1 : 1 - Math.exp(-dt * 8);
    for (const key of Object.keys(target)) tube.cur[key] = lerp(tube.cur[key], target[key], k);

    // One entrance: the tube drops into the hero between the two words
    const ip = reduceMotion.matches ? 1 : clamp((now - intro.start) / intro.duration);
    const drop = (1 - easeOutBack(ip)) * -view.h * 0.85;
    const fadeIn = clamp(ip * 5);

    // A little pointer drift while the hero is on screen
    const heroness = desktop.matches && finePointer.matches ? 1 - clamp(y / view.h) : 0;
    const px = pointer.x * 16 * heroness;
    const rx = pointer.x * 3 * heroness;

    const c = tube.cur;
    const tx = (c.x / 100) * view.w + px;
    const ty = (c.y / 100) * view.h + drop;
    el.tube.style.opacity = (c.o * fadeIn).toFixed(3);
    el.tube.style.transform =
        `translate(-50%, -50%) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${(c.r + rx).toFixed(2)}deg) scale(${c.s.toFixed(3)})`;
}

/* ---------- Scroll effects ---------- */
let lastY = -1;

function updateReveals() {
    el.reveals.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const r = reduceMotion.matches ? 1 : clamp((view.h * 0.95 - rect.top) / (view.h * 0.6));
        node.style.setProperty("--r", smooth(r).toFixed(3));
    });
}

function updateStage() {
    const rect = el.stageWrap.getBoundingClientRect();
    const total = Math.max(1, rect.height - view.h);
    const p = clamp(-rect.top / total);
    const active = Math.min(el.chapters.length - 1, Math.floor(p * el.chapters.length));
    el.chapters.forEach((chapter, i) => chapter.classList.toggle("on", i <= active));
    el.stage.style.setProperty("--sp", p.toFixed(3));
    TURN.progress = p;
    drawTurntable();
}

function updateNav(y) {
    const menuOpen = document.body.classList.contains("menu-open");

    el.nav.classList.toggle("solid", y > 40);      // the navigation stays on screen while scrolling

    // Nav colours follow the section under it
    const under = el.themed.filter((node) => {
        const r = node.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
    }).pop();                                       // innermost section under the nav
    if (under) el.nav.dataset.theme = under.dataset.theme;

    // Reading progress, and the back-to-top button
    const max = document.documentElement.scrollHeight - view.h;
    el.progress.style.setProperty("--p", (max > 0 ? clamp(y / max) : 0).toFixed(4));
    el.toTop.classList.toggle("show", y > view.h * 0.9 && !menuOpen);

    // Current page link
    let current = "home";
    el.sections.forEach((section) => {
        if (section.getBoundingClientRect().top < view.h * 0.4) current = section.dataset.nav || section.id;
    });
    el.links.forEach((link) => {
        if (link.dataset.link === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
    });
}

function onScroll(y) {
    updateCrystals(y);
    updateParallax();
    updateStage();
    updateReveals();
    updateNav(y);
}

/* ---------- Mobile menu ---------- */
function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
    el.burger.setAttribute("aria-expanded", String(open));
    if (open) {
        el.nav.classList.remove("hide");
        const first = $("a", el.menu);
        if (first) setTimeout(() => first.focus({ preventScroll: true }), 350);
    }
}

function initMenu() {
    el.burger.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
    $$("a", el.menu).forEach((link) => link.addEventListener("click", () => setMenu(false)));
    addEventListener("keydown", (event) => {
        if (event.key === "Escape" && document.body.classList.contains("menu-open")) {
            setMenu(false);
            el.burger.focus();
        }
    });
    desktop.addEventListener("change", () => setMenu(false));
}

/* ---------- Video: plays silently while visible ---------- */
function initVideo() {
    if (reduceMotion.matches) {
        el.clip.controls = true;               // no autoplay, let the person press play
        return;
    }
    new IntersectionObserver(
        ([entry]) => {
            if (entry.isIntersecting) el.clip.play().catch(() => {});
            else el.clip.pause();
        },
        { threshold: 0.35 }
    ).observe(el.clip);
}

/* ---------- Buttons lean slightly toward the pointer ---------- */
function initMagnetic() {
    if (!finePointer.matches || reduceMotion.matches) return;
    $$(".btn").forEach((btn) => {
        btn.addEventListener("pointermove", (event) => {
            const rect = btn.getBoundingClientRect();
            const dx = (event.clientX - rect.left - rect.width / 2) / rect.width;
            const dy = (event.clientY - rect.top - rect.height / 2) / rect.height;
            btn.style.transform = `translate(${(dx * 8).toFixed(1)}px, ${(dy * 6).toFixed(1)}px)`;
        });
        btn.addEventListener("pointerleave", () => (btn.style.transform = ""));
    });
}

/* ==========================================================
   Language: English (written in the HTML) and Khmer (below).
   Every element with data-i18n keeps its English text and swaps to
   the Khmer string with the same key. Khmer copy should be proofread
   by a native speaker before launch.
   ========================================================== */
const KM = {
    "skip": "រំលងទៅមាតិកា",
    "brand.aria": "Rickkh, Silver Cow។ ត្រឡប់ទៅខាងលើ",
    "nav.aria": "ម៉ឺនុយមេ",
    "nav.menu": "ម៉ឺនុយ",
    "nav.home": "ទំព័រដើម",
    "nav.about": "អំពីយើង",
    "nav.product": "ផលិតផល",
    "nav.feedback": "មតិអតិថិជន",
    "nav.contact": "ទំនាក់ទំនង",
    "nav.order": "កុម្ម៉ង់ត្រឹម $7",
    "hero.lede": "ថ្នាំដុសធ្មេញអំបិលហិមាល័យពណ៌ផ្កាឈូក ជួយឱ្យធ្មេញភ្លឺ មាត់ស្អាត និងជួយការពារការរលាកអញ្ជាញធ្មេញ។",
    "hero.watch": "មើលដបថ្នាំក្នុងចលនា",
    "hero.size": "ដបទំហំ 100 ក្រាម<br>ពី Rickkh",
    "about.label": "អំពី Silver Cow",
    "about.h": "អំបិលហិមាល័យពណ៌ផ្កាឈូក ក្នុងដបដែលមានរូបអ្នកយាមខ្មែរនៅខាងមុខ",
    "about.p": "Silver Cow គឺជាថ្នាំដុសធ្មេញអំបិលហិមាល័យពណ៌ផ្កាឈូកពី Rickkh។ ជួយឱ្យធ្មេញភ្លឺ មាត់ស្អាត និងជួយការពារការរលាកអញ្ជាញធ្មេញ។",
    "l.size": "ទំហំ", "l.base": "មូលដ្ឋាន", "l.price": "តម្លៃ",
    "v.size": "100 ក្រាម", "v.base": "អំបិលហិមាល័យពណ៌ផ្កាឈូក", "v.price": "$7 ក្នុងមួយដប",
    "phil.label": "ផលិតផល",
    "phil.h": "ថ្នាំដុសធ្មេញមួយ ផលិតដោយយកចិត្តទុកដាក់",
    "phil.p": "Silver Cow មានផលិតផលតែមួយ ដូច្នេះម៉ាកទាំងមូលស្ថិតនៅក្នុងដបតែមួយ៖ មូលដ្ឋានអំបិលពណ៌ផ្កាឈូក ឱសថបុរាណធម្មជាតិ និងការសន្យាច្បាស់លាស់។",
    "phil.1h": "ធ្មេញភ្លឺ",
    "phil.1p": "ផលិតឡើងដើម្បីឱ្យធ្មេញភ្លឺ ដូចដែលបានបោះពុម្ពនៅខាងមុខដប។",
    "phil.2h": "មាត់ស្អាត",
    "phil.2p": "ដុសឱ្យហ្មត់ចត់យ៉ាងតិចពីរដងក្នុងមួយថ្ងៃ។ មនុស្សពេញវ័យប្រើបរិមាណប៉ុនគ្រាប់សណ្តែក។",
    "phil.3h": "អញ្ជាញធ្មេញមានសុខភាពល្អ",
    "phil.3p": "ជួយការពារការរលាកអញ្ជាញធ្មេញ ហើយផលិតពីឱសថបុរាណធម្មជាតិ។",
    "ing.label": "គ្រឿងផ្សំ និងអត្តសញ្ញាណ",
    "ing.kh": "គឺជា Silver Cow ជាភាសាខ្មែរ។",
    "ing.h": "អ្វីដែលសរសេរនៅលើដប",
    "ing.1t": "អំបិលហិមាល័យពណ៌ផ្កាឈូក",
    "ing.1d": "មូលដ្ឋាននៃថ្នាំដុសធ្មេញ ដូចដែលបានបោះពុម្ពនៅខាងក្រោយដប។",
    "ing.2t": "ឱសថបុរាណធម្មជាតិ",
    "ing.2d": "បានបញ្ជាក់នៅខាងមុខដប។",
    "ing.3d": "ប្រេងស្ពៀមិន ដែលមានក្នុងបញ្ជីគ្រឿងផ្សំនៅខាងក្រោយដប។",
    "ing.4d": "អាឡូវេរ៉ា ដែលមានក្នុងបញ្ជីគ្រឿងផ្សំនៅខាងក្រោយដប។",
    "ing.5t": "គ្មានស្ករ",
    "ing.5d": "មានសញ្ញាបញ្ជាក់នៅខាងក្រោយដប។",
    "ing.note": "បញ្ជីគ្រឿងផ្សំពេញលេញត្រូវបានបោះពុម្ពនៅខាងក្រោយដប។",
    "story.label": "ពីក្រោយដប",
    "story.cap": "នាយកប្រតិបត្តិ Rickkh",
    "story.h": "ឈ្មោះរបស់យើងនៅលើគ្រប់ដប",
    "story.p1": "Rickkh ផលិត Silver Cow ជាថ្នាំដុសធ្មេញអំបិលហិមាល័យពណ៌ផ្កាឈូកទំហំ 100 ក្រាម។ ឈ្មោះ Rickkh ត្រូវបានបោះពុម្ពនៅខាងមុខគ្រប់ដប ហើយរូបអ្នកយាមខ្មែរគឺជាសញ្ញាដែលមនុស្សស្គាល់។",
    "story.p2": "មួយដបតម្លៃ $7។ ដើម្បីកុម្ម៉ង់ ឬប្រាប់យើងពីមតិរបស់អ្នក សូមផ្ញើសារមកយើងតាម Facebook ឬទូរស័ព្ទមក។",
    "story.link": "ចែករំលែកមតិរបស់អ្នក",
    "film.label": "វីដេអូ",
    "film.h": "ស្វែងយល់ពីអ្វីដែលនៅក្នុង Silver Cow",
    "film.p": "ការមើលដប អំបិលហិមាល័យពណ៌ផ្កាឈូក និងគ្រឿងផ្សំដែលបានបោះពុម្ពលើស្លាក ក្នុងរយៈពេល 28 វិនាទី។",
    "ch.sr": "អ្វីដែល Silver Cow ធ្វើ",
    "ch.1h": "ធ្មេញកាន់តែភ្លឺ",
    "ch.1p": "គ្រីស្តាល់អំបិលក្នុងថ្នាំដុសធ្មេញពណ៌ផ្កាឈូក ជួយឱ្យធ្មេញភ្លឺ ទាំងព្រឹក និងយប់។",
    "ch.2h": "មាត់កាន់តែស្អាត",
    "ch.2p": "ជួយឱ្យមាត់របស់អ្នកស្អាត គ្រប់ពេលដែលដុស។",
    "ch.3h": "អញ្ជាញធ្មេញស្ងប់",
    "ch.3p": "ជួយការពារការរលាកអញ្ជាញធ្មេញ ជាមួយឱសថបុរាណធម្មជាតិ។",
    "det.h": "មើលឱ្យជិត",
    "det.p": "ខាងមុខ ខាងក្រោយ និងវីដេអូខ្លីគ្មានសម្លេង។ ចុចលើរូបភាពដើម្បីមើលឱ្យធំ។",
    "spec.made": "ផលិតពី",
    "spec.sugar": "បាទ/ចាស មានសញ្ញាបញ្ជាក់នៅខាងក្រោយដប",
    "spec.use": "របៀបប្រើ",
    "spec.usev": "មនុស្សពេញវ័យប្រើបរិមាណប៉ុនគ្រាប់សណ្តែក ហើយដុសយ៉ាងតិចពីរដងក្នុងមួយថ្ងៃ។",
    "spec.ing": "គ្រឿងផ្សំ",
    "spec.ingv": "មានបញ្ជីនៅខាងក្រោយដប។",
    "g.aria": "រូបភាពផលិតផល",
    "g.open": "មើលរូបភាពឱ្យធំ",
    "g.front": "ខាងមុខដប",
    "g.back": "ខាងក្រោយដប",
    "g.both": "ខាងមុខ និងខាងក្រោយ",
    "g.guardian": "រូបអ្នកយាមខ្មែរ",
    "order.h": "យក Silver Cow ទៅផ្ទះ",
    "order.p": "មួយដបតម្លៃ $7។ ជ្រើសរើសចំនួន រួចទូរស័ព្ទមកយើង ឬបង់ប្រាក់តាម QR។",
    "buy.aria": "ការកុម្ម៉ង់",
    "buy.qty": "ចំនួន",
    "buy.minus": "បន្ថយមួយដប",
    "buy.plus": "បន្ថែមមួយដប",
    "buy.item": "ផលិតផល",
    "buy.itemv": "Silver Cow ថ្នាំដុសធ្មេញអំបិលហិមាល័យ 100 ក្រាម",
    "buy.unit": "តម្លៃក្នុងមួយដប",
    "buy.n": "ចំនួនដប",
    "buy.total": "សរុប",
    "buy.call": "ទូរស័ព្ទ +855 96 25 25 343",
    "fb.label": "មតិអតិថិជន",
    "fb.h": "អតិថិជននិយាយអ្វីខ្លះ",
    "fb.p": "មតិពីទំព័រ Silver Cow នៅលើ Facebook។ បានសាកល្បងហើយឬនៅ? យើងក៏ចង់ស្តាប់ពីអ្នកដែរ។",
    "fb.all": "អានមតិទាំងអស់",
    "fb.cap": "ណែនាំ ផ្អែកលើមតិចំនួន 72 នៅលើ Facebook",
    "rev.aria": "មតិរបស់អតិថិជន",
    "rev.prev": "មតិមុន",
    "rev.next": "មតិបន្ទាប់",
    "rev.rec": "ណែនាំ",
    "rev.tr": "ការបកប្រែរបស់យើង",
    "rev.note": "ដកស្រង់ពីមតិសាធារណៈនៅលើទំព័រ Silver Cow ក្នុង Facebook តាមពាក្យរបស់អ្នកផ្តល់មតិផ្ទាល់។",
    "faq.label": "សំណួរ",
    "faq.h": "មុនពេលកុម្ម៉ង់",
    "faq.p": "ចម្លើយខ្លីៗ ដកស្រង់ពីដប។",
    "faq.1q": "តើប្រើយ៉ាងដូចម្តេច?",
    "faq.1a": "ដុសឱ្យហ្មត់ចត់យ៉ាងតិចពីរដងក្នុងមួយថ្ងៃ។ មនុស្សពេញវ័យប្រើបរិមាណប៉ុនគ្រាប់សណ្តែក។",
    "faq.2q": "តើគ្មានស្ករមែនទេ?",
    "faq.2a": "មែន។ ខាងក្រោយដបមានសញ្ញាបញ្ជាក់ថាគ្មានស្ករ។",
    "faq.3q": "ផលិតពីអ្វី?",
    "faq.3a": "ថ្នាំដុសធ្មេញនេះមានមូលដ្ឋានអំបិលហិមាល័យពណ៌ផ្កាឈូក ហើយផលិតពីឱសថបុរាណធម្មជាតិ។ ខាងក្រោយដបមានបញ្ជីគ្រឿងផ្សំ រួមទាំង Mentha spicata oil និង Aloe barbadensis។ បញ្ជីពេញលេញត្រូវបានបោះពុម្ពនៅលើដប។",
    "faq.4q": "តម្លៃប៉ុន្មាន?",
    "faq.4a": "ដបទំហំ 100 ក្រាមមួយ តម្លៃ $7។",
    "faq.5q": "កុម្ម៉ង់យ៉ាងដូចម្តេច?",
    "faq.5a": "ជ្រើសរើសចំនួននៅក្នុងផ្នែកកុម្ម៉ង់ រួចទូរស័ព្ទមកលេខ +855 96 25 25 343 ឬបង់ប្រាក់តាម QR។",
    "faq.6q": "ចុះការដឹកជញ្ជូន និងការទូទាត់?",
    "faq.6a": "<span class=\"ph\">[កន្លែងទុកសម្រាប់៖ Rickkh នឹងបញ្ជាក់ព័ត៌មានលម្អិតអំពីការដឹកជញ្ជូន និងការទូទាត់។]</span> សូមសាកសួរតាម Messenger ឬទូរស័ព្ទមក។",
    "ft.brand": "Rickkh, Silver Cow។ ថ្នាំដុសធ្មេញអំបិលហិមាល័យពណ៌ផ្កាឈូក។",
    "ft.phone": "ទូរស័ព្ទ៖",
    "ft.loc": "ទីតាំង៖ កម្ពុជា",
    "ft.follow": "តាមដានយើង",
    "fbf.p2": "ប្រាប់យើងពីបទពិសោធន៍របស់អ្នកជាមួយ Silver Cow។ ឈ្មោះ មុខរបរ ការវាយតម្លៃ និងមតិរបស់អ្នកនឹងបង្ហាញលើទំព័រនេះ។",
    "fbf.send2": "ផ្ញើមតិ",
    "fbf.priv2": "លេខទូរស័ព្ទ និងអ៊ីមែលរបស់អ្នកមិនត្រូវបានបង្ហាញជាសាធារណៈទេ។",
    "ft.legal": "© 2026 Rickkh។ Silver Cow គឺជាផលិតផលរបស់ Rickkh។",
    "top.aria": "ត្រឡប់ទៅខាងលើ",
    "lb.aria": "កម្មវិធីមើលរូបភាពផលិតផល",
    "lb.close": "បិទ",
    "lb.prev": "រូបភាពមុន",
    "lb.next": "រូបភាពបន្ទាប់",
    "pay.btn": "បង់ប្រាក់តាម QR",
    "pay.hint": "ស្កេនជាមួយកម្មវិធីធនាគាររបស់អ្នក",
    "pay.h": "បង់ប្រាក់តាម QR",
    "pay.total": "ចំនួនទឹកប្រាក់ត្រូវបង់",
    "pay.ph": "[កន្លែងទុកសម្រាប់៖ កូដ QR សម្រាប់បង់ប្រាក់ពី Rickkh នឹងដាក់នៅទីនេះ។]",
    "pay.note": "ស្កេនជាមួយកម្មវិធីធនាគាររបស់អ្នក ហើយបញ្ចូលចំនួនទឹកប្រាក់ដែលបានបង្ហាញ។ បន្ទាប់មក សូមផ្ញើវិក្កយបត្របង់ប្រាក់មកជាមួយការកុម្ម៉ង់របស់អ្នកតាម Messenger។",
    "pay.dl": "ទាញយកកូដ QR",
    "fbf.h": "ចែករំលែកមតិរបស់អ្នក",
    "fbf.p": "ប្រាប់យើងពីបទពិសោធន៍របស់អ្នកជាមួយ Silver Cow។ សាររបស់អ្នកនឹងត្រូវផ្ញើទៅ Rickkh តាម Messenger ហើយមិនបង្ហាញលើទំព័រនេះទេ រហូតដល់បានអានរួច។",
    "fbf.name": "ឈ្មោះ",
    "fbf.job": "មុខរបរ",
    "fbf.opt": "(មិនចាំបាច់)",
    "fbf.jobph": "ឧទាហរណ៍៖ គ្រូបង្រៀន",
    "fbf.phone": "លេខទូរស័ព្ទ",
    "fbf.email": "អ៊ីមែល",
    "fbf.rate": "ការវាយតម្លៃរបស់អ្នក",
    "fbf.msg": "មតិរបស់អ្នក",
    "fbf.send": "ផ្ញើមតិតាម Messenger",
    "fbf.priv": "ព័ត៌មានទំនាក់ទំនងរបស់អ្នកត្រូវបានផ្ញើតែទៅ Rickkh ក្នុងសារនេះប៉ុណ្ណោះ។ គេហទំព័រនេះមិនរក្សាទុកទេ។",
    "shop.label": "មកជួបយើង",
    "shop.h": "ស្វែងរកហាង",
    "shop.ph": "<span class=\"ph\">[កន្លែងទុកសម្រាប់៖ Rickkh នឹងបន្ថែមអាសយដ្ឋានហាង។]</span> ផែនទី Google នឹងបង្ហាញនៅទីនេះ នៅពេលបានបន្ថែមរួច។",
    "shop.empty": "ផែនទីនឹងមកដល់ឆាប់ៗ",
    "shop.open": "បើកក្នុង Google Maps",
    "shop.dir": "ទិសដៅ",
};

// Strings written by script (not present in the HTML), in both languages
const TXT = {
    en: {
        langLabel: "Language: English. Switch to Khmer.",
        tube: "tube", tubes: "tubes",
        msg: (n, total) => `Hello Rickkh! I would like to order ${n} × Silver Cow Himalayan Salt Toothpaste (100 g). Total: $${total}.`,
        copied: "Order message copied. Paste it into Messenger and send.",
        manual: (m) => `Open Messenger and send: ${m}`,
        count: (i, n) => `${i} of ${n}`,
        errName: "Please enter your name.",
        errEmail: "That email address does not look right.",
        errRate: "Please choose a star rating.",
        errMsg: "Please write your feedback.",
        fbMsg: (f) => [
            "Feedback for Silver Cow",
            `Name: ${f.name}`,
            f.job ? `Profession: ${f.job}` : null,
            f.phone ? `Phone: ${f.phone}` : null,
            f.email ? `Email: ${f.email}` : null,
            `Rating: ${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)} (${f.rating}/5)`,
            "",
            f.msg,
        ].filter((line) => line !== null).join("\n"),
        errSend: "Your feedback could not be sent. Please try again.",
        fbThanks: (name) => `Thank you, ${name}. Your feedback is copied. Paste it into Messenger and send.`,
        fbPosted: (name) => `Thank you, ${name}. Your feedback is now on this page.`,
        fbLocal: "shown on this device only",
        fbStars: (n) => `${n} out of 5 stars`,
        marquee: ["Himalayan salt toothpaste", "គោប្រាក់", "Pink salt and natural traditional medicines", "Silver Cow by Rickkh"],
    },
    km: {
        langLabel: "ភាសា៖ ខ្មែរ។ ប្តូរទៅភាសាអង់គ្លេស។",
        tube: "ដប", tubes: "ដប",
        msg: (n, total) => `សួស្តី Rickkh! ខ្ញុំចង់កុម្ម៉ង់ Silver Cow ថ្នាំដុសធ្មេញអំបិលហិមាល័យ (100 ក្រាម) ចំនួន ${n} ដប។ សរុប $${total}។`,
        copied: "បានចម្លងសារកុម្ម៉ង់ហើយ។ សូម Paste ក្នុង Messenger រួចផ្ញើ។",
        manual: (m) => `សូមបើក Messenger ហើយផ្ញើសារនេះ៖ ${m}`,
        count: (i, n) => `${i} នៃ ${n}`,
        errName: "សូមបញ្ចូលឈ្មោះរបស់អ្នក។",
        errEmail: "អាសយដ្ឋានអ៊ីមែលមិនត្រឹមត្រូវ។",
        errRate: "សូមជ្រើសរើសចំនួនផ្កាយ។",
        errMsg: "សូមសរសេរមតិរបស់អ្នក។",
        fbMsg: (f) => [
            "មតិសម្រាប់ Silver Cow",
            `ឈ្មោះ៖ ${f.name}`,
            f.job ? `មុខរបរ៖ ${f.job}` : null,
            f.phone ? `លេខទូរស័ព្ទ៖ ${f.phone}` : null,
            f.email ? `អ៊ីមែល៖ ${f.email}` : null,
            `ការវាយតម្លៃ៖ ${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)} (${f.rating}/5)`,
            "",
            f.msg,
        ].filter((line) => line !== null).join("\n"),
        errSend: "មិនអាចផ្ញើមតិបានទេ។ សូមព្យាយាមម្តងទៀត។",
        fbThanks: (name) => `អរគុណ ${name}។ បានចម្លងមតិរបស់អ្នកហើយ។ សូម Paste ក្នុង Messenger រួចផ្ញើ។`,
        fbPosted: (name) => `អរគុណ ${name}។ មតិរបស់អ្នកបានបង្ហាញលើទំព័រនេះហើយ។`,
        fbLocal: "បង្ហាញតែលើឧបករណ៍នេះប៉ុណ្ណោះ",
        fbStars: (n) => `${n} ផ្កាយ ក្នុងចំណោម 5`,
        marquee: ["ថ្នាំដុសធ្មេញអំបិលហិមាល័យ", "គោប្រាក់", "អំបិលពណ៌ផ្កាឈូក និងឱសថបុរាណធម្មជាតិ", "Silver Cow by Rickkh"],
    },
};

const language = { current: "en", hooks: [] };
// Paste the Apps Script web-app address here (see feedback-backend.gs) so visitors' reviews are stored and shown to everyone.
const FEEDBACK_API = "https://script.google.com/macros/s/AKfycbxi_6EMsjAoFwPYUTpQETPvmS01UJG2CgEYOb_zaG4wAdXRY3_bcUsmEpc3Nd02rT3DFA/exec";
const LOCAL_KEY = "sc-reviews-local";
const tr = () => TXT[language.current];

function applyLanguage(code) {
    language.current = code;
    const km = code === "km";
    document.documentElement.lang = code;

    $$("[data-i18n]").forEach((node) => {
        if (node.dataset.en === undefined) node.dataset.en = node.innerHTML;
        node.innerHTML = km && KM[node.dataset.i18n] !== undefined ? KM[node.dataset.i18n] : node.dataset.en;
    });
    $$("[data-i18n-aria]").forEach((node) => {
        if (node.dataset.enAria === undefined) node.dataset.enAria = node.getAttribute("aria-label") || "";
        const k = KM[node.dataset.i18nAria];
        node.setAttribute("aria-label", km && k !== undefined ? k : node.dataset.enAria);
    });

    $$("[data-i18n-ph]").forEach((node) => {
        if (node.dataset.enPh === undefined) node.dataset.enPh = node.getAttribute("placeholder") || "";
        const k = KM[node.dataset.i18nPh];
        node.setAttribute("placeholder", km && k !== undefined ? k : node.dataset.enPh);
    });

    const button = $("#lang");
    button.setAttribute("aria-label", tr().langLabel);
    $$(".lang-opt", button).forEach((opt) => opt.classList.toggle("on", opt.dataset.l === code));

    buildMarquee();
    language.hooks.forEach((hook) => hook());
    try { localStorage.setItem("sc-lang", code); } catch (e) { /* private mode: language just is not remembered */ }
}

function initLanguage() {
    let saved = "en";
    try { saved = localStorage.getItem("sc-lang") || "en"; } catch (e) { /* ignore */ }
    $("#lang").addEventListener("click", () => {
        applyLanguage(language.current === "en" ? "km" : "en");
        readAnchors();
    });
    applyLanguage(saved === "km" ? "km" : "en");
}

/* ---------- Order: quantity, total, message ---------- */
const UNIT_PRICE = 7;

function initOrder() {
    const qty = $("#qty");
    const sumQty = $("#sumQty");
    const sumTotal = $("#sumTotal");
    const count = () => clamp(parseInt(qty.value, 10) || 1, 1, 99);

    function render() {
        const n = count();
        sumQty.textContent = String(n);
        sumTotal.textContent = `$${n * UNIT_PRICE}`;
        $("#qtyMinus").disabled = n <= 1;
        $("#qtyPlus").disabled = n >= 99;
    }
    const step = (d) => { qty.value = String(clamp(count() + d, 1, 99)); render(); };

    $("#qtyMinus").addEventListener("click", () => step(-1));
    $("#qtyPlus").addEventListener("click", () => step(1));
    qty.addEventListener("input", () => { if (qty.value !== "") render(); });
    qty.addEventListener("change", () => { qty.value = String(count()); render(); });
    $("#buy").addEventListener("submit", (event) => event.preventDefault());

    language.hooks.push(render);
    render();
}

/* ---------- Gallery and viewer ---------- */
const VIEWS = [
    { src: "./img/product.png", key: "g.front", en: "Front of the tube", w: 305, h: 993 },
    { src: "./img/view-back.jpg", key: "g.back", en: "Back of the tube (partly hidden behind the front tube in our photo)", w: 344, h: 1780 },
    { src: "./img/tubes.jpg", key: "g.both", en: "Front and back together", w: 573, h: 957 },
    { src: "./img/guardian.jpg", key: "g.guardian", en: "The Khmer guardian from the front of the tube", w: 645, h: 695 },
];
const viewCaption = (v) => (language.current === "km" ? KM[v.key] : v.en);

function initGallery() {
    const main = $("#gImg");
    const cap = $("#gCap");
    const thumbs = $$(".g-thumb");
    const box = $("#lightbox");
    const lbImg = $("#lbImg");
    const lbCap = $("#lbCap");
    const lbCount = $("#lbCount");
    let index = 0;
    let lbIndex = 0;

    function show(i) {
        index = i;
        const v = VIEWS[i];
        main.classList.remove("swap");
        main.src = v.src; main.width = v.w; main.height = v.h;
        main.alt = viewCaption(v);
        void main.offsetWidth;                       // restart the fade
        main.classList.add("swap");
        cap.textContent = viewCaption(v);
        thumbs.forEach((t, k) => {
            t.classList.toggle("on", k === i);
            t.setAttribute("aria-pressed", String(k === i));
        });
    }

    function paintViewer() {
        const v = VIEWS[lbIndex];
        lbImg.src = v.src;
        lbImg.alt = viewCaption(v);
        lbCap.textContent = viewCaption(v);
        lbCount.textContent = `${lbIndex + 1} / ${VIEWS.length}`;
        lbImg.classList.remove("swap"); void lbImg.offsetWidth; lbImg.classList.add("swap");
    }
    const move = (d) => { lbIndex = (lbIndex + d + VIEWS.length) % VIEWS.length; paintViewer(); };

    thumbs.forEach((t) => t.addEventListener("click", () => show(Number(t.dataset.i))));
    $("#gMain").addEventListener("click", () => {
        lbIndex = index;
        paintViewer();
        document.body.classList.add("lb-open");
        if (typeof box.showModal === "function") box.showModal(); else box.setAttribute("open", "");
    });

    const close = () => { if (box.open) box.close(); };
    box.addEventListener("close", () => document.body.classList.remove("lb-open"));
    $("#lbClose").addEventListener("click", close);
    $("#lbPrev").addEventListener("click", () => move(-1));
    $("#lbNext").addEventListener("click", () => move(1));
    box.addEventListener("click", (event) => { if (event.target === box) close(); });   // click outside the image
    box.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
    });

    language.hooks.push(() => { show(index); if (box.open) paintViewer(); });
    show(0);
}

/* ---------- Reviews: previous / next ---------- */
function reviewItem(r, local) {
    const li = document.createElement("li");
    li.setAttribute("role", "group");
    li.setAttribute("aria-roledescription", "slide");
    const quote = document.createElement("blockquote");
    const p = document.createElement("p");
    p.textContent = r.msg;
    quote.appendChild(p);
    const by = document.createElement("p");
    by.className = "rev-by";
    const stars = document.createElement("span");
    stars.className = "rev-stars";
    stars.textContent = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
    stars.setAttribute("role", "img");
    stars.dataset.n = r.rating;
    const name = document.createElement("strong");
    name.textContent = r.name;
    by.append(stars, name);
    if (r.job) {
        const job = document.createElement("span");
        job.className = "rev-job";
        job.textContent = ", " + r.job;
        by.appendChild(job);
    }
    if (r.date) {
        const time = document.createElement("time");
        time.className = "rev-date";
        time.dateTime = r.date;
        by.appendChild(time);
    }
    if (local) {
        const tag = document.createElement("span");
        tag.className = "rev-local";
        tag.dataset.local = "1";
        by.appendChild(tag);
    }
    li.append(quote, by);
    return li;
}

function cleanReview(r) {
    const rating = Math.round(Number(r && r.rating));
    if (!r || !r.name || !r.msg || !(rating >= 1 && rating <= 5)) return null;
    return {
        name: String(r.name).slice(0, 80), job: String(r.job || "").slice(0, 80),
        rating, msg: String(r.msg).slice(0, 1000), date: /^\d{4}-\d{2}-\d{2}/.test(r.date || "") ? String(r.date).slice(0, 10) : "",
    };
}

function readLocalReviews() {
    try { return (JSON.parse(localStorage.getItem(LOCAL_KEY)) || []).map(cleanReview).filter(Boolean); } catch (e) { return []; }
}

function initReviews() {
    const track = $("#revTrack");
    let slides = $$("li", track);
    const now = $("#revNow");
    const root = $("#rev");
    let i = 0;

    function go(next) {
        i = (next + slides.length) % slides.length;
        track.style.transform = `translateX(${-i * 100}%)`;
        now.textContent = String(i + 1);
        slides.forEach((slide, k) => {
            slide.setAttribute("aria-label", tr().count(k + 1, slides.length));
            slide.setAttribute("aria-hidden", String(k !== i));
        });
    }
    $("#revPrev").addEventListener("click", () => go(i - 1));
    $("#revNext").addEventListener("click", () => go(i + 1));

    // Arrow keys while a control inside the carousel has focus
    root.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") go(i - 1);
        if (event.key === "ArrowRight") go(i + 1);
    });

    // Swipe on touch screens
    let startX = null;
    track.addEventListener("pointerdown", (event) => { if (event.pointerType !== "mouse") startX = event.clientX; });
    track.addEventListener("pointerup", (event) => {
        if (startX === null) return;
        const dx = event.clientX - startX;
        startX = null;
        if (Math.abs(dx) > 45) go(i + (dx < 0 ? 1 : -1));
    });
    track.addEventListener("pointercancel", () => { startX = null; });

    function paintMeta() {
        const km = language.current === "km";
        $$("time[datetime]", track).forEach((t) => {
            const d = new Date(t.dateTime + "T00:00:00");
            if (!isNaN(d)) t.textContent = new Intl.DateTimeFormat(km ? "km-KH" : "en-US", { year: "numeric", month: "long", day: "numeric" }).format(d);
        });
        $$(".rev-stars", track).forEach((s) => s.setAttribute("aria-label", tr().fbStars(Number(s.dataset.n))));
        $$(".rev-local", track).forEach((s) => { s.textContent = "(" + tr().fbLocal + ")"; });
    }
    function refresh(showLast) {
        slides = $$("li", track);
        $("#revAll").textContent = String(slides.length);
        paintMeta();
        go(showLast ? slides.length - 1 : i);
    }
    // Reviews from the form: stored in the shared sheet when FEEDBACK_API is set, otherwise kept on this device
    window.addSiteReview = (r, local) => {
        const clean = cleanReview(r);
        if (!clean) return;
        track.appendChild(reviewItem(clean, local));
        refresh(true);
    };
    readLocalReviews().forEach((r) => track.appendChild(reviewItem(r, true)));
    if (FEEDBACK_API) {
        fetch(FEEDBACK_API).then((res) => res.json()).then((rows) => {
            (Array.isArray(rows) ? rows : []).map(cleanReview).filter(Boolean).forEach((r) => track.appendChild(reviewItem(r, false)));
            refresh(false);
        }).catch(() => { /* offline: the listed reviews still show */ });
    }
    language.hooks.push(() => { paintMeta(); go(i); });
    refresh(false);
}

/* ---------- FAQ: one answer open at a time ---------- */
function initFaq() {
    const items = $$(".faq-item");
    items.forEach((item) => item.addEventListener("toggle", () => {
        if (item.open) items.forEach((other) => { if (other !== item) other.open = false; });
    }));
}

/* ---------- Back to top ---------- */
function initToTop() {
    el.toTop.addEventListener("click", () => scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" }));
}

/* ---------- Shop location (Google Map) ----------
   Fill in ONE of these and the map appears in the "Visit us" section:
     address: the shop address as you would type it in Google Maps
     lat / lng: coordinates, for example 11.5564 and 104.9282
   Leave everything empty and a clearly marked placeholder is shown. */
const SHOP = {
    name: "បណ្ណាល័យគោប្រាក់",
    address: "9VF4+WPM, Krong Siem Reap",   // Plus Code shown on Google Maps
    lat: 13.3755133,
    lng: 103.857028,
    embed: "",   // optional: paste the src="..." from Google Maps > Share > Embed a map
    url: "https://www.google.com/maps/place/%E1%9E%94%E1%9E%8E%E1%9F%92%E1%9E%8E%E1%9E%B6%E1%9E%9B%E1%9F%90%E1%9E%99%E1%9E%82%E1%9F%84%E1%9E%94%E1%9F%92%E1%9E%9A%E1%9E%B6%E1%9E%80%E1%9F%8B/@13.3755185,103.8544531,17z/data=!3m1!4b1!4m6!3m5!1s0x311017002fb6ef97:0x33a0bce76adc4d9!8m2!3d13.3755133!4d103.857028!16s%2Fg%2F11m5pmw9bf",
};

function initShop() {
    const q = SHOP.lat !== null && SHOP.lng !== null ? `${SHOP.lat},${SHOP.lng}` : SHOP.address.trim();
    if (!q) return;
    const box = $("#shopMap");
    $("#shopEmpty").remove();
    if (SHOP.embed) {
        // Optional live map: Google blocks some embeds (for example inside previews), so the picture is the default
        const frame = document.createElement("iframe");
        frame.src = SHOP.embed;
        frame.title = "Google Map: Silver Cow shop";
        frame.loading = "lazy";
        frame.allowFullscreen = true;
        box.appendChild(frame);
    } else {
        // The map as a picture, like Google Maps shows it. It opens the real map when selected.
        const link = document.createElement("a");
        link.className = "shop-pic";
        link.href = SHOP.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
        link.target = "_blank";
        link.rel = "noopener";
        link.setAttribute("aria-label", `${SHOP.name || "Silver Cow shop"}: open in Google Maps`);
        const pic = document.createElement("img");
        pic.src = "./img/shop-map.jpg";
        pic.width = 1166;
        pic.height = 915;
        pic.loading = "lazy";
        pic.alt = `Google Maps view of ${SHOP.name || "the shop"}, ${SHOP.address || "Siem Reap"}, with the shop marked by a red pin`;
        link.append(pic);
        box.appendChild(link);
    }
    $("#shopOpen").href = SHOP.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
    $("#shopDir").href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
    $("#shopLinks").hidden = false;
    const line = $("#shopAddr");
    if (SHOP.name || SHOP.address) {
        line.removeAttribute("data-i18n");       // the place name and address are not translated
        line.textContent = "";
        if (SHOP.name) {
            const name = document.createElement("strong");
            name.className = "shop-name";
            name.lang = "km";
            name.textContent = SHOP.name;
            line.append(name);
        }
        if (SHOP.address) line.append(document.createElement("br"), SHOP.address);
    }
}

/* ---------- Pay by QR ---------- */
function initPay() {
    const dlg = $("#payDlg");
    const img = $("#qrImg");
    const box = $("#qrBox");
    const dl = $("#qrDl");
    const missing = () => { box.classList.add("missing"); dl.hidden = true; };
    img.addEventListener("error", missing);
    if (img.complete && img.naturalWidth === 0) missing();

    $("#payBtn").addEventListener("click", () => {
        $("#payTotal").textContent = $("#sumTotal").textContent;
        if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
        document.body.classList.add("lb-open");
    });
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener("close", () => document.body.classList.remove("lb-open"));
    $("#payClose").addEventListener("click", close);
    dlg.addEventListener("click", (event) => { if (event.target === dlg) close(); });
}

/* ---------- Feedback form: composes a message for Rickkh on Messenger ---------- */
function initFeedbackForm() {
    const form = $("#fbForm");
    if (FEEDBACK_API) {
        [["#fbfIntro", "fbf.p2", "Tell us how Silver Cow worked for you. Your name, profession, rating and message will be shown on this page."],
         ["#fbSend", "fbf.send2", "Send feedback"],
         ["#fbPriv", "fbf.priv2", "Your phone number and email are not shown publicly."]].forEach(([sel, key, en]) => {
            const node = $(sel);
            node.dataset.i18n = key;
            node.dataset.en = en;
            node.textContent = language.current === "km" ? KM[key] : en;
        });
    }
    const err = $("#fbErr");
    const ok = $("#fbOk");
    const field = (name) => form.elements[name];
    const val = (name) => field(name).value.trim();

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        ok.textContent = "";
        const rating = (form.querySelector('input[name="rate"]:checked') || {}).value;
        const email = val("email");
        let problem = "";
        let focus = null;
        if (!val("name")) { problem = tr().errName; focus = field("name"); }
        else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { problem = tr().errEmail; focus = field("email"); }
        else if (!rating) { problem = tr().errRate; focus = form.querySelector('input[name="rate"]'); }
        else if (!val("msg")) { problem = tr().errMsg; focus = field("msg"); }
        err.textContent = problem;
        if (problem) { focus.focus(); return; }

        const entry = { name: val("name"), job: val("job"), phone: val("phone"), email, rating: Number(rating), msg: val("msg") };
        const shown = { name: entry.name, job: entry.job, rating: entry.rating, msg: entry.msg, date: new Date().toISOString().slice(0, 10) };
        const submit = $("#fbSend");

        if (FEEDBACK_API) {
            // Shared reviews: send to the sheet, then show it here. Phone and email are stored privately and never shown.
            submit.disabled = true;
            fetch(FEEDBACK_API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(entry) })
                .then((res) => { if (!res.ok) throw new Error("bad status"); window.addSiteReview(shown, false); ok.textContent = tr().fbPosted(entry.name); form.reset(); })
                .catch(() => { err.textContent = tr().errSend; })
                .finally(() => { submit.disabled = false; });
            return;
        }

        const message = tr().fbMsg(entry);
        window.open("https://m.me/61572336643976", "_blank", "noopener");
        const done = () => { ok.textContent = tr().fbThanks(entry.name); form.reset(); };
        const fail = () => { ok.textContent = tr().manual(message); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(message).then(done, fail);
        else fail();
        // Echo it on this device only: a static page cannot share it with other visitors
        try {
            const saved = readLocalReviews();
            saved.push(shown);
            localStorage.setItem(LOCAL_KEY, JSON.stringify(saved.slice(-20)));
        } catch (e) { /* storage unavailable */ }
        window.addSiteReview(shown, true);
    });
    form.addEventListener("input", () => { err.textContent = ""; });
}

/* ---------- Product turntable: the tube turns left to right as you scroll ---------- */
const TURN = { frames: [], count: 41, loaded: false, shown: -1, progress: 0, drag: 0, dragging: false };

function loadTurntable() {
    if (TURN.loaded) return;
    TURN.loaded = true;
    for (let i = 0; i < TURN.count; i++) {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => { TURN.shown = -1; drawTurntable(); };
        image.src = `./img/turn/t${String(i).padStart(2, "0")}.webp`;
        TURN.frames[i] = image;
    }
}

function drawTurntable() {
    const canvas = el.turn;
    if (!canvas) return;
    const t = smooth(clamp((TURN.progress - 0.04) / 0.92));         // left to right across the section
    let f = t * (TURN.count - 1) + TURN.drag;
    f = Math.round(clamp(f, 0, TURN.count - 1));
    if (f === TURN.shown) return;
    const image = TURN.frames[f];
    if (!image || !image.complete || !image.naturalWidth) {
        // nearest frame that is ready, so the tube never blinks away
        for (let d = 1; d < TURN.count; d++) {
            const alt = TURN.frames[f - d] || TURN.frames[f + d];
            if (alt && alt.complete && alt.naturalWidth) { paint(alt); return; }
        }
        return;
    }
    TURN.shown = f;
    paint(image);

    function paint(source) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    }
}

function initTurntable() {
    if (!el.turn) return;
    new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadTurntable(); }, { rootMargin: "1200px 0px" }).observe(el.stageWrap);

    // Drag to turn it by hand; it eases back to the scroll position when released
    let startX = 0;
    let base = 0;
    el.turn.addEventListener("pointerdown", (event) => {
        TURN.dragging = true; startX = event.clientX; base = TURN.drag;
        el.turn.setPointerCapture(event.pointerId);
        el.turn.classList.add("grab");
    });
    el.turn.addEventListener("pointermove", (event) => {
        if (!TURN.dragging) return;
        TURN.drag = clamp(base + (event.clientX - startX) / 9, -16, 16);
        drawTurntable();
    });
    const release = () => { TURN.dragging = false; el.turn.classList.remove("grab"); };
    el.turn.addEventListener("pointerup", release);
    el.turn.addEventListener("pointercancel", release);
}

/* ---------- Frame loop ---------- */
function start() {
    let last = performance.now();

    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        const y = scrollY;

        drawTube(now, dt, y);
        if (y !== lastY || y === 0) {
            onScroll(y);
            lastY = y;
        } else if (y < view.h * 1.2) {
            updateCrystals(y);               // keep the hero drifting with the pointer
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

function handleResize() {
    view.w = innerWidth;
    view.h = innerHeight;
    readAnchors();
    lastY = -1;
}

/* ---------- Init ---------- */
function init() {
    try {
        createCrystals();
        initLanguage();                      // also builds the marquee
        initDraw();
        initMenu();
        initVideo();
        initMagnetic();
        initOrder();
        initGallery();
        initReviews();
        initFaq();
        initToTop();
        initPay();
        initFeedbackForm();
        const ig = $("#igLink");
        if (ig) ig.addEventListener("click", (event) => { if (ig.getAttribute("aria-disabled") === "true") event.preventDefault(); });
        initShop();
        initTurntable();

        addEventListener("pointermove", (event) => {
            pointer.x = event.clientX / view.w - 0.5;
            pointer.y = event.clientY / view.h - 0.5;
        }, { passive: true });

        addEventListener("resize", handleResize);
        addEventListener("load", handleResize);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(handleResize);
        new ResizeObserver(() => {
            if (Math.abs(document.body.scrollHeight - (init.height || 0)) > 2) {
                init.height = document.body.scrollHeight;
                readAnchors();
            }
        }).observe(document.body);

        readAnchors();
        start();
    } finally {
        // Start the hero entrance even if something above failed
        intro.start = performance.now() + 250;
        setTimeout(() => document.documentElement.classList.add("is-ready"), 250);
    }
}

init();