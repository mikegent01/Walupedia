// ===== SPRITES: 2D vector art (SVG strings) + raster cache =====
// Every sprite lives in a 64x64 box, faces right, light from the top left.
// SPRITES.get(key, colour, px) returns a cached canvas, or null while it is still loading.
const SPRITES = (() => {
    const K = '#1b1726', STEEL = '#b9c4d0', STEEL_D = '#7d8a9b', WOOD = '#a5703f', WOOD_D = '#74492a';
    const SKIN = '#f6cfa4', GOLD = '#ffcf3f', CREAM = '#fbf3df';

    // ---------- colour helpers ----------
    const rgb = hex => {
        let h = String(hex || '').replace('#', '');
        if (h.length === 3) h = h.replace(/./g, '$&$&');
        return /^[0-9a-f]{6}/i.test(h) ? [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)) : [136, 136, 153];
    };
    const mix = (a, b, t) => {
        const A = rgb(a), B = rgb(b);
        return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
    };
    const lit = (c, t = 0.3) => mix(c, '#ffffff', t), dim = (c, t = 0.32) => mix(c, '#140c2e', t);

    // ---------- shape helpers ----------
    const p = (d, f, w = 2.6) => `<path d="${d}" fill="${f}" stroke="${K}" stroke-width="${w}"/>`;      // outlined shape
    const s = (d, f, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`;                            // flat shading
    const c = (x, y, r, f, w = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${K}" stroke-width="${w}"/>`;
    const d = (x, y, r, f, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" opacity="${o}"/>`;  // dot
    const e = (x, y, a, b, f, w = 2.6) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" stroke="${K}" stroke-width="${w}"/>`;
    const r = (x, y, w, h, f, q = 1.5, sw = 2.6) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}" stroke="${K}" stroke-width="${sw}"/>`;
    const b = (x, y, w, h, f, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" opacity="${o}"/>`;
    const ln = (q, col, w = 2) => `<path d="${q}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    const rod = (q, col, w = 3) => ln(q, K, w + 3.4) + ln(q, col, w);                                     // outlined stick
    const g = (t, x) => `<g transform="${t}">${x}</g>`;

    // ---------- people ----------
    const eyes = (x = 37, y = 24) => `<ellipse cx="${x - 4}" cy="${y}" rx="1.9" ry="3" fill="${K}"/><ellipse cx="${x + 3}" cy="${y}" rx="1.9" ry="3" fill="${K}"/>`;
    const legs = (f = '#5b4032') => e(25, 56, 6, 4.5, f) + e(39, 56, 6, 4.5, f);
    const torso = f => p('M19 54Q17 34 32 33Q47 34 45 54Q32 58 19 54Z', f) + s('M37 35Q46 37 43.6 53L36 55Q40 45 37 35Z', dim(f)) + s('M21 50Q20 39 27 36Q24 43 25 51Z', lit(f), .8);
    const head = (f = SKIN) => c(33, 23, 12, f) + s('M41 15Q48 25 38 33.5Q43 25 41 15Z', dim(f, .22));
    const belt = b(20, 46, 24.5, 4, '#4a3326') + b(30, 45, 6, 6, GOLD);
    const person = (col, o = {}) => (o.back || '') + legs(o.boots) + torso(o.cloth || col) + (o.belt === 0 ? '' : belt) + (o.mid || '') + head(o.skin) + (o.face || eyes()) + (o.hat || '') + (o.front || '');

    const sword = (len = 26) => p(`M-3.2 0L-3.2 ${-len}L0 ${-len - 6}L3.2 ${-len}L3.2 0Z`, '#e9f0f6', 2.4) + b(.2, -len, 1.9, len - 1, STEEL_D) + r(-7, -1, 14, 4, GOLD, 1.5, 2.2) + r(-2, 3, 4, 7, WOOD_D, 1, 2);
    // Water strip in front of hulls
    const wake = '<path d="M1 53Q6 47 11 52T21 52T31 52T41 52T51 52T62 52Q62 60 32 60Q3 60 1 53Z" fill="#3f9bd8"/>' + ln('M1 53Q6 47 11 52T21 52T31 52T41 52T51 52T62 52', '#f2fcff', 2.6) + ln('M12 57H24M36 57H52', '#9ad8f6', 1.8);
    const flag = (x, y, col, h = 9) => ln(`M${x} ${y}V${y + h + 5}`, K, 2.4) + p(`M${x} ${y}L${x - 13} ${y + h / 2}L${x} ${y + h}Z`, col, 2);

    const units = {
        infantry: f => person(f, {
            hat: p('M20 22Q19 7 33 7Q47 7 46 22L46 24L20 24Z', STEEL) + s('M38 9Q46 13 45 22L39 22Q41 15 38 9Z', STEEL_D) + p('M33 8Q20 -3 13 7Q20 7 22 13Q27 8 33 8Z', f, 2.3) + b(20.5, 20, 25, 2.6, STEEL_D),
            face: eyes(37, 28.5),
            front: g('translate(51 45) rotate(14)', sword(27)) + c(20, 44, 11, f) + c(20, 44, 6.6, lit(f, .5), 1.8) + d(20, 44, 2.8, K) + ln('M12 39Q15 34.5 20 35', '#fff', 1.8)
        }),
        ranged: f => person(f, {
            back: g('rotate(-24 16 36)', r(10, 26, 10, 22, WOOD) + ln('M12 25V18M15 25V16M18 25V18', CREAM, 2.4)),
            mid: s('M22 36L42 52L40 54L20 39Z', WOOD_D),
            hat: p('M33 6Q17 7 19 27Q20 33 25 34Q21 22 33 16Q43 15 46 21Q46 8 33 6L16 3Q18 10 22 11Z', f) + s('M33 8Q44 9 45 18Q40 13 33 14Z', dim(f)),
            front: ln('M46 12L46 56', CREAM, 1.8) + rod('M46 11Q63 22 60 34Q63 46 46 57', WOOD, 3.4) + rod('M32 34H59', CREAM, 1.6) + p('M57 29L64 34L57 39Z', STEEL, 2) + d(45, 37, 4.2, K) + d(45, 37, 2.8, SKIN)
        }),
        cavalry: f => {
            const H = '#a4673b', D = dim(H, .3);
            return p('M12 38Q2 38 3 54Q9 52 12 46Z', '#4a2c1c') + rod('M17 46L14 58M25 48L26 59', D, 4) + rod('M39 48L38 59M45 45L50 57', H, 4) +
                p('M9 42Q9 33 20 34L38 34L44 17Q48 11 53 15L61 25Q62 31 56 31L51 30L48 42Q46 50 36 50L18 50Q9 50 9 42Z', H) + s('M12 46Q28 48 46 44Q43 50 36 50H18Q13 50 12 46Z', D) +
                p('M43 18Q46 9 50 13L47 17Q42 24 39 33L35 32Q37 23 43 18Z', '#4a2c1c', 2.2) + d(54, 20.5, 1.9, K) + p('M16 33H35L37 46L26 50L14 46Z', f, 2.3) + ln('M15 44L26 47L36 44', lit(f, .5), 2) +
                p('M19 35Q18 20 27 20Q35 21 33 35Z', f) + c(27, 14, 8, SKIN) + p('M18 13Q18 4 27 4Q36 4 36 13Z', STEEL) + p('M27 5Q18 -3 12 5Q18 5 20 9Z', f, 2) + d(31, 16, 1.6, K) +
                rod('M12 38L62 7', WOOD, 2.4) + p('M56 6L64 3L61 12Z', STEEL, 2);
        },
        heavy: f => e(20, 56, 8, 5, STEEL_D) + e(43, 56, 8, 5, STEEL_D) + rod('M53 54L56 14', WOOD, 3.6) + r(46, 3, 18, 15, STEEL, 2.5) + b(47.5, 12, 15, 4.5, STEEL_D) +
            p('M9 52Q5 25 31 24Q57 25 53 52Q32 60 9 52Z', STEEL) + s('M41 26Q55 31 51.6 51L40 54Q48 40 41 26Z', STEEL_D) + p('M22 27H40L39 56Q31 58 23 56Z', f) + s('M33 28H39L38 55L33 56Z', dim(f)) +
            c(12, 32, 8, STEEL) + c(50, 32, 8, STEEL) + d(10, 30, 2.5, '#fff', .8) + p('M19 25V15Q19 4 31 4Q43 4 43 15V25Q31 30 19 25Z', STEEL) + s('M35 5Q42 8 42 24L36 26Q39 14 35 5Z', STEEL_D) + b(23, 14.5, 18, 4.6, K) + d(28, 17, 1.5, GOLD) + d(36, 17, 1.5, GOLD) +
            p('M5 36Q14 31 25 36Q26 52 15 59Q4 52 5 36Z', f) + ln('M15 38V53M9 43H21', lit(f, .65), 3),
        healer: f => person(f, {
            cloth: '#f7f4ee', belt: 0,
            mid: p('M29 36H36V41H41V48H36V53H29V48H24V41H29Z', '#e5484d', 2),
            hat: p('M33 7Q17 8 20 30Q15 35 20 38Q26 34 25 26Q25 16 34 15Q44 15 45 21Q46 8 33 7Z', '#f7f4ee') + ln('M21 27Q21 12 33 11Q42 11 45 17', f, 3.2),
            front: rod('M53 58V16', WOOD, 3) + c(53, 12, 9, f) + b(51, 6.5, 4, 11, '#fff') + b(47.5, 10, 11, 4, '#fff') + d(50, 38, 3.8, K) + d(50, 38, 2.5, SKIN)
        }),
        mage: f => person(f, {
            mid: p('M19 54Q17 34 32 33Q47 34 47 57L40 55L33 58L25 55L17 57Z', f) + s('M37 35Q48 37 46 55L39 54Q42 45 37 35Z', dim(f)) + ln('M32 36V54', GOLD, 2.4), belt: 0,
            face: eyes(37, 27) + p('M25 31Q34 27 44 31Q42 46 34 48Q27 42 25 31Z', CREAM, 2.2),
            hat: p('M13 21Q32 28 53 20Q49 15 42 15Q38 1 20 0Q27 6 23 15Q15 17 13 21Z', f) + s('M33 4Q40 7 42 15L49 18Q42 22 35 22Q38 12 33 4Z', dim(f)) + ln('M23 15.5Q33 19 42 15.5', GOLD, 3) + d(30, 9, 1.8, GOLD),
            front: rod('M54 58V24', WOOD_D, 3) + d(54, 18, 12, '#8ff4ff', .35) + c(54, 18, 7, '#55dcf5') + d(51.8, 15.6, 2.3, '#fff') + d(51, 42, 3.8, K) + d(51, 42, 2.5, SKIN)
        }),
        scout: f => p('M26 33Q12 26 1 34Q7 36 4 42Q16 36 27 39Z', f) + s('M5 35Q15 31 26 36L26 39Q15 36 6 40Z', dim(f)) + rod('M28 48L17 53L10 49', '#5b4032', 4.4) + rod('M34 48L43 52L42 59', '#5b4032', 4.4) +
            p('M22 50Q20 33 33 32Q43 34 40 50Q31 54 22 50Z', '#8a6b4c') + s('M35 33Q43 36 39 50L33 51Q37 42 35 33Z', dim('#8a6b4c')) + p('M23 34Q33 41 43 33L42 38Q32 45 23 39Z', f, 2.2) +
            head() + p('M20 20Q20 8 33 8Q46 9 46 18L52 21Q40 23 20 22Z', f) + s('M36 9Q45 11 45 18L38 19Q40 13 36 9Z', dim(f)) + d(33, 27, 1.9, K) +
            g('rotate(-7 46 27)', r(38, 23.5, 12, 7.5, WOOD_D, 1, 2.2) + r(49, 22, 13, 10.5, GOLD, 1, 2.2) + b(59, 24, 2.4, 7, '#9fe8ff')) + d(43, 33, 3.7, K) + d(43, 33, 2.4, SKIN),
        flying: f => p('M29 34Q20 6 1 7Q4 14 2 19Q7 22 7 28Q13 30 15 36Q22 41 30 41Z', CREAM) + s('M7 28Q13 30 15 36Q22 41 30 41L29 35Q17 34 7 28Z', '#c9c3d6') + ln('M8 13Q19 18 26 32M9 21Q17 24 24 33', '#a9a2ba', 1.9) +
            p('M37 34Q46 8 63 11Q60 17 61 22Q56 25 55 31Q50 33 48 38Q42 42 36 41Z', CREAM) + s('M55 31Q50 33 48 38Q42 42 36 41L37 36Q47 36 55 31Z', '#c9c3d6') + ln('M56 16Q47 20 41 33', '#a9a2ba', 1.9) +
            rod('M29 50L24 57M36 50L33 59', '#5b4032', 3.6) + p('M24 50Q21 33 33 32Q44 34 41 50Q32 55 24 50Z', f) + s('M36 33Q44 36 40 50L34 52Q39 42 36 33Z', dim(f)) + c(33, 23, 10.5, SKIN) +
            p('M22 23Q21 11 33 11Q44 11 44 21L38 19Q28 18 26 28Z', WOOD_D) + e(32, 22, 4.2, 4.2, '#8fe6ff', 2.2) + e(41, 22, 3.8, 4.2, '#8fe6ff', 2.2),
        siege: f => p('M6 45L40 35L44 46L10 54Z', WOOD) + rod('M8 52L2 58', WOOD_D, 4) + g('rotate(-24 28 34)', p('M10 26Q10 20 17 20L53 22V42L17 44Q10 44 10 38Z', '#545f70') + s('M12 35H53V41L17 43Q12 42 12 35Z', '#353d4b') + b(15, 23, 36, 3, '#93a1b5') + r(50, 19, 9, 26, '#6d7a8d', 2) + r(24, 20, 7, 24, f, 1) + c(8, 32, 4, '#545f70')) +
            c(27, 46, 13, WOOD) + c(27, 46, 8, '#3b2a22', 2) + ln('M27 35V57M16 46H38M19 38L35 54M35 38L19 54', WOOD, 2.8) + c(27, 46, 3.4, GOLD, 2) + c(52, 55, 5, '#414957', 2.3) + d(50.5, 53.5, 1.5, '#aab'),
        hero: f => person(f, {
            back: p('M24 32Q5 38 4 58Q12 54 17 59Q23 55 30 57L42 35Z', f) + s('M26 36Q13 44 14 57L17 59Q23 55 30 57Z', dim(f)),
            cloth: '#dfe7f0', boots: '#8b5a2b', mid: p('M28 35L33 41L38 35L37 45H29Z', GOLD, 2),
            hat: p('M20 20L17 5L26 11L33 2L40 11L49 5L46 20Q33 15 20 20Z', GOLD) + s('M40 11L49 5L46 20L39 18Z', '#e09a1c') + d(33, 11.5, 2.8, '#e5484d'),
            front: p('M17 33Q25 30 27 38Q21 42 15 40Z', GOLD, 2.2) + g('translate(51 41) rotate(16)', sword(31)) + d(51, 44, 4, K) + d(51, 44, 2.7, SKIN)
        }),
        // ---------- ships: each has its own outline (sails / box / cigar / flat deck / turrets) ----------
        warship: f => ln('M20 46V6M42 46V3', K, 4.6) + ln('M20 46V6M42 46V3', WOOD, 2) + flag(42, -1, f, 7) + rod('M54 40L64 31', WOOD, 2) +
            p('M8 13Q20 17 31 12Q34 22 30 34Q19 30 7 34Q12 23 8 13Z', f) + p('M33 9Q45 13 56 8Q60 21 55 33Q44 29 32 33Q37 21 33 9Z', f) + s('M24 14.5L31 12Q34 22 30 34L24 32Q28 23 24 14.5ZM49 11L56 8Q60 21 55 33L49 31Q53 21 49 11Z', dim(f)) + ln('M12 17Q20 20 24 18M37 13Q45 16 49 14', lit(f, .6), 2.2) +
            p('M3 30L12 32L13 38H56L63 35Q60 52 52 56H13Q5 49 3 30Z', WOOD) + s('M6 44H59Q56 53 52 56H13Q8 52 6 44Z', WOOD_D) + ln('M13 42H58', GOLD, 2.2) + [18, 29, 40, 50].map(x => r(x - 3, 44.5, 6, 5.5, '#2b2230', 1, 1.6)).join('') + wake,
        transport: f => [11, 25, 39].map((x, i) => g(`translate(${x} ${26 - i % 2 * 2})`, c(0, 0, 6.4, SKIN, 2.2) + d(1, 2.6, 1.2, K) + d(4, 2.6, 1.2, K) + p('M-7.5 0Q-7 -9 0 -9Q7 -9 7.5 0Z', i % 2 ? STEEL : f, 2.2))).join('') +
            p('M2 33H46L59 18L63 21L55 55H9Q3 50 2 33Z', '#8fa08a') + s('M4 44H58L55 55H9Q5 51 4 44Z', '#65755f') + p('M46 33L59 18L63 21L55 50Z', '#b3c2ad') + b(3.5, 37, 43.5, 6, f) + ln('M12 46V53M22 46V53M32 46V53M42 46V53', '#4a5846', 2) + wake,
        submarine: f => rod('M33 22V7H41', STEEL_D, 3) + p('M21 37L24 20Q25 17 29 17H37Q40 17 41 20L44 37Z', f) + s('M34 18H37Q40 17 41 20L44 37H37Z', dim(f)) + p('M8 42L1 31V53Z', f, 2.4) +
            p('M5 45Q7 33 24 33H45Q61 34 63 45Q59 57 42 57H24Q9 57 5 45Z', '#5d6b7e') + s('M7 47Q34 52 62 46Q58 57 42 57H24Q10 56 7 47Z', '#3d4858') + ln('M15 38Q20 36 28 36H42', '#a9b8ca', 2.4) + [22, 34, 46].map(x => c(x, 43, 3.6, '#ffe27a', 2)).join('') + g('translate(0 3)', wake),
        carrier: f => r(34, 12, 14, 18, STEEL) + b(42, 13.5, 4.6, 15, STEEL_D) + r(31, 7, 15, 7, f, 1, 2.3) + ln('M44 7V0M39 7V3', K, 2.4) + b(36, 18, 9, 3, '#274059') +
            p('M6 26L4 19L9 19L13 23L24 23Q29 24 29 27H7Z', '#e9eef4', 2.2) + p('M13 25L8 30H15L20 25Z', f, 1.8) + p('M-1 29H65L62 37H2Z', '#5a6473') + ln('M5 33H13M19 33H27M33 33H41M47 33H55', '#ffe27a', 2.2) +
            p('M3 37H61L54 56H12Z', STEEL) + s('M5 45H58L54 56H12Z', STEEL_D) + b(6, 39, 52, 4, f) + wake,
        destroyer: f => d(13, 11, 5, '#d9dde6', .75) + d(7, 6, 4, '#d9dde6', .5) + p('M17 36L19 15H27L29 36Z', f) + b(20, 17, 6.6, 4, K) + r(29, 20, 13, 16, STEEL) + b(31, 23, 10, 3.4, '#274059') + ln('M36 20V8M31 12H41', K, 2.4) +
            rod('M48 30L62 25', STEEL_D, 3) + p('M42 37Q42 27 49 27Q55 28 55 37Z', STEEL) + rod('M11 32L1 28', STEEL_D, 2.4) + p('M8 38Q8 30 13 30Q18 31 18 38Z', STEEL, 2.3) +
            p('M2 36H52L65 32Q61 46 53 56H9Q3 48 2 36Z', '#8794a6') + s('M4 45H60Q57 52 53 56H9Q5 51 4 45Z', '#5c687a') + p('M44 37L52 36L46 54H38Z', f, 1.8) + wake,
        // ---------- water-capable troops ----------
        amphibious: f => { // frog-like spearman
            const G = '#63b548', D = dim(G);
            return rod('M52 58V12', WOOD, 2.8) + p('M52 1L58 13H46Z', STEEL, 2.3) + p('M16 50Q5 46 5 57L24 58ZM46 50Q58 47 58 57L39 58Z', G) + p('M15 53Q13 34 32 34Q50 34 48 53Q32 60 15 53Z', f) + s('M38 35Q50 38 46.6 53L38 56Q43 45 38 35Z', dim(f)) +
                p('M25 40Q32 37 39 40Q41 50 32 54Q23 50 25 40Z', '#e6efb4', 2) + c(21, 12, 7.5, G) + c(42, 12, 7.5, G) + p('M11 25Q11 13 31 13Q52 13 52 25Q51 36 31 36Q12 36 11 25Z', G) + s('M43 15Q52 19 51 26Q50 35 34 35Q47 30 43 15Z', D) +
                d(22, 12, 4.4, '#fff') + d(43, 12, 4.4, '#fff') + d(23.5, 12, 2.4, K) + d(44.5, 12, 2.4, K) + ln('M18 26Q32 33 47 25', K, 2.4) + d(50, 41, 4, K) + d(50, 41, 2.7, G);
        },
        marine: f => person(f, {
            cloth: '#4d6a8c', boots: '#27303d',
            mid: p('M20 36L28 33V47H19ZM37 33L45 36L46 47H37Z', '#ff9436', 2.2) + ln('M20 41H27M38 41H45', '#fff', 2),
            hat: p('M19 19Q17 9 29 8Q44 5 49 13Q49 19 42 19Z', f) + s('M38 7.5Q48 8 49 13Q49 19 42 19L37 19Q43 14 38 7.5Z', dim(f)) + d(26, 14, 3, GOLD),
            front: g('rotate(-9 34 46)', r(10, 42, 16, 8, WOOD, 2, 2.3) + r(24, 41, 20, 6, '#4c5666', 1, 2.3) + r(43, 42, 20, 3.4, '#4c5666', 0, 2) + b(30, 47, 4, 6, K)) + d(39, 47, 3.8, K) + d(39, 47, 2.5, SKIN)
        }),
        swimming: f => p('M12 36L1 23Q-1 36 3 50Z', f) + p('M22 24Q27 7 42 10Q38 15 43 23Z', f) + s('M33 11Q38 9 42 10Q38 15 43 23L36 23Q32 18 33 11Z', dim(f)) + p('M9 36Q20 19 41 20Q60 22 62 36Q58 51 40 52Q20 52 9 36Z', '#58b7cf') + s('M14 41Q36 47 61 39Q57 51 40 52Q24 52 14 41Z', '#e7f7f2') +
            p('M29 39Q20 46 24 54Q34 52 37 42Z', f, 2.3) + ln('M41 27Q37 35 42 43', '#2c7f97', 2.4) + d(50, 30, 4.6, '#fff') + d(51.3, 30, 2.6, K) + ln('M52 41Q57 41 60 37', K, 2.4) + g('translate(0 4)', wake),
        raft: f => p('M2 42L10 36H56L62 42L56 55H8Z', WOOD) + ln('M4 46H60M6 50.5H58', WOOD_D, 2.4) + ln('M6 41H58', lit(WOOD), 2) + ln('M16 37L13 55M48 37L51 55', CREAM, 3) + flag(8, 20, f, 9) + ln('M8 26V42', K, 2.6) + wake,
        summon: f => d(32, 32, 30, lit(f, .4), .28) + p('M32 2Q35 12 46 16Q58 27 54 42Q52 51 57 58Q47 60 43 54Q38 62 32 55Q26 62 21 54Q17 60 7 58Q12 51 10 42Q6 27 18 20Q27 14 32 2Z', lit(f, .25)) + s('M43 15Q57 27 53 42Q51 51 56 57Q47 59 43 53Q50 34 43 15Z', dim(f, .15)) +
            s('M32 14Q40 22 45 32Q46 46 32 48Q18 46 19 32Q24 22 32 14Z', '#fff', .55) + `<ellipse cx="27" cy="32" rx="3.6" ry="5.5" fill="${K}"/><ellipse cx="40" cy="32" rx="3.6" ry="5.5" fill="${K}"/>` + d(28, 30, 1.4, '#fff') + d(41, 30, 1.4, '#fff') + ln('M29 42Q33 45 38 42', K, 2.4)
    };

    // ---------- props ----------
    const tentBody = f => p('M30 12L60 54H4Z', f) + s('M30 12L60 54H42Z', dim(f)) + s('M30 12L20 54H12L4 54Z', lit(f), .6) + p('M30 24L40 54H21Z', '#3a2a35', 2.2) + ln('M30 12L26 6M30 12L35 6', WOOD, 3);
    const props = {
        tent: f => tentBody(f) + ln('M4 54L0 58M60 54L64 58', CREAM, 2),
        camp: f => ln('M50 30V3', K, 5) + ln('M50 30V3', WOOD, 2) + p('M50 4L28 9L50 17Z', f, 2.3) + g('translate(-1 5) scale(.84)', tentBody(f)) + d(52, 47, 11, '#ffb52e', .35) + rod('M43 57L61 52M43 52L61 57', WOOD_D, 3) + p('M52 32Q62 43 58 50Q52 56 46 50Q43 43 52 32Z', '#ff8b1f', 2.2) + s('M52 41Q57 47 52 52Q47 47 52 41Z', '#ffe66b'),
        sandbags: () => [[14, 47], [32, 47], [50, 47], [23, 39], [41, 39]].reverse().map(([x, y]) => r(x - 10, y, 20, 10, '#d3b57c', 5, 2.4) + b(x - 5, y + 2.5, 9, 2, '#f0dca9')).join(''),
        whiteflag: () => rod('M14 58V8', WOOD, 3) + p('M14 9Q28 3 38 10T58 9V32Q46 37 36 31T14 33Z', '#ffffff'),
        star: () => p('M32 4L40 23L61 25L45 39L50 60L32 49L14 60L19 39L3 25L24 23Z', GOLD, 5) + s('M32 4L40 23L61 25L45 39L50 60L32 49Z', '#f0a51d'),
        crater: () => '<ellipse cx="32" cy="36" rx="25" ry="16" fill="#1a1210" opacity=".35"/><ellipse cx="32" cy="36" rx="18" ry="11" fill="#1a1210" opacity=".6"/>' + [[10, 24], [54, 28], [18, 52], [48, 52], [32, 16]].map(([x, y]) => d(x, y, 2.6, '#2a1d18', .6)).join('') + ln('M17 33Q31 23 47 32', '#a08a70', 2),
        wreck: () => rod('M10 44L30 36M34 46L55 40M24 28L34 50', WOOD, 4) + d(44, 28, 3, '#dff6ff', .8) + d(15, 30, 2.4, '#dff6ff', .7) + ln('M6 52Q16 47 26 52T48 52T60 50', '#e9fbff', 2.4),
        tree0: () => p('M28 42H36V58H28Z', WOOD_D) + p('M32 3Q45 3 47 14Q59 17 57 30Q57 44 42 44Q32 49 21 44Q7 44 7 30Q6 18 18 14Q20 3 32 3Z', '#3f8f3a') + s('M47 14Q59 17 57 30Q57 44 42 44Q32 49 21 44Q46 38 47 14Z', '#2a6a33') + ln('M16 25Q17 17 24 17M27 10Q31 7 36 9', '#86cd5c', 3.4),
        tree1: () => p('M28 46H36V59H28Z', WOOD_D) + p('M32 1L44 19H39L51 34H45L57 50H7L19 34H13L25 19H20Z', '#2c7a4b') + s('M32 1L44 19H39L51 34H45L57 50H36Z', '#1c5740') + ln('M29 12L25 18M25 27L20 33M20 42L15 48', '#6fc07a', 3),
        tree2: () => p('M28 40H36V58H28Z', WOOD_D) + p('M30 9Q44 6 48 20Q55 30 47 40Q34 50 18 42Q7 33 14 21Q18 10 30 9Z', '#57a03c') + s('M45 14Q56 29 47 40Q34 50 18 42Q43 39 45 14Z', '#377a35') + ln('M20 26Q21 18 28 17', '#a4dc6a', 3.4),
        tree3: () => p('M29 46H35V59H29Z', WOOD_D) + p('M32 6Q50 30 44 46Q32 53 20 46Q14 30 32 6Z', '#2f8447') + s('M32 6Q50 30 44 46Q38 50 32 50Q40 30 32 6Z', '#1f5f3d') + ln('M25 37Q24 28 29 20', '#7cc873', 3),
        mount0: () => p('M1 58L21 19L29 26L39 3L63 58Z', '#8b8791') + s('M39 3L63 58H37L42 38L34 28Z', '#5f5b6b') + s('M21 19L29 58H13L19 40Z', '#a9a5ad', .8) + p('M39 3L48 24L42 20L37 27L31 21Z', '#f6fbff', 2.2) + ln('M10 50L16 46M46 48L52 52', '#4b4758', 2.2),
        mount1: () => p('M1 58L15 31L24 36L32 9Q36 5 40 12L50 30L63 58Z', '#949089') + s('M36 8L40 12L50 30L63 58H39L43 40L35 30Z', '#67625f') + s('M32 12L27 34L30 58H12L24 36Z', '#b3aea4', .7) + ln('M19 50L24 45M48 40L53 48', '#524d4c', 2.2),
        mount2: () => p('M2 58L10 38L20 41L26 15L37 22L45 14L55 36L62 58Z', '#847f8c') + s('M45 14L55 36L62 58H43L47 41L39 31Z', '#595466') + s('M26 15L30 36L23 58H9L20 41Z', '#a29daa', .8) + p('M26 15L37 22L33 28L29 24L24 27Z', '#f6fbff', 2)
    };

    // ---------- terrain tiles: same base colour per letter, details kept inside so tiles join without seams ----------
    const BASE = { g: '#6fae45', w: '#2f86c9', n: '#8d8878', f: '#4c8a3c', s: '#ecd08c', l: '#ee5a1c', c: '#a6a3ac', m: '#5b4470', v: '#1c1433', r: '#c59f6a', b: '#a5703f', p: '#5c6b3a' };
    const tuft = (x, y, f) => ln(`M${x - 4} ${y}L${x - 5} ${y - 6}M${x} ${y}V${y - 8}M${x + 4} ${y}L${x + 5} ${y - 6}`, f, 2.2);
    const pebble = (x, y, q, f, dk) => `<ellipse cx="${x}" cy="${y + 1.5}" rx="${q}" ry="${q * .7}" fill="${dk}"/><ellipse cx="${x}" cy="${y}" rx="${q}" ry="${q * .65}" fill="${f}"/>`;
    const flower = (x, y, f) => d(x - 2.4, y, 2, f) + d(x + 2.4, y, 2, f) + d(x, y - 2.4, 2, f) + d(x, y + 2.4, 2, f) + d(x, y, 1.6, '#ffe27a');
    const ripple = (x, y, w, f = '#58a9e2') => ln(`M${x} ${y}q${w / 4} -5 ${w / 2} 0t${w / 2} 0`, f, 2.2);
    const tile = {
        g: [tuft(16, 24, '#4f8c35') + tuft(46, 50, '#8cc95a'), tuft(44, 20, '#4f8c35') + d(14, 44, 2, '#8cc95a') + d(22, 50, 2, '#8cc95a'), flower(20, 40, '#fff') + tuft(46, 22, '#4f8c35'), '', tuft(28, 40, '#8cc95a') + d(50, 14, 2, '#5b9a3b'), '', s('M10 34Q20 24 34 32Q46 28 52 38Q40 48 26 44Q14 46 10 34Z', '#7dbb4f', .7)],
        w: [ripple(8, 20, 24) + ripple(34, 46, 22), ripple(30, 16, 26) + ripple(6, 48, 20), ripple(18, 34, 28), ''],
        n: [pebble(18, 22, 6, '#a7a294', '#6a6658') + pebble(46, 46, 8, '#a7a294', '#6a6658'), pebble(42, 18, 7, '#a7a294', '#6a6658') + tuft(16, 48, '#6b7f45')],
        f: [s('M8 20Q22 8 40 18Q34 34 16 32Z', '#3f7735', .7) + tuft(46, 50, '#2f6330'), s('M26 40Q40 28 56 42Q46 56 28 54Z', '#3f7735', .7) + tuft(16, 24, '#68a84a'), pebble(20, 46, 4, '#d9553f', '#7c2d24') + d(19, 45, 1.2, '#fff') + tuft(44, 22, '#2f6330')],
        s: [ln('M8 20Q20 14 32 20T56 20M12 46Q22 41 32 46', '#d8b66c', 2.2), d(14, 18, 1.8, '#c9a35a') + d(40, 30, 1.8, '#c9a35a') + d(24, 50, 1.8, '#fff3c9') + d(52, 12, 1.8, '#fff3c9'), ln('M20 40Q34 34 50 41', '#d8b66c', 2.2) + pebble(18, 16, 4, '#fff6dd', '#c9a35a'), ''],
        l: [s('M4 16Q14 2 34 8Q42 20 28 30Q10 32 4 16Z', '#b93a14') + ln('M34 44Q44 38 58 46', '#ffc23d', 3.4), ln('M6 40Q22 34 32 46T58 42', '#ffc23d', 3.4) + d(42, 14, 2.5, '#ffe27a'), s('M22 40Q34 26 54 32Q60 46 46 56Q26 58 22 40Z', '#b93a14') + s('M30 42Q38 34 48 38Q50 46 42 50Q32 50 30 42Z', '#7d2413') + ln('M6 12Q16 8 24 16', '#ffc23d', 3), d(20, 22, 5, '#ffc23d') + d(19, 21, 2, '#fff2b0') + d(44, 46, 3, '#ffc23d'), s('M8 46Q18 38 30 46Q28 58 14 56Z', '#8f2413') + ln('M30 14Q42 8 56 18', '#ffc23d', 3.4)],
        // Flagstones: three paving layouts
        c: [[[2, 2, 28, 18], [34, 2, 28, 18], [2, 24, 18, 18], [24, 24, 38, 18], [2, 46, 34, 16], [40, 46, 22, 16]], [[2, 2, 38, 28], [44, 2, 18, 28], [2, 34, 18, 28], [24, 34, 38, 28]], [[2, 2, 18, 38], [24, 2, 38, 16], [24, 22, 38, 18], [2, 44, 38, 18], [44, 44, 18, 18]]]
            .map(a => b(0, 0, 64, 64, '#817d8b') + a.map(([x, y, w, h], i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${i % 3 ? '#aeabb4' : '#a09da8'}"/>` + ln(`M${x + 3} ${y + 2.4}H${x + w - 4}`, '#c8c5cc', 1.8)).join('')),
        // Manor: shingle roof rows, some with a dormer window or chimney
        m: [0, 1, 2].map(v => b(0, 0, 64, 64, '#5b4470') + [0, 16, 32, 48].map((y, i) => b(0, y + 12, 64, 4, '#3b2a50') + [0, 1, 2, 3].map(j => ln(`M${(i % 2 ? 0 : 8) + j * 16} ${y}V${y + 12}`, '#48345d', 2.2)).join('') + ln(`M${i * 9 + 4} ${y + 3}h9`, '#7d629a', 2)).join('') +
            [p('M16 46V28L32 14L48 28V46Z', '#4a3a5e') + r(25, 27, 14, 15, '#ffd766', 1, 2.2) + ln('M32 27V42M25 34H39', K, 2), '', r(36, 10, 15, 26, '#8d5b57', 1) + b(44, 12, 5.6, 22, '#653c42') + r(33, 6, 21, 7, '#a87370', 1)][v]),
        v: [d(14, 18, 1.8, '#cbb8ff') + d(46, 42, 1.3, '#8f78d8') + d(50, 10, 1, '#fff'), d(38, 20, 1.3, '#cbb8ff') + d(12, 50, 1.6, '#8f78d8'), s('M6 34Q24 16 54 30Q40 48 18 46Z', '#37246a', .5) + d(46, 52, 1.5, '#fff'), s('M12 14Q34 6 52 20Q36 34 14 30Z', '#2c1d57', .7)],
        r: [pebble(16, 20, 4, '#dcbb88', '#987447') + pebble(46, 44, 5, '#dcbb88', '#987447'), ln('M8 24Q24 20 38 26M26 48Q40 44 54 49', '#a98352', 2.4), pebble(40, 16, 4, '#dcbb88', '#987447') + d(16, 42, 2, '#a98352') + d(24, 48, 2, '#a98352')],
        p: [s('M8 24Q22 10 42 20Q52 32 34 38Q12 40 8 24Z', '#3b5148') + ln('M16 22Q26 16 36 21', '#7fa08a', 2) + ln('M50 56V38M55 56V43', '#8fa04a', 2.6) + b(48, 34, 4, 9, WOOD_D), s('M18 44Q30 30 52 40Q56 54 38 56Q20 56 18 44Z', '#3b5148') + d(34, 46, 4.5, '#7fb04c') + d(44, 50, 3, '#7fb04c') + tuft(14, 22, '#8fa04a'), tuft(18, 28, '#3f4c28') + tuft(44, 46, '#8fa04a') + d(44, 18, 3, '#73894a')]
    };
    tile.b = [0, 1].map(v => bridge(v, 0, 0));

    // Planks. dir 0 = road runs west-east, 1 = north-south; railA/railB = rail on the top/left and bottom/right side.
    function bridge(dir, railA = 1, railB = 1) {
        const rail = y => r(-3, y, 70, 5, WOOD_D, 0, 2.2) + [6, 32, 58].map(x => r(x - 4, y - 3, 8, 10, '#c48a52', 1.5, 2.2)).join('');
        const art = b(0, 0, 64, 64, '#5a3820') + [0, 1, 2, 3].map(i => b(i * 16 + 1, 0, 14, 64, i % 2 ? '#b07a47' : '#a06a3a') + b(i * 16 + 1, 0, 3, 64, '#c99560') + d(i * 16 + 8, 11, 1.5, '#5a3820') + d(i * 16 + 8, 53, 1.5, '#5a3820')).join('') + (railA ? rail(2) : '') + (railB ? rail(56) : '');
        return dir ? g('matrix(0 1 1 0 0 0)', art) : art;
    }
    // Wall pieces drawn over castle/manor floor. mask bits = open sides: 1 N, 2 E, 4 S, 8 W.
    function wall(kind, mask) {
        const [top, hi, face, line] = kind === 'm' ? ['#4a3560', '#7d629a', '#7a5a68', '#54394c'] : ['#c5c2ca', '#e4e2e6', '#85818f', '#625e6d'];
        let o = '';
        if (mask & 1) o += r(-3, -3, 70, 11, top, 0, 2.4) + b(0, 0, 64, 2.6, hi);
        if (mask & 8) o += r(-3, -3, 11, 70, top, 0, 2.4) + b(0, 0, 2.6, 64, hi);
        if (mask & 2) o += r(56, -3, 11, 70, top, 0, 2.4);
        if (mask & 4) {
            o += r(-3, 38, 70, 29, face, 0, 2.4) + (kind === 'm'
                ? [16, 48].map(x => r(x - 6, 44, 12, 14, '#ffd766', 1, 2.2) + ln(`M${x} 44V58M${x - 6} 51H${x + 6}`, K, 1.8)).join('') + b(0, 60, 64, 4, line) + r(-3, 34, 70, 6, top, 0, 2.2)
                : ln('M0 50H64M0 57H64M16 44V50M44 44V50M30 50V57M58 50V57M14 57V64M46 57V64', line, 1.8) + [1, 23, 45].map(x => r(x, 32, 15, 11, top, 1, 2.2) + b(x + 1.5, 33.3, 12, 2.5, hi)).join(''));
        }
        // Round tower where two open sides meet
        if (kind === 'c') [[1, 8, 9, 9], [1, 2, 55, 9], [4, 8, 9, 49], [4, 2, 55, 49]].forEach(([m1, m2, x, y]) => { if (mask & m1 && mask & m2) o += c(x, y + 3, 12, line) + c(x, y, 11, top) + d(x, y, 6, face) + ln(`M${x - 7} ${y - 4}Q${x - 4} ${y - 8} ${x + 1} ${y - 8}`, hi, 2.2); });
        return o;
    }

    // ---------- army types ----------
    // Species-true troop art lives in army-sprites.js; sprites.js owns the
    // ground, the props, the ships and the generic fallback. Keys are
    // `look:role` ('toad:infantry'), so the renderer can draw a Toad militia
    // without knowing anything about toads.
    const ARMY = typeof WALU_ARMY_SPRITES === 'function'
        ? WALU_ARMY_SPRITES({ p, s, c, d, e, r, b, ln, rod, g, mix, lit, dim })
        : {};
    const armyKey = (key, color) => {
        const i = String(key).indexOf(':');
        if (i < 0) return null;
        const set = ARMY[key.slice(0, i)], make = set && set[key.slice(i + 1)];
        return make ? make(mix(color, color, 0)) : null;
    };
    const supports = (look, role) => !!(ARMY[look] && ARMY[look][role]);

    // ---------- rasteriser ----------
    // Tiles fill their box; everything else gets a 4-unit margin so outlines are not cut off.
    // Keys: a unit role, a prop name, 'tile:g:0', 'bridge:dir:a:b' or 'wall:c:mask'.
    function svg(key, color) {
        const [kind, a, x, y] = String(key).split(':'), col = mix(color, color, 0);
        // Species art already returns its markup; the shared sprites are factories.
        const body = kind === 'tile' ? b(0, 0, 64, 64, BASE[a] || BASE.g) + (tile[a] || tile.g)[x % (tile[a] || tile.g).length]
            : kind === 'bridge' ? bridge(+a, +x, +y) : kind === 'wall' ? wall(a, +x)
            : armyKey(key, col) || (own(units, key) || own(props, key) || units.summon)(col);
        return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="${/^(tile|bridge|wall)/.test(key) ? '0 0 64 64' : '-4 -4 72 72'}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
    }
    const own = (o, key) => Object.prototype.hasOwnProperty.call(o, key) ? o[key] : null;

    const cache = new Map();
    function entry(key, color, px) {
        const id = key + '|' + (color || '') + '|' + px;
        let it = cache.get(id);
        if (it) return it;
        if (cache.size > 1500) cache.clear();          // only reached after very many resizes
        it = { canvas: null };
        cache.set(id, it);
        it.ready = new Promise(done => {
            const img = new Image();
            img.onload = () => {
                const cv = document.createElement('canvas');
                cv.width = cv.height = px;
                cv.getContext('2d').drawImage(img, 0, 0, px, px);
                it.canvas = cv; done(cv);
            };
            img.onerror = () => done(null);
            img.src = 'data:image/svg+xml,' + encodeURIComponent(
                svg(key, color).replace('width="64" height="64"', `width="${px}" height="${px}"`));
        });
        return it;
    }
    return {
        units, props, tile, BASE, mix, rgb, svg, army: ARMY, supports,
        has: role => !!own(units, role),
        get: (key, color, px) => entry(key, color, px).canvas,
        load: (key, color, px) => entry(key, color, px).ready
    };
})();
if (typeof window !== 'undefined') window.SPRITES = SPRITES;
