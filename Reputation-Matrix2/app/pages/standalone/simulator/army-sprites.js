// ===== ARMY SPRITES: one species per army type =====
// sprites.js draws the ground, the props, the ships and a generic fallback
// soldier. This file draws the TROOPS. Every army used to field the same human
// silhouette re-tinted with the faction colour, so a Toad militia and an Iron
// Legion soldier were the same drawing in green and grey. Here each army type
// owns its species: anatomy (legs, body, head, headgear) comes from the look and
// the role supplies the kit (sword, bow, staff, mount...). Keys are
// `look:role`, e.g. 'toad:infantry'; sprites.js keeps the generic soldier for
// anything this file does not cover.
//
// House rules, copied from sprites.js so both sets sit together on a tile:
// 64x64 box, feet on y=60, faces right, light from the top left, outline #1b1726.
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.WALU_ARMY_SPRITES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    return function armySprites(H) {
        const { p, s, c, d, e, r, b, ln, rod, g, mix, lit, dim } = H;
        const K = '#1b1726', STEEL = '#b9c4d0', STEEL_D = '#7d8a9b', WOOD = '#a5703f', WOOD_D = '#74492a',
            GOLD = '#ffcf3f', CREAM = '#fbf3df', BLOOD = '#c3282d';

        // ---------- shared marks ----------
        // Two narrow eyes, set right of centre because the figure faces right.
        const eyes = (x = 37, y = 26, sp = 3.4, rx = 1.9, ry = 2.9) =>
            `<ellipse cx="${x - sp}" cy="${y}" rx="${rx}" ry="${ry}" fill="${K}"/><ellipse cx="${x + sp * .8}" cy="${y}" rx="${rx}" ry="${ry}" fill="${K}"/>`;
        const glowEyes = (x = 37, y = 24, col = '#8ff4ff') => d(x - 3.4, y, 2.4, col) + d(x + 2.8, y, 2.4, col);
        const spike = (x, y, len, col = CREAM) => p(`M${x} ${y}L${x + 2.4} ${y - len}L${x + 4.8} ${y}Z`, col, 1.6);
        const crown = (x, y, w = 18, col = GOLD) =>
            p(`M${x - w / 2} ${y}L${x - w / 2} ${y - 8}L${x - w / 6} ${y - 3}L${x} ${y - 11}L${x + w / 6} ${y - 3}L${x + w / 2} ${y - 8}L${x + w / 2} ${y}Z`, col, 2.2);

        // ---------- the kit: what a role carries ----------
        // Kit is drawn last (in front of the body) and always includes the hand
        // that holds it, so a gauntlet, a paw and a claw all grip convincingly.
        const hand = (x, y, col) => c(x, y, 3.8, col);
        const shield = (f, kind = 'round') => kind === 'tower'
            ? p('M-2 28Q9 22 20 28Q20 47 9 57Q-2 47 -2 28Z', f, 2.6) + s('M9 26Q19 30 19 41Q19 51 9 56Q16 44 9 26Z', dim(f)) +
              ln('M9 32V53M3 42H16', lit(f, .6), 2.2)
            : `<ellipse cx="14" cy="46" rx="9.8" ry="11.2" fill="${f}" stroke="${K}" stroke-width="2.6"/>` +
              `<path d="M18 36Q25 40 23 50L17 56Q23 46 18 36Z" fill="${dim(f)}"/>` +
              `<ellipse cx="14" cy="46" rx="4.8" ry="5.4" fill="${lit(f, .52)}" stroke="${K}" stroke-width="1.8"/>` +
              ln('M14 35V57M4 46H24', dim(f), 1.8) + ln('M20 41Q26 38 28 33', '#4a3326', 2.2);
        const sword = (col, len = 25) => g('translate(51 44) rotate(14)',
            p(`M-3.2 0L-3.2 ${-len}L0 ${-len - 6}L3.2 ${-len}L3.2 0Z`, '#e9f0f6', 2.4) + b(.2, -len, 1.9, len - 1, STEEL_D) +
            r(-7, -1, 14, 4, GOLD, 1.5, 2.2) + r(-2, 3, 4, 7, WOOD_D, 1, 2)) + hand(50, 45, col);
        const bow = (col) => g('rotate(-24 16 36)', r(10, 26, 10, 22, WOOD) + ln('M12 25V18M15 25V16M18 25V18', CREAM, 2.4)) +
            s('M22 36L42 52L40 54L20 39Z', WOOD_D) + ln('M46 12L46 56', CREAM, 1.8) +
            rod('M46 11Q63 22 60 34Q63 46 46 57', WOOD, 3.4) + rod('M32 34H59', CREAM, 1.6) + p('M57 29L64 34L57 39Z', STEEL, 2) + hand(44, 35, col);
        const staff = (col, orb = '#55dcf5') => rod('M58 58V22', WOOD_D, 3) + d(58, 16, 11, orb, .32) + c(58, 16, 6.4, orb) + d(56, 13.8, 2.1, '#fff') + hand(55, 43, col);
        const hammer = (col) => rod('M55 56L57 27', WOOD, 3.4) + r(50, 14, 15, 11, STEEL, 2.5) + b(51.5, 22, 12, 3.4, STEEL_D) + hand(52, 47, col);
        const spear = (col) => rod('M52 58V10', WOOD, 2.8) + p('M52 -1L58 12H46Z', STEEL, 2.3) + hand(49, 45, col);
        const medkit = (col) => rod('M52 58V16', CREAM, 2.4) + c(52, 12, 8, '#f7f4ee') + b(50, 7, 4, 10, BLOOD) + b(46.5, 10, 11, 4, BLOOD) +
            r(5, 39, 11, 9, '#f7f4ee', 2, 2.2) + b(8, 41, 5, 2, BLOOD) + b(9.5, 39.5, 2, 5, BLOOD) + hand(49, 45, col);
        const dagger = (col) => g('translate(52 44) rotate(-18)', p('M-2.8 0L-2.8 -13L0 -18L2.8 -13L2.8 0Z', '#e9f0f6', 2.2) + r(-5.5, -1, 11, 3.4, GOLD, 1.4, 2) + r(-2, 2, 4, 6, WOOD_D, 1, 2)) + hand(50, 45, col) +
            r(2, 43, 12, 10, WOOD_D, 2.4, 2.2) + b(4, 45, 8, 2.4, lit(WOOD, .4)) + ln('M14 43L18 37', WOOD_D, 2.2);
        const rifle = (col) => rod('M24 41L58 27', WOOD_D, 3) + rod('M44 32L60 24', STEEL_D, 3.4) + r(28, 34, 13, 5, STEEL, 1, 2) + hand(37, 40, col);
        const trident = (col) => rod('M52 58V20', WOOD_D, 3) + ln('M44 14V24M60 14V24', STEEL, 3.2) + p('M52 4L56 14H48Z', STEEL, 2) + ln('M44 20H60', STEEL, 2.6) + hand(49, 45, col);
        const splash = () => ln('M4 57Q15 51 26 57T47 57T64 56', '#8fd4f2', 3) + d(11, 53, 2.4, '#d8f2ff') + d(52, 52, 2, '#d8f2ff');
        const wings = (f, webbing = '#f3e8d4', bone = dim(webbing, .35), root = f) =>
            p('M28 34Q16 6 -2 8Q3 15 1 21Q7 24 7 30Q14 32 16 38Q22 43 30 42Z', webbing) + s('M7 30Q14 32 16 38Q22 43 30 42L28 35Q16 34 7 30Z', bone) +
            p('M34 34Q46 6 64 8Q59 15 61 21Q55 24 55 30Q48 32 46 38Q40 43 32 42Z', webbing) + s('M55 30Q48 32 46 38Q40 43 32 42L34 35Q46 34 55 30Z', bone) +
            ln('M7 14Q18 19 25 33M55 14Q44 19 37 33', bone, 1.9) + b(29, 36, 9, 7, root);
        // Siege engine: a wheeled ballista the figure works, painted in army colours.
        const engine = (f) => p('M6 45L40 35L44 46L10 54Z', WOOD) + rod('M8 52L2 58', WOOD_D, 4) +
            g('rotate(-24 28 34)', p('M10 26Q10 20 17 20L53 22V42L17 44Q10 44 10 38Z', mix('#545f70', f, .38)) + s('M12 35H53V41L17 43Q12 42 12 35Z', mix('#353d4b', f, .3)) +
                b(15, 23, 36, 3, mix('#93a1b5', f, .3)) + r(50, 19, 9, 26, mix('#6d7a8d', f, .35), 2) + r(24, 20, 7, 24, f, 1) + c(8, 32, 4, mix('#545f70', f, .38))) +
            c(27, 46, 13, WOOD) + c(27, 46, 8, '#3b2a22', 2) + ln('M27 35V57M16 46H38M19 38L35 54M35 38L19 54', WOOD_D, 2.4) +
            p('M46 20L62 16V26L46 30Z', STEEL_D, 2.2) + ln('M56 22V12M52 12H60', STEEL, 2.4) + b(13, 41, 22, 4, f);

        // ---------- mounts: each army rides what its world has ----------
        // An outlined blanket in the army colour, so a rider never disappears into a mount of the same colour.
        const saddle = (f) => r(6, 27, 25, 6, f, 2.6, 2.2) + ln('M9 32L8 43', WOOD_D, 2.2) + d(26, 30, 2.2, GOLD);
        const mount = {
            horse: (f) => p('M12 40Q2 40 3 55Q9 53 12 47Z', '#4a2c1c') + rod('M17 47L14 58M25 49L26 59', dim('#a4673b', .3), 4) + rod('M39 49L38 59M45 46L50 57', '#a4673b', 4) +
                p('M9 43Q9 33 20 34L38 34L44 17Q48 11 53 15L61 25Q62 31 56 31L51 30L48 43Q46 51 36 51L18 51Q9 51 9 43Z', '#a4673b') + s('M12 47Q28 49 46 45Q43 51 36 51H18Q13 51 12 47Z', dim('#a4673b')) +
                p('M43 18Q46 9 50 13L47 17Q42 24 39 33L35 32Q37 23 43 18Z', '#4a2c1c', 2.2) + d(54, 20.5, 1.9, K) + saddle(f) + p('M20 30Q19 24 26 23Q32 24 32 30Z', lit(f, .35), 2),
            boar: (f) => p('M4 46Q2 30 18 28L44 26Q60 26 62 38Q62 50 46 52L18 52Q6 52 4 46Z', '#8a6a4a') + s('M8 48Q28 54 58 48Q54 52 46 52H18Q10 52 8 48Z', '#5f452c') +
                p('M54 28Q60 20 64 26L58 32Z', CREAM, 2) + d(50, 34, 2.2, K) + p('M10 30L2 18L12 22Z', '#5f452c', 2) + rod('M16 52L13 59M30 53L29 60M46 52L47 59', '#5f452c', 4) + saddle(f) + ln('M20 34H44', WOOD_D, 2),
            reptile: (f) => p('M56 34Q64 26 63 16Q58 22 52 24Z', '#5f8a3a', 2.2) + p('M6 44Q4 34 18 32L46 30Q58 32 60 40Q60 50 46 52L16 52Q6 52 6 44Z', '#6f9c42') + s('M10 48Q30 54 58 47Q53 52 46 52H16Q10 52 10 48Z', '#4d7330') +
                p('M44 30L60 24L64 32L50 38Z', '#7cab4b', 2.2) + d(54, 28, 2, K) + rod('M18 52L15 59M34 53L33 60M50 51L52 58', '#4d7330', 4) + saddle(f) + ln('M18 26H42L42 38H18Z', dim(f), 2.2),
            tiger: (f) => p('M58 32Q66 24 64 12Q58 20 50 22Z', '#f08a1e', 2.2) + p('M5 44Q4 33 18 31L46 29Q58 31 60 40Q60 50 46 52L16 52Q6 52 5 44Z', '#f5a53a') +
                s('M10 48Q30 54 58 47Q53 52 46 52H16Q10 52 10 48Z', '#c9761f') + ln('M22 32V48M32 31V50M42 31V49M52 33V46', '#7a4415', 3) +
                p('M44 30L60 25L63 33L50 38Z', '#fdf4dd', 2.2) + d(55, 29, 2, K) + rod('M18 52L15 59M34 53L33 60M50 51L52 58', '#c9761f', 4) + saddle(f),
            yoshi: (f) => p('M54 40Q66 36 64 24Q58 32 50 32Z', '#5fae4a', 2.2) + p('M6 44Q4 32 18 30L44 28Q58 30 60 38Q60 50 44 52L16 52Q6 52 6 44Z', '#6cc24a') +
                s('M10 48Q30 54 58 47Q53 52 44 52H16Q10 52 10 48Z', '#4a9134') + p('M44 24Q56 10 64 18Q60 26 50 34Z', '#7fd45a', 2.2) + d(56, 20, 2.4, K) +
                p('M20 52L18 60H26L28 52Z', '#4a9134', 2) + p('M40 52L42 60H48L46 52Z', '#4a9134', 2) + saddle(f) + p('M4 46L0 40L8 42Z', '#4a9134', 2),
            pod: (f) => d(32, 52, 22, '#8ff4ff', .22) + p('M8 40Q8 30 22 30H44Q56 30 56 40Q56 50 44 50H20Q8 50 8 40Z', '#7f8c9d') + s('M12 46Q30 52 52 45Q46 50 40 50H20Q13 50 12 46Z', '#5b6675') +
                ln('M14 36H50', '#b7c4d2', 2.6) + c(12, 46, 5, '#8ff4ff', 2) + c(12, 46, 2.4, '#fff', 0) + p('M28 30H42L46 22H32Z', f, 2),
            skeletal: (f) => p('M8 42Q6 34 16 34L36 34L42 20Q46 14 51 18L58 27Q59 32 53 32L48 31L46 42Q44 50 34 50L18 50Q9 50 8 42Z', '#d9d2c4') +
                ln('M12 44H44M20 36V46M30 36V46M40 36V43', '#8d8478', 2) + d(51, 23, 2.2, '#39ff88') + saddle(f)
        };

        // ---------- the army types ----------
        const LOOKS = {};

        // ===== The Liberated Toads — mushroom-capped toads =====
        LOOKS.toad = {
            hand: '#f6e6c4',
            legs: (f, role) => e(25, 54, 6.6, 4.8, '#f6e6c4') + e(40, 54, 6.6, 4.8, '#f6e6c4') +
                r(15, 56, 16, 5.6, role === 'heavy' ? STEEL_D : '#6b4a2f', 2.6, 2.2) + r(33, 56, 16, 5.6, role === 'heavy' ? STEEL_D : '#6b4a2f', 2.6, 2.2),
            body: (f) => p('M21 54Q18 37 32 36Q46 37 43 54Q32 58 21 54Z', f) + s('M37 38Q45 41 42.6 53L36 55Q40 47 37 38Z', dim(f)) +
                p('M27 37Q32 34 37 37L37 52Q32 55 27 52Z', CREAM, 2) + b(20, 50, 25, 3.6, '#4a3326') + d(32, 43, 2.2, GOLD),
            head: () => c(32, 30, 9.2, '#f6e6c4') + p('M11 23Q11 2 32 2Q53 2 53 23Q42 29 32 29Q22 29 11 23Z', '#fbf1e0') +
                s('M32 2Q53 2 53 23Q42 29 32 29Q45 17 32 2Z', '#e6d7bd') + d(20, 12, 4.8, '#e8574f') + d(41, 14, 3.6, '#e8574f') + d(31, 6, 3, '#e8574f') +
                eyes(37, 31, 3.2, 2, 3) + ln('M29 36Q34 38 38 35', K, 1.8),
            hat: (f, role) => role === 'heavy' ? r(15, -1, 34, 9, STEEL, 4, 2.4) + b(17, 6, 30, 2.6, STEEL_D) : '',
            gear: { ranged: (f) => bow(LOOKS.toad.hand) },
            mount: (f) => mount.yoshi(f)
        };

        // ===== The Iron Legion — full plate and a red crest =====
        LOOKS.legion = {
            hand: STEEL_D,
            legs: () => e(25, 54, 6.4, 4.6, STEEL_D) + e(39, 54, 6.4, 4.6, STEEL_D) + b(16, 56, 16, 3.6, '#4a4f5c') + b(33, 56, 16, 3.6, '#4a4f5c'),
            body: (f) => p('M19 54Q17 33 32 32Q47 33 45 54Q32 58 19 54Z', '#93a1b3') + s('M37 34Q46 37 43.6 53L36 56Q41 44 37 34Z', STEEL_D) +
                c(16, 36, 7.6, STEEL) + c(48, 36, 7.6, STEEL) + d(14, 34, 2.4, '#fff', .8) + p('M25 35H40L38 55H27Z', f, 2.2) + s('M35 36H40L38 54H34Z', dim(f)) +
                ln('M21 46H44', GOLD, 2.2),
            head: () => c(33, 27, 8.6, '#f0c9a0') + p('M27 33Q33 36 40 32Q39 38 33 38Q28 37 27 33Z', '#d8a97c', 1.8) + eyes(37, 27, 2.8, 1.7, 2.4),
            hat: () => p('M23 26Q23 8 33 8Q44 8 44 26Q44 29 40 29L34 29L32 34L29 29Q24 29 23 26Z', STEEL) + s('M33 9Q43 11 43 25L38 28Q42 16 33 9Z', STEEL_D) +
                b(26, 20, 15, 3.2, K) + d(29, 21.6, 1.4, GOLD) + d(36, 21.6, 1.4, GOLD) + p('M33 8Q26 -1 16 4Q24 6 27 13Q30 8 33 8Z', BLOOD, 2.2) +
                p('M23 24L20 20L26 22Z', STEEL_D, 1.6),
            gear: { ranged: (f) => bow(STEEL_D) }
        };

        // ===== Vigilance Crew — airship sailors in tricorns and goggles =====
        LOOKS.crew = {
            hand: '#f6cfa4',
            legs: () => e(25, 54, 6, 4.4, '#27303d') + e(39, 54, 6, 4.4, '#27303d') + b(17, 56, 15, 4.2, '#1b2129') + b(33, 56, 15, 4.2, '#1b2129'),
            body: (f) => p('M19 54Q17 33 32 32Q47 33 45 54Q32 58 19 54Z', f) + s('M37 34Q46 37 43.6 53L36 56Q41 44 37 34Z', dim(f)) +
                p('M27 33L33 40L39 33L37 46H29Z', CREAM, 2) + b(19, 47, 26, 4, '#4a3326') + d(32, 49, 2.2, GOLD) + ln('M22 38L26 52', lit(f, .5), 2) +
                p('M14 34L9 44L18 41Z', '#3b2a22', 2),
            head: () => c(33, 26, 9.6, '#f6cfa4') + eyes(37, 27, 3.2, 1.8, 2.8) + ln('M29 34Q34 36 38 33', K, 1.8),
            hat: (f) => p('M16 21Q20 10 33 9Q47 8 51 15Q51 19 44 19Q34 15 24 22Z', f) + s('M38 9Q48 10 50 15Q51 19 44 19L37 18Q43 13 38 9Z', dim(f)) +
                r(20, 5, 26, 5.4, '#3b2a22', 2.4, 2.2) + c(42, 3, 5.2, '#9fe8ff', 2.2) + d(42.6, 2.4, 1.3, '#fff'),
            gear: { ranged: (f) => rifle('#f6cfa4') },
            riderShift: 12,
            mount: (f) => mount.pod(f)
        };

        // ===== Mages' Guild — hooded robes, only the eyes show =====
        LOOKS.guild = {
            hand: '#cbb8ff',
            legs: (f) => p('M19 59Q17 44 32 43Q47 44 45 59Z', dim(f)) + ln('M26 59V49M38 59V49', dim(f, .5), 2),
            body: (f) => p('M18 56Q15 32 32 30Q49 32 46 56Q32 61 18 56Z', f) + s('M37 32Q47 37 44 55L36 58Q42 45 37 32Z', dim(f)) +
                ln('M32 33V55', GOLD, 2.4) + d(32, 38, 1.8, GOLD) + d(32, 45, 1.8, GOLD) + d(32, 52, 1.8, GOLD) + p('M14 44L9 52L19 51Z', dim(f), 2),
            head: () => p('M23 26Q23 11 33 11Q44 11 44 26Q44 31 33 32Q23 31 23 26Z', '#221a33') + glowEyes(37, 24, '#8ff4ff'),
            hat: (f) => p('M18 30Q15 8 33 4Q27 14 26 31Z', f) + p('M48 30Q51 8 33 4Q39 14 40 31Z', f) + p('M17 9Q33 -3 49 9Q33 4 17 9Z', dim(f)) +
                s('M33 4Q39 14 40 31L44 28Q43 13 33 4Z', dim(f)),
            gear: { ranged: (f) => staff('#cbb8ff', '#b7a7ff'), mage: (f) => staff('#cbb8ff', '#8a4bff'), healer: (f) => staff('#cbb8ff', '#8ff4ff') }
        };

        // ===== Raventree Curse — wraiths that never touch the ground =====
        LOOKS.wraith = {
            hand: '#d8d2e8',
            legs: (f) => p('M24 50Q17 58 22 62Q27 58 29 51ZM36 51Q37 59 43 62Q46 57 43 50Z', dim(f, .05)) + d(32, 58, 11, f, .16) + d(24, 61, 5, f, .3) + d(41, 62, 4, f, .22),
            body: (f) => d(32, 40, 23, f, .18) + p('M21 51Q18 31 32 30Q46 31 46 51Q42 56 39 50Q36 58 32 51Q28 58 25 50Q22 56 21 51Z', f) +
                s('M36 32Q46 37 44 51Q42 56 39 50Q42 42 36 32Z', dim(f)) + ln('M26 35Q24 43 27 49M38 35Q41 43 38 49', lit(f, .5), 2) + d(32, 43, 2.2, '#fff', .4),
            head: () => p('M23 25Q23 10 33 10Q44 10 44 25Q44 31 33 32Q23 31 23 25Z', '#efe9f8') + s('M33 11Q43 13 43 25Q43 30 33 31Q40 20 33 11Z', '#c7bcd8') +
                `<ellipse cx="30" cy="23" rx="2.6" ry="3.6" fill="${K}"/><ellipse cx="39" cy="23" rx="2.6" ry="3.6" fill="${K}"/>` +
                d(30, 23, 1.3, '#8ff4ff') + d(39, 23, 1.3, '#8ff4ff') + ln('M29 29Q34 31 38 28', K, 1.8),
            hat: (f) => p('M19 26Q17 8 33 5Q49 8 47 26Q43 14 33 12Q23 14 19 26Z', dim(f, .1)),
            wings: (f) => wings(f, '#d6dcf2', '#8f9ab5'),
            mount: (f) => mount.skeletal(f)
        };

        // ===== DK Crew — apes: barrel chest, long arms, fists =====
        LOOKS.kong = {
            hand: '#e8c79a',
            legs: (f) => e(26, 53, 7.6, 5, '#7a4a22') + e(40, 53, 7.6, 5, '#7a4a22') + b(16, 56, 18, 4.4, '#4f2f13') + b(33, 56, 18, 4.4, '#4f2f13'),
            body: (f) => p('M14 50Q10 30 32 26Q54 30 50 50Q32 58 14 50Z', '#8a5527') + s('M39 28Q51 34 47 49L34 54Q43 41 39 28Z', '#5e3512') +
                p('M24 32Q32 26 40 32Q42 47 32 50Q22 47 24 32Z', '#e8c79a', 2.2) + p('M29 29L33 36L37 29L35 44H31Z', f, 2) +
                p('M10 32Q2 40 6 56Q10 58 13 54Q9 44 14 36Z', '#8a5527', 2.4) + c(10, 55, 6.6, '#8a5527') + d(8, 53, 2.6, '#e8c79a') +
                p('M54 32Q61 42 58 54Q54 57 51 53Q55 43 50 36Z', '#8a5527', 2.4) + c(54, 54, 6.4, '#8a5527'),
            head: () => c(33, 23, 11, '#8a5527') + p('M27 25Q33 19 41 23Q44 33 35 37Q27 34 27 25Z', '#e8c79a', 2.2) +
                eyes(37, 22, 3.4, 2, 2.6) + `<ellipse cx="33" cy="28" rx="1.4" ry="1.1" fill="${K}"/><ellipse cx="38" cy="28" rx="1.4" ry="1.1" fill="${K}"/>` +
                ln('M30 33Q35 36 40 32', K, 1.9) + p('M22 16Q28 10 34 14Q28 14 25 19Z', '#5e3512', 2),
            hat: (f) => p('M21 14Q30 8 41 11Q47 13 45 17Q33 21 21 19Z', f, 2.2) + d(43, 14, 2.4, GOLD),
            gear: { ranged: (f) => bow('#e8c79a') },
            mount: (f) => mount.boar(f)
        };

        // ===== Kremling Krew — crocodiles with a long snout =====
        LOOKS.kremling = {
            hand: '#7cb342',
            legs: (f) => e(24, 54, 6.6, 4.8, '#7cb342') + e(39, 54, 6.6, 4.8, '#7cb342') + p('M16 54Q9 56 10 60H25Q25 56 22 54Z', '#5f8f30', 2) + p('M34 54Q34 56 37 60H52Q52 56 45 54Z', '#5f8f30', 2),
            body: (f) => p('M19 53Q17 33 32 32Q47 33 45 53Q32 58 19 53Z', f) + s('M37 34Q46 37 43.6 52L36 55Q41 44 37 34Z', dim(f)) +
                p('M27 36Q32 33 37 36L39 53Q32 56 26 53Z', '#e6d3a3', 2.2) + ln('M28 40H37M27 45H38M28 50H37', '#b9a377', 1.8) +
                p('M6 43Q2 39 6 35L16 39Z', '#5f8f30', 2) + ln('M14 52Q20 58 27 52', '#5f8f30', 2.6),
            head: () => c(32, 25, 9.2, '#7cb342') + p('M34 22Q49 20 57 25Q59 30 52 31L34 32Z', '#8fc94f', 2.4) + ln('M39 24H54', '#5f8f30', 2) +
                p('M41 28L43 31L45 28ZM47 28L49 31L51 28Z', '#fff', 1.2) + eyes(32, 20, 3, 1.9, 2.6) + p('M20 15L24 7L30 15Z', '#5f8f30', 2),
            hat: () => r(17, 11, 29, 6, '#4a3326', 2.4, 2.2) + d(33, 14, 3, GOLD) + spike(20, 11, 6, STEEL) + spike(45, 11, 6, STEEL),
            gear: { ranged: (f) => rifle('#7cb342') },
            mount: (f) => mount.reptile(f)
        };

        // ===== Peach Loyalists — royal guard in white and rose =====
        LOOKS.loyalist = {
            hand: CREAM,
            legs: () => e(25, 54, 6, 4.4, CREAM) + e(39, 54, 6, 4.4, CREAM) + b(17, 56, 15, 4, '#c9a227') + b(33, 56, 15, 4, '#c9a227'),
            body: (f) => p('M14 52Q10 32 22 30Q16 42 18 52Z', f, 2.2) + p('M19 54Q17 33 32 32Q47 33 45 54Q32 58 19 54Z', CREAM) +
                s('M37 34Q46 37 43.6 53L36 56Q41 44 37 34Z', '#dcd3c0') + p('M26 33H39L37 50H28Z', f, 2.2) + c(17, 36, 6.6, CREAM) + c(48, 36, 6.6, CREAM) +
                ln('M22 46H43', GOLD, 2.2) + d(32, 39, 2.4, GOLD),
            head: () => c(33, 26, 9.6, '#f8d9b8') + eyes(37, 27, 3.2, 1.8, 2.8) + ln('M30 33Q34 35 38 32', K, 1.8),
            hat: () => p('M23 25Q23 10 33 10Q44 10 44 25Q38 28 33 28Q28 28 23 25Z', CREAM) + s('M33 11Q43 13 43 24L37 27Q41 16 33 11Z', '#dcd3c0') +
                b(24, 20, 18, 2.6, GOLD) + crown(33, 10, 16, GOLD),
            gear: { ranged: (f) => bow(CREAM), mage: (f) => staff(CREAM, '#ffd56b') },
            mount: (f) => mount.horse(f)
        };

        // ===== Fawful's Forces — boxy machines with one visor =====
        LOOKS.robot = {
            hand: STEEL_D,
            legs: () => e(24, 54, 6.4, 4.6, '#5e6a79') + e(40, 54, 6.4, 4.6, '#5e6a79') + r(15, 55, 16, 5, '#3b4551', 2, 2.2) + r(32, 55, 16, 5, '#3b4551', 2, 2.2) + ln('M22 49V53M44 49V53', STEEL_D, 2),
            body: (f) => r(18, 31, 28, 24, '#8d99a8', 4, 2.6) + b(21, 34, 9, 7, '#5e6a79') + b(34, 34, 9, 7, '#5e6a79') +
                p('M28 31H38L36 41H30Z', f, 2.2) + ln('M22 44H42', '#5e6a79', 2) + d(22, 38, 1.4, GOLD) + d(42, 38, 1.4, GOLD) + d(32, 49, 3, f) + b(26, 50, 12, 2.4, '#3b4551') +
                r(9, 34, 9, 14, '#6d7a8d', 2, 2.2) + r(46, 34, 9, 14, '#6d7a8d', 2, 2.2),
            head: () => r(23, 11, 20, 18, '#a6b2c0', 5, 2.6) + b(26, 17, 15, 6, '#1f2a36') + d(34, 20, 2.4, '#ff5a3c') + d(29, 20, 1.6, '#8ff4ff') +
                ln('M33 11V5', STEEL_D, 2.4) + c(33, 3.6, 3, '#ff5a3c') + d(32, 2.6, 1.2, '#fff'),
            hat: (f, role) => role === 'heavy' ? r(20, 7, 26, 5, STEEL_D, 2, 2.2) : '',
            gear: { ranged: (f) => rifle(STEEL_D), mage: (f) => staff(STEEL_D, '#8ff4ff') },
            riderShift: 12,
            mount: (f) => mount.pod(f)
        };

        // ===== Koopa Troop — turtles with a shell on their back =====
        LOOKS.koopa = {
            hand: '#f2cf5c',
            legs: (f) => e(24, 54, 6.4, 4.6, '#f2cf5c') + e(40, 54, 6.4, 4.6, '#f2cf5c') + p('M14 53Q8 55 9 60H24Q24 55 21 53Z', '#e0a92a', 2.2) + p('M36 53Q36 55 38 60H54Q54 55 47 53Z', '#e0a92a', 2.2),
            body: (f) => p('M2 46Q0 33 13 32Q21 32 23 43Q21 55 12 55Q2 55 2 46Z', '#2f8f4e') + s('M4 48Q8 55 17 54Q9 53 4 48Z', '#1f6b39') +
                ln('M6 36Q14 34 19 42M6 43Q14 41 18 48', '#73c98a', 2.4) + p('M18 53Q20 33 38 32Q52 33 50 46Q48 56 36 56Q22 56 18 53Z', f) +
                s('M40 33Q52 37 50 47L42 54Q47 43 40 33Z', dim(f)) + p('M26 36Q34 33 43 36Q44 50 34 52Q26 49 26 36Z', '#f6e3a2', 2.2),
            head: () => c(45, 23, 9, '#f2cf5c') + p('M50 21Q60 19 62 24Q60 29 51 28Z', '#e8b93c', 2.2) + eyes(46, 20, 2.8, 1.8, 2.6) + d(58, 23, 1.2, K),
            hat: (f) => p('M36 16Q38 7 48 7Q56 7 57 15Q48 19 36 16Z', f, 2.2) + b(38, 13, 18, 2.4, GOLD) + d(56, 11, 2, GOLD),
            gear: { ranged: (f) => bow('#f2cf5c') },
            mount: (f) => mount.reptile(f)
        };

        // ===== Dragons — scaled, horned, tailed =====
        LOOKS.dragon = {
            hand: '#c8462f',
            legs: (f) => e(24, 53, 7, 5, '#b23a2e') + e(40, 53, 7, 5, '#b23a2e') + p('M13 53L7 60H24L23 52Z', '#8f2b22', 2.2) + p('M36 52L38 60H55L46 53Z', '#8f2b22', 2.2) +
                p('M50 51Q62 47 64 37Q60 47 52 55Z', '#8f2b22', 2),
            body: (f) => p('M18 53Q16 31 32 30Q48 31 46 53Q32 58 18 53Z', '#c8462f') + s('M37 32Q47 36 44 52L36 55Q42 43 37 32Z', '#8f2b22') +
                p('M26 34Q32 31 38 34Q40 48 32 50Q24 48 26 34Z', '#e8c98a', 2.2) + ln('M27 38H37M26 43H38M27 48H36', '#c2a06a', 1.7) +
                spike(20, 33, 7, CREAM) + spike(44, 33, 7, CREAM) + p('M13 46L6 52L16 51Z', '#8f2b22', 2),
            head: () => p('M22 25Q22 7 34 7Q46 7 46 23Q46 29 40 30L26 30Q22 28 22 25Z', '#c8462f') +
                p('M40 19L56 21L58 26L42 28Z', '#d95b39', 2.2) + ln('M45 23H55', '#8f2b22', 1.8) + p('M48 25L50 28L52 25Z', '#fff', 1.2) +
                eyes(37, 17, 3, 1.9, 2.6) + p('M28 7L30 -1L36 6Z', CREAM, 2) + p('M40 7L46 0L46 8Z', CREAM, 2),
            hat: (f) => p('M24 11Q32 5 42 8Q46 10 44 14Q34 18 24 15Z', dim(f), 2.2),
            wings: (f) => wings(f, '#e2795c', '#8f2b22'),
            gear: { ranged: (f) => staff('#c8462f', '#ff9f1c') }
        };

        // ===== Rakasha Clans — striped catfolk =====
        LOOKS.rakasha = {
            hand: '#f2a33c',
            legs: (f) => e(24, 53, 6.6, 4.8, '#f2a33c') + e(40, 53, 6.6, 4.8, '#f2a33c') + p('M14 54L10 60H25L24 53Z', '#d4821f', 2.2) + p('M36 53L40 60H55L46 54Z', '#d4821f', 2.2) +
                p('M50 51Q62 47 63 35Q59 47 50 56Z', '#d4821f', 2),
            body: (f) => p('M19 53Q17 32 32 31Q47 32 45 53Q32 58 19 53Z', '#f2a33c') + s('M37 33Q46 37 43.4 52L36 55Q41 43 37 33Z', '#d4821f') +
                ln('M24 35L22 43M31 33L30 42M39 34L40 43M45 37L45 45', '#8a5a18', 3) + p('M25 34Q32 30 39 34Q41 47 32 49Q23 47 25 34Z', '#fdf0d5', 2.2) + d(32, 39, 2.6, '#c2554c'),
            head: () => c(33, 23, 10, '#f2a33c') + p('M27 24Q33 19 41 23Q43 31 35 34Q28 31 27 24Z', '#fdf0d5', 2.2) +
                ln('M22 15L26 20M28 12L30 18M40 13L40 19M46 17L43 21', '#8a5a18', 3) + eyes(37, 22, 3.2, 1.9, 2.6) +
                `<path d="M31 28L33 31L35 28Z" fill="${K}"/><path d="M37 28L39 31L41 28Z" fill="${K}"/>` + ln('M29 32Q34 35 39 31', K, 1.8) + p('M24 14L20 5L29 11Z', '#f2a33c', 2) + p('M40 11L48 5L46 15Z', '#f2a33c', 2),
            hat: (f) => ln('M19 14Q33 7 48 13', f, 3.4) + d(46, 12, 2.6, GOLD),
            gear: { ranged: (f) => bow('#f2a33c') },
            mount: (f) => mount.tiger(f)
        };

        // ---------- role assembly ----------
        // The species is constant; the role changes the kit. Cavalry rides,
        // fliers grow wings, siege works an engine.
        const GEAR = {
            infantry: (f, L) => sword(L.hand) + shield(f),
            ranged: (f, L) => bow(L.hand),
            heavy: (f, L) => shield(f, 'tower') + hammer(L.hand),
            healer: (f, L) => medkit(L.hand),
            mage: (f, L) => staff(L.hand),
            scout: (f, L) => dagger(L.hand),
            siege: (f) => engine(f),
            amphibious: (f, L) => spear(L.hand) + splash(),
            marine: (f, L) => rifle(L.hand),
            swimming: (f, L) => trident(L.hand) + splash(),
            flying: (f, L) => sword(L.hand, 22) + shield(f)
        };
        const RIDER = { cavalry: true };
        const kitFor = (look, role) => (look.gear && look.gear[role]) || GEAR[role] || GEAR.infantry;
        const torso = (look, f, role) => look.legs(f, role) + look.body(f, role) + look.head(f, role) + (look.hat ? look.hat(f, role) : '');

        const figure = (look, role, f) => {
            if (RIDER[role]) {
                const seat = look.riderShift || 0;   // hover pods carry the rider further back
                // The rider is drawn first and the mount is laid over the legs, so
                // the body rises out of the saddle instead of standing on top of it.
                return g(`translate(${-2 + seat} -5) scale(.66)`, torso(look, f, 'infantry')) + (look.mount || mount.horse)(f) +
                    rod(`M${31 + seat} 25L${62 + seat / 2} 5`, WOOD, 2.6) + p(`M${58 + seat / 2} 1L${66 + seat / 2} -2L${63 + seat / 2} 7Z`, STEEL, 2) + hand(31 + seat, 26, look.hand);
            }
            if (role === 'siege') return torso(look, f, role) + engine(f);
            if (role === 'flying') return (look.wings || wings)(f) + torso(look, f, role) + kitFor(look, role)(f, look);
            return torso(look, f, role) + kitFor(look, role)(f, look);
        };

        // ---------- export: `look:role` ----------
        const ROLES = ['infantry', 'ranged', 'cavalry', 'heavy', 'healer', 'mage', 'scout', 'flying', 'siege', 'amphibious', 'marine', 'swimming'];
        const out = {};
        Object.keys(LOOKS).forEach(id => {
            const set = {};
            ROLES.forEach(role => { set[role] = f => figure(LOOKS[id], role, f); });
            out[id] = set;
        });
        return out;
    };
});
