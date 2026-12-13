/* 全站公共脚本，和 style.css 一样被所有页面共用。
   数据（data.js 导出的快照）、登录状态、待取清单、订单都在这里，
   导航栏和页脚也由它统一注入，页面只管调 App.xxx。 */

(function () {
    'use strict';

    /* ========================================================================
       一、数据源
       ========================================================================
       data.js 会先于本文件加载，它定义 window.SHOP_DATA。
       这里做一次兜底：万一 data.js 没加载成功，页面也不会因为 undefined 崩掉，
       而是显示空列表 + 一句提示，比整页白屏好排查。
       ===================================================================== */
    var DB = window.SHOP_DATA || null;

    if (!DB) {
        console.error('[app] 没有找到 window.SHOP_DATA，请检查 assets/js/data.js 是否在 app.js 之前引入');
    }

    DB = DB || { meta: {}, categories: [], services: [], addons: [], orders: [], stats: {}, accounts: [] };
    DB.addons = DB.addons || [];
    DB.stats = DB.stats || {};

    /* 站点配置：从 config.js 读，缺省值在这里兜底。
       showAdminEntry 采用"显式 true 才显示"的写法 —— 万一某个页面漏引
       config.js，宁可少显示一个入口，也不要把后台暴露出去。 */
    var CFG = window.SITE_CONFIG || {};
    CFG.siteName = CFG.siteName || '校园快递代取';
    CFG.siteShort = CFG.siteShort || '校园代取';
    CFG.siteNameEn = CFG.siteNameEn || 'Campus Express';
    CFG.siteUrl = CFG.siteUrl || '';
    CFG.showAdminEntry = CFG.showAdminEntry === true;
    CFG.adminEntry = CFG.adminEntry || 'admin.html';
    CFG.contact = CFG.contact || {};
    CFG.course = CFG.course || {};

    /* 当前对外地址：config 填了就用它，否则取浏览器地址。
       本地双击打开（file://）没有域名可显示，返回空串，
       调用方会把这行藏起来，免得把电脑里的文件路径当成网址露出去。 */
    function siteUrl() {
        if (CFG.siteUrl) return CFG.siteUrl;
        if (location.protocol === 'file:') return '';
        var u = location.href.split('?')[0].split('#')[0];
        return u.replace(/[^/]*$/, '');
    }

    /* 演示口令：静态站没有后端，登录只能在前端比对。
       真实系统的密码是 BCrypt 密文存在数据库里，这里只做形式上的校验。 */
    var DEMO_PASSWORD = 'Campus@2026';

    /* localStorage 的键名统一加前缀，避免和同域名下别的页面冲突 */
    var KEY = {
        user: 'campus_shop_user',
        cart: 'campus_shop_cart',
        orders: 'campus_shop_orders'
    };

    /* ========================================================================
       二、工具
       ===================================================================== */

    /* ------------------------------------------------------------------------
       存储适配器：三层降级
       ------------------------------------------------------------------------
       为什么不能只用 localStorage：
         a) 浏览器隐私/无痕模式下它可能直接抛 SecurityError；
         b) 页面被塞进带 sandbox 策略的 iframe（IDE 内置预览、某些演示器）里时，
            整个 localStorage 访问都会抛异常。
       一旦这种情况发生，只打一条 console.warn 是不够的 —— 最典型的后果是：
       登录页面看起来成功了，跳到 member.html 却读不到会话，被 requireLogin
       立刻踢回登录页，用户看到的现象就是"登录完不跳转"。

       所以按这个顺序取数据：
         1) localStorage   —— 正常浏览器，能长期保存
         2) window.name    —— 同一个标签页内跨页面导航不丢失，file:// 和沙箱 iframe
                              都不限制它，正好当降级通道
         3) 内存对象        —— 最后兜底，只保证当前页面内可用
       ---------------------------------------------------------------------- */
    var STORE_PROBE = '__shop_probe__';

    function lsUsable() {
        try {
            localStorage.setItem(STORE_PROBE, '1');
            var ok = localStorage.getItem(STORE_PROBE) === '1';
            localStorage.removeItem(STORE_PROBE);
            return ok;
        } catch (e) {
            return false;
        }
    }

    var LS_OK = lsUsable();
    var memoryStore = {};
    var WN_PREFIX = 'SHOP:';   /* 加前缀，避免覆盖宿主环境自己的 window.name */

    function wnRead() {
        try {
            var n = window.name;
            if (n && n.indexOf(WN_PREFIX) === 0) {
                return JSON.parse(n.slice(WN_PREFIX.length)) || {};
            }
        } catch (e) { /* 内容被别的程序改坏，当空处理 */ }
        return {};
    }

    function wnWrite(obj) {
        try {
            window.name = WN_PREFIX + JSON.stringify(obj);
        } catch (e) { /* 极少数环境禁止改 name，忽略 */ }
    }

    var store = {
        get: function (key, def) {
            if (LS_OK) {
                try {
                    var raw = localStorage.getItem(key);
                    if (raw !== null) return JSON.parse(raw);
                } catch (e) { /* 值被写坏，继续走降级通道 */ }
            }
            var wn = wnRead();
            if (Object.prototype.hasOwnProperty.call(wn, key)) return wn[key];
            if (Object.prototype.hasOwnProperty.call(memoryStore, key)) return memoryStore[key];
            return def;
        },

        set: function (key, val) {
            /* 内存和 window.name 都写一份：即使 localStorage 写了但没真正落盘，
               下一页仍能从 window.name 读回来 */
            memoryStore[key] = val;
            if (LS_OK) {
                try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 配额满等 */ }
            }
            var wn = wnRead();
            wn[key] = val;
            wnWrite(wn);
        },

        remove: function (key) {
            delete memoryStore[key];
            if (LS_OK) { try { localStorage.removeItem(key); } catch (e) { /* 忽略 */ } }
            var wn = wnRead();
            delete wn[key];
            wnWrite(wn);
        }
    };

    /* ========================================================================
       服务目录
       ------------------------------------------------------------------------
       后台里"上架 / 下架"改的是本地存储里的一份状态表，键是商品编码
       （S001 这种，重新导出 data.js 也不会变）。启动时把这份状态覆盖回
       内存快照，列表页、详情页、下单页读到的就是同一个结果，
       不用每个页面各写一遍过滤逻辑。

       接后端时只需改 setStatus 一处：把写本地存储换成
       PUT /api/products/{id}/status，其余调用方不动。
       ===================================================================== */
    var Catalog = {
        KEY: 'campus_shop_p_status',

        changes: function () {
            return store.get(Catalog.KEY, {}) || {};
        },

        /* 记下导出时的原始状态，方便"恢复默认" */
        init: function () {
            var all = (DB.services || []).concat(DB.addons || []);
            all.forEach(function (p) { p._originStatus = p.status; });

            var saved = Catalog.changes();
            Object.keys(saved).forEach(function (code) {
                all.forEach(function (p) {
                    if (p.productCode === code) p.status = saved[code];
                });
            });
        },

        all: function () {
            return DB.services || [];
        },

        onSale: function () {
            return Catalog.all().filter(function (p) { return p.status === 'ON_SALE'; });
        },

        find: function (id) {
            return Catalog.all().filter(function (p) { return p.id === Number(id); })[0] || null;
        },

        setStatus: function (id, status) {
            var p = Catalog.find(id);
            if (!p) return { ok: false, msg: '没有找到这个服务' };
            if (status !== 'ON_SALE' && status !== 'OFF_SALE') {
                return { ok: false, msg: '状态只能是上架或下架' };
            }

            var saved = Catalog.changes();
            saved[p.productCode] = status;
            store.set(Catalog.KEY, saved);
            p.status = status;
            return { ok: true, product: p };
        },

        reset: function () {
            store.remove(Catalog.KEY);
            (DB.services || []).concat(DB.addons || []).forEach(function (p) {
                if (p._originStatus) p.status = p._originStatus;
            });
        },

        /* 改动过的条数，后台首页用来提示"有 N 项本地改动" */
        changedCount: function () {
            return Object.keys(Catalog.changes()).length;
        }
    };

    Catalog.init();

    function $(sel, root) {
        return (root || document).querySelector(sel);
    }

    function $$(sel, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    }

    /* 金额：统一两位小数。所有价格字段都过一个函数，
       避免出现"2"和"2.00"混排，表格里对不齐 */
    function money(n) {
        var v = Number(n || 0);
        return v.toFixed(2);
    }

    /* HTML 转义：任何来自数据源的文本插进 innerHTML 前都要过这一层。
       本地数据虽然可信，但养成习惯 —— 真实项目里这就是 XSS 防线。 */
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* 读 URL 参数：?id=3 → '3' */
    function qs(name) {
        return new URLSearchParams(location.search).get(name);
    }

    /* 时间格式化：把后端的 2026-12-13T08:40:01 变成 2026-12-13 08:40 */
    function fmtTime(v) {
        if (!v) return '—';
        var s = String(v).replace('T', ' ');
        return s.length >= 16 ? s.slice(0, 16) : s;
    }

    function fmtDate(v) {
        return fmtTime(v).slice(0, 10);
    }

    /* 手机号校验：返回 { ok, msg, clean }，三处下单入口共用一份判断。
       硬规则只有三条：11 位、全数字、以 1 开头。
       刻意不卡号段（13x~19x）——真实号段表年年在变，而校验的目的
       是"能联系上这个人"，不是替运营商做合规；更重要的是一串合格
       号码被拦下时，用户只会认为程序坏了。 */
    function validPhone(raw) {
        var s = String(raw == null ? '' : raw).replace(/\D/g, '');
        // 粘贴时带了国际区号（+86 138...）：这才是 13 位里最常见的一种，
        // 直接拦掉太冤，剥掉前缀就是标准号码
        if (/^861\d{10}$/.test(s)) s = s.slice(2);
        if (!s) return { ok: false, msg: '请填写联系电话', clean: s };
        if (s.length < 11) return { ok: false, msg: '手机号还差 ' + (11 - s.length) + ' 位（共 11 位）', clean: s };
        if (s.length > 11) return { ok: false, msg: '手机号是 11 位，多了 ' + (s.length - 11) + ' 位', clean: s };
        if (s.charAt(0) !== '1') return { ok: false, msg: '手机号要以 1 开头', clean: s };
        return { ok: true, msg: '', clean: s };
    }

    /* 给手机号输入框挂"只留数字、最多 11 位"的清洗。
       注意页面里不要再用 maxlength="11"：粘贴 "138 0013 8000" 时
       maxlength 会先把带空格的原串截成 "138 0013 80"，再剔空格只剩 10 位，
       用户明明看着输了 11 位却报错 —— 这类坑只能靠"先清洗再截断"避开。 */
    function phoneInput(el) {
        if (!el) return;
        el.addEventListener('input', function () {
            var raw = this.value;
            var clean = raw.replace(/\D/g, '').slice(0, 11);
            if (clean !== raw) {
                var pos = Math.min(this.selectionStart || clean.length, clean.length);
                this.value = clean;
                try { this.setSelectionRange(pos, pos); } catch (e) { /* 老浏览器忽略 */ }
            }
        });
    }

    /* 把错误提示挂在输入框下面（红框 + 红字），改一下输入就撤掉。
       字段类错误用它，比居中 toast 友好：toast 正好压在输入框上，
       用户既看不见提示也看不见自己输了几位。 */
    function fieldErr(el, msg) {
        if (!el) return;
        var box = (el.closest && el.closest('.field')) || el.parentNode;
        if (!box) return;

        var tip = box.querySelector('.field__err');
        if (!tip) {
            tip = document.createElement('div');
            tip.className = 'field__err';
            box.appendChild(tip);
        }
        tip.textContent = msg;
        el.classList.add('is-err');
        try { el.focus(); } catch (e) { /* 忽略 */ }

        var clear = function () {
            tip.remove();
            el.classList.remove('is-err');
            el.removeEventListener('input', clear);
        };
        el.addEventListener('input', clear);
    }

    /* 简单防抖：搜索框输入时不要每敲一个字就重渲染 */
    function debounce(fn, wait) {
        var t = null;
        return function () {
            var args = arguments, self = this;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(self, args); }, wait || 260);
        };
    }

    /* ========================================================================
       三、图标
       ========================================================================
       全部内联 SVG，不引字体图标库：一个 24x24 的 stroke 图标几十字节，
       换掉一整个 iconfont 依赖，还能在断网时正常显示。
       ===================================================================== */
    var ICONS = {
        box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
        shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
        cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 12h11.2l2.4-8H6"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
        chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
        arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
        check: '<path d="M20 6L9 17l-5-5"/>',
        x: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
        menu: '<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>',
        home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
        pin: '<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
        truck: '<rect x="1" y="6" width="13" height="10" rx="1.5"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.5"/>',
        warn: '<path d="M12 3l9 17H3L12 3z"/><path d="M12 9v5"/><path d="M12 17v.5"/>',
        edit: '<path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M14 6l4 4"/>',
        filterTag: '<path d="M3 5h18"/><path d="M6 12h12"/><path d="M10 19h4"/>'
    };

    function icon(name) {
        var path = ICONS[name] || ICONS.info;
        /* 必须写死 width/height：SVG 不写尺寸时浏览器会按 300×150 的默认替换元素尺寸渲染，
           图标会撑满整个容器。CSS 里对该图标有专门尺寸规则时，CSS 会覆盖这两个属性。
           例如 .btn svg { width: 17px } 就比 width="18" 优先。 */
        return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            path + '</svg>';
    }

    /* ========================================================================
       四、登录态
       ========================================================================
       静态站没有服务端会话，登录成功的标志就是 localStorage 里有这个用户对象。
       刷新页面还在，关掉浏览器也还在，直到点"退出登录"。
       ===================================================================== */
    var Auth = {
        user: function () {
            return store.get(KEY.user, null);
        },

        isLogin: function () {
            return !!Auth.user();
        },

        isAdmin: function () {
            var u = Auth.user();
            return !!u && (u.roleCode === 'SUPER_ADMIN' || u.roleCode === 'ADMIN');
        },

        /** 返回 { ok, msg }，页面据此提示 */
        login: function (username, password) {
            var acc = (DB.accounts || []).filter(function (a) {
                return a.username === username;
            })[0];

            if (!acc) {
                return { ok: false, msg: '账号不存在，请检查拼写' };
            }
            if (password !== DEMO_PASSWORD) {
                return { ok: false, msg: '密码不正确（演示口令见登录页提示）' };
            }
            store.set(KEY.user, acc);
            return { ok: true, user: acc };
        },

        logout: function () {
            store.remove(KEY.user);
        },

        /** 需要登录的页面开头调一下：没登录就跳登录页，并记住回来地址 */
        requireLogin: function () {
            if (!Auth.isLogin()) {
                var back = location.pathname.split('/').pop() + location.search;
                location.href = 'login.html?redirect=' + encodeURIComponent(back);
                return false;
            }
            return true;
        },

        /** 管理页入口判断：不满足条件时交给页面画提示，不自动跳转。
            （自动跳转在部分内嵌预览里会被拦，用户只看到一个空白页，反而更糊涂。）
            onDeny 会收到 'guest'（没登录）或 'role'（登录了但不是管理账号）。 */
        requireAdmin: function (onDeny) {
            if (Auth.isAdmin()) return true;
            if (onDeny) onDeny(Auth.isLogin() ? 'role' : 'guest');
            return false;
        }
    };

    /* ========================================================================
       五、待取清单（购物车）
       ========================================================================
       存成一个数组，每项是一个"待下单的服务"：
         { productId, productName, price, unit, qty, station, pickupCode }
       同一服务 + 同一驿站 + 同一取件码算同一项，数量累加。
       ===================================================================== */
    var Cart = {
        all: function () {
            return store.get(KEY.cart, []);
        },

        count: function () {
            return Cart.all().reduce(function (n, it) { return n + Number(it.qty || 0); }, 0);
        },

        total: function () {
            return Cart.all().reduce(function (n, it) { return n + Number(it.price || 0) * Number(it.qty || 0); }, 0);
        },

        add: function (svc, qty, extra) {
            var list = Cart.all();
            extra = extra || {};
            var key = svc.id + '|' + (extra.station || '') + '|' + (extra.pickupCode || '');
            var hit = null;
            for (var i = 0; i < list.length; i++) {
                if (list[i].key === key) { hit = list[i]; break; }
            }
            if (hit) {
                hit.qty += qty;
            } else {
                list.push({
                    key: key,
                    productId: svc.id,
                    productName: svc.productName,
                    price: svc.price,
                    unit: svc.unit,
                    qty: qty,
                    station: extra.station || '',
                    pickupCode: extra.pickupCode || '',
                    expressCompany: extra.expressCompany || ''
                });
            }
            store.set(KEY.cart, list);
        },

        setQty: function (key, qty) {
            var list = Cart.all();
            list.forEach(function (it) {
                if (it.key === key) { it.qty = Math.max(1, Math.min(99, qty)); }
            });
            store.set(KEY.cart, list);
        },

        remove: function (key) {
            store.set(KEY.cart, Cart.all().filter(function (it) { return it.key !== key; }));
        },

        clear: function () {
            store.remove(KEY.cart);
        }
    };

    /* ========================================================================
       六、悬浮购物车
       ========================================================================
       两个职责：
         1) 右下角固定一个球，显示待取清单里现在有几份；
         2) 点开是迷你清单，能直接看合计、直接去结算，不用先跳页面。
       为什么加购用"事件委托"绑在 document 上：
       服务卡片每次筛选 / 翻页都会整片重建，逐个绑按钮会在重建后失效，
       绑在 document 上则永远有效——这是列表页做交互的标准写法。
       ===================================================================== */
    var CartBall = {
        mount: function () {
            if ($('#cartBall')) return;

            document.body.insertAdjacentHTML('beforeend',
                '<div class="cart-ball" id="cartBall">' +
                '<div class="cart-ball__panel" id="cartBallPanel" hidden></div>' +
                '<button class="cart-ball__btn" id="cartBallBtn" type="button" ' +
                'aria-label="打开待取清单" aria-expanded="false">' + icon('cart') +
                '<span class="cart-ball__count" id="cartBallCount"></span></button>' +
                '</div>');

            $('#cartBallBtn').addEventListener('click', function (e) {
                e.stopPropagation();
                CartBall.toggle();
            });

            /* 点面板以外的地方收起 */
            document.addEventListener('click', function (e) {
                var ball = $('#cartBall');
                if (ball && !ball.contains(e.target)) CartBall.close();
            });

            /* Esc 收起，键盘用户也能退出面板 */
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') CartBall.close();
            });

            CartBall.refresh();
        },

        isOpen: function () {
            var p = $('#cartBallPanel');
            return !!p && !p.hidden;
        },

        toggle: function () {
            if (CartBall.isOpen()) CartBall.close();
            else CartBall.open();
        },

        open: function () {
            var p = $('#cartBallPanel');
            if (!p) return;
            CartBall.renderPanel();
            p.hidden = false;
            var btn = $('#cartBallBtn');
            if (btn) btn.setAttribute('aria-expanded', 'true');
        },

        close: function () {
            var p = $('#cartBallPanel');
            if (!p) return;
            p.hidden = true;
            var btn = $('#cartBallBtn');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        },

        /** 数量变了就调一下：球上的角标、导航角标、展开中的面板一起刷 */
        refresh: function () {
            var n = Cart.count();
            var badge = $('#cartBallCount');
            if (badge) badge.textContent = n > 0 ? String(n) : '';
            Layout.syncCartBadge();
            if (CartBall.isOpen()) CartBall.renderPanel();
        },

        renderPanel: function () {
            var p = $('#cartBallPanel');
            if (!p) return;
            var list = Cart.all();

            if (!list.length) {
                p.innerHTML = '<div class="cart-ball__empty">' +
                    '<div>待取清单还是空的</div>' +
                    '<a class="btn btn--ghost btn--sm" href="services.html">去挑一个服务</a>' +
                    '</div>';
                return;
            }

            var rows = list.map(function (it) {
                return '<div class="cart-ball__item">' +
                    '<div class="cart-ball__name">' + esc(it.productName) +
                    '<span class="cart-ball__qty">× ' + it.qty + ' · ¥' + money(it.price) +
                    '/' + esc(it.unit || '件') + '</span>' +
                    '</div>' +
                    '<b class="cart-ball__sum">¥' + money(it.price * it.qty) + '</b>' +
                    '</div>';
            }).join('');

            p.innerHTML =
                '<div class="cart-ball__head">待取清单 · ' + Cart.count() + ' 份</div>' +
                rows +
                '<div class="cart-ball__foot">' +
                '<span class="text-sm text-muted">合计 ' +
                '<b class="cart-ball__total">¥' + money(Cart.total()) + '</b></span>' +
                '<a class="btn btn--primary btn--sm" href="cart.html">去结算</a>' +
                '</div>';
        }
    };

    /* ---------- 卡片上的快捷加购：事件委托 ---------- */
    document.addEventListener('click', function (e) {
        var el = e.target;
        var btn = (el && el.closest) ? el.closest('[data-add]') : null;
        if (!btn) return;

        /* 卡片本身是个链接，这两句是拦住"顺手把详情页也打开了" */
        e.preventDefault();
        e.stopPropagation();

        var id = Number(btn.getAttribute('data-add'));
        var svc = null;
        for (var i = 0; i < DB.services.length; i++) {
            if (DB.services[i].id === id) { svc = DB.services[i]; break; }
        }
        if (!svc) return;

        Cart.add(svc, 1);
        CartBall.refresh();
        UI.toast('已加入待取清单：' + svc.productName, 'ok');

        btn.classList.add('is-added');
        setTimeout(function () { btn.classList.remove('is-added'); }, 600);
    });

    /* 键盘用户：焦点在加购按钮上时，回车 / 空格等价于点击 */
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var el = e.target;
        var btn = (el && el.closest) ? el.closest('[data-add]') : null;
        if (!btn) return;
        e.preventDefault();
        btn.click();
    });

    /* ========================================================================
       六、订单（本地模拟）
       ========================================================================
       这里的订单和 data.js 里的 800 条历史订单是两回事：
         - data.js 的订单：从数据库导出的"已经发生的历史"，只读
         - 这里的订单：用户本次演示下的单，存 localStorage，可以支付 / 取消
       两者在"我的订单"页面合并显示，靠 id 前缀区分（L 开头是本地单）。
       ===================================================================== */
    var Order = {
        local: function () {
            return store.get(KEY.orders, []);
        },

        save: function (list) {
            store.set(KEY.orders, list);
        },

        /** 当前用户能看到的订单：历史数据按收货人姓名匹配，本地单按账号匹配 */
        mine: function () {
            var u = Auth.user();
            if (!u) return [];

            var local = Order.local().filter(function (o) { return o.owner === u.username; });

            var history = (DB.orders || []).filter(function (o) {
                return o.custName === u.realName;
            }).map(function (o) {
                /* 统一字段结构，让页面只处理一种形状 */
                return {
                    id: o.id,
                    orderNo: o.orderNo,
                    status: o.status,
                    statusText: o.statusText,
                    totalAmount: o.totalAmount,
                    firstProductName: o.firstProductName,
                    itemCount: o.itemCount,
                    createTime: o.createTime,
                    payTime: o.payTime,
                    shipTime: o.shipTime,
                    finishTime: o.finishTime,
                    cancelTime: o.cancelTime,
                    stationName: o.stationName,
                    expressCompany: o.expressCompany,
                    pickupCode: o.pickupCode,
                    receiverAddress: o.receiverAddress,
                    expectTime: o.expectTime,
                    remark: o.remark,
                    local: false
                };
            });

            return local.concat(history).sort(function (a, b) {
                return String(b.createTime).localeCompare(String(a.createTime));
            });
        },

        get: function (orderNo) {
            var all = Order.mine();
            for (var i = 0; i < all.length; i++) {
                if (String(all[i].orderNo) === String(orderNo)) return all[i];
            }
            return null;
        },

        /** 下单：把清单里选中的项转成一张订单 */
        create: function (payload) {
            var u = Auth.user();
            if (!u) return null;

            var now = new Date();
            var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
            var stamp = '' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate());
            var rand = String(Math.floor(Math.random() * 9000) + 1000);

            var order = {
                id: 'L' + now.getTime(),
                orderNo: 'DK' + stamp + rand,
                owner: u.username,
                status: 'PENDING_PAY',
                statusText: '待支付',
                totalAmount: payload.totalAmount,
                firstProductName: payload.items[0] ? payload.items[0].productName : '代取服务',
                itemCount: payload.items.length,
                items: payload.items,
                createTime: now.toISOString().slice(0, 19),
                payTime: null,
                shipTime: null,
                finishTime: null,
                cancelTime: null,
                stationName: payload.stationName,
                expressCompany: payload.expressCompany,
                pickupCode: payload.pickupCode,
                receiverName: u.realName,
                receiverPhone: payload.phone || '',
                receiverAddress: payload.address || '',
                expectTime: payload.expectTime || '',
                remark: payload.remark || '',
                upstairsFloor: payload.upstairsFloor || 0,
                local: true
            };

            var list = Order.local();
            list.unshift(order);
            Order.save(list);
            return order;
        },

        /** 状态流转：只允许合法路径，和真实系统的状态机一致 */
        transition: function (orderNo, next) {
            var list = Order.local();
            var ALLOW = {
                pay: { from: ['PENDING_PAY'], to: 'PENDING_SHIP', text: '待接单', timeField: 'payTime' },
                ship: { from: ['PENDING_SHIP'], to: 'SHIPPED', text: '代取中', timeField: 'shipTime' },
                finish: { from: ['SHIPPED'], to: 'FINISHED', text: '已完成', timeField: 'finishTime' },
                cancel: { from: ['PENDING_PAY', 'PENDING_SHIP'], to: 'CANCELLED', text: '已取消', timeField: 'cancelTime' }
            };
            var rule = ALLOW[next];
            if (!rule) return { ok: false, msg: '未知操作' };

            for (var i = 0; i < list.length; i++) {
                if (String(list[i].orderNo) !== String(orderNo)) continue;

                if (rule.from.indexOf(list[i].status) < 0) {
                    return { ok: false, msg: '当前状态为「' + list[i].statusText + '」，不能执行该操作' };
                }
                list[i].status = rule.to;
                list[i].statusText = rule.text;
                list[i][rule.timeField] = new Date().toISOString().slice(0, 19);
                Order.save(list);
                return { ok: true, order: list[i] };
            }
            return { ok: false, msg: '只能操作本次演示下的订单' };
        }
    };

    /* ========================================================================
       七、界面片段
       ===================================================================== */
    var UI = {
        /** 订单状态徽章：颜色由 CSS 的 .badge--STATUS 决定，这里只负责结构 */
        statusBadge: function (status, text) {
            return '<span class="badge badge--' + esc(status) + '"><i class="dot"></i>' +
                esc(text || status) + '</span>';
        },

        /** 轻提示，2.4 秒自动消失 */
        toast: function (msg, type) {
            var host = $('.toast-host');
            if (!host) {
                host = document.createElement('div');
                host.className = 'toast-host';
                document.body.appendChild(host);
            }
            var el = document.createElement('div');
            el.className = 'toast' + (type === 'ok' ? ' toast--ok' : type === 'err' ? ' toast--err' : '');
            el.innerHTML = icon(type === 'err' ? 'warn' : 'check') + '<span>' + esc(msg) + '</span>';
            host.appendChild(el);

            setTimeout(function () {
                el.classList.add('is-out');
                setTimeout(function () { el.remove(); }, 220);
            }, 2400);
        },

        /** 空状态占位 */
        empty: function (title, desc, action) {
            return '<div class="empty">' +
                '<div class="empty__icon">' + icon('box') + '</div>' +
                '<div class="empty__title">' + esc(title) + '</div>' +
                (desc ? '<div class="empty__desc">' + esc(desc) + '</div>' : '') +
                (action || '') +
                '</div>';
        },

        /**
         * 服务卡片。首页热门、服务大厅列表都用这一份，改一次两处同时变。
         *
         * @param svc  服务对象（来自 data.js 的 services）
         * @param sold 已接单数，没有就传 0
         */
        serviceCard: function (svc, sold) {
            /* 分类色带：4 个分类循环用 4 套渐变色。
               没有真实商品图时，色块比灰色占位更能区分品类。 */
            var covClass = 'svc-card__cover--c' + ((svc.categoryId % 4) || 1);

            var stockBadge = svc.status === 'OFF_SALE'
                ? '<span class="badge badge--muted">已下架</span>'
                : (svc.stock > 0
                    ? '<span class="badge badge--brand">可接单</span>'
                    : '<span class="badge badge--CANCELLED">今日已满</span>');

            return '<a class="svc-card" href="service-detail.html?id=' + svc.id + '">' +
                '<div class="svc-card__cover ' + covClass + '">' +
                '<span class="badge badge--brand">' + esc(svc.categoryName || '') + '</span>' +
                stockBadge +
                /* 快捷加购：不用点进详情页，在列表里直接加一份。
                   用 span 而不是 button，是因为它嵌在 <a> 里，
                   HTML 规范不允许 <a> 里放 button（虽然浏览器不报错，
                   但无障碍语义会乱，读屏软件会把整块读成按钮）。 */
                (svc.status === 'ON_SALE'
                    ? '<span class="svc-card__add" data-add="' + svc.id + '" role="button" tabindex="0" ' +
                      'aria-label="把 ' + esc(svc.productName) + ' 加入待取清单" title="加入待取清单">' +
                      icon('cart') + '</span>'
                    : '') +
                '</div>' +
                '<div class="svc-card__body">' +
                '<div class="svc-card__title">' + esc(svc.productName) + '</div>' +
                '<div class="svc-card__spec">' + esc(svc.serviceSpec || svc.description || '') + '</div>' +
                '<div class="svc-card__foot">' +
                '<div class="price"><span class="price__cur">¥</span>' +
                '<span class="price__num">' + money(svc.price) + '</span>' +
                '<span class="price__unit">/' + esc(svc.unit) + '</span></div>' +
                '<span class="text-sm text-muted">已接 ' + (sold || 0) + ' 单</span>' +
                '</div>' +
                '</div>' +
                '</a>';
        },

        /**
         * 订单列表行。"我的中心"和"我的订单"共用一个结构。
         * 点击跳详情页，用订单号而不是 id 做参数：
         * 订单号对人更可读，复制给同学看也知道是哪一单。
         */
        orderRow: function (o) {
            return '<a class="order-row" href="order-detail.html?no=' + encodeURIComponent(o.orderNo) + '">' +
                '<div class="order-row__top">' +
                '<span class="order-row__no">' + esc(o.orderNo) + '</span>' +
                UI.statusBadge(o.status, o.statusText) +
                '</div>' +
                '<div class="order-row__main">' +
                '<div class="order-row__thumb">' + icon('box') + '</div>' +
                '<div>' +
                '<div class="order-row__name">' + esc(o.firstProductName || '代取服务') + '</div>' +
                '<div class="order-row__meta">共 ' + (o.itemCount || 1) + ' 项 · ' +
                esc(o.stationName || '—') + ' · ' + fmtTime(o.createTime) + '</div>' +
                '</div>' +
                '</div>' +
                '<div class="order-row__foot">' +
                '<span class="text-sm text-muted">取件码 ' + esc(o.pickupCode || '—') + '</span>' +
                '<span class="price"><span class="price__cur">¥</span>' +
                '<span class="price__num" style="font-size:16px">' + money(o.totalAmount) + '</span></span>' +
                '</div>' +
                '</a>';
        },

        /** 分页条：只渲染当前页前后 2 个页码，避免 100 页时挤成一排 */
        pager: function (page, pages) {
            if (pages <= 1) return '';
            var btns = [];
            var from = Math.max(1, page - 2), to = Math.min(pages, page + 2);

            btns.push('<button class="pager__btn" data-page="' + (page - 1) + '"' +
                (page <= 1 ? ' disabled' : '') + '>上一页</button>');

            if (from > 1) {
                btns.push('<button class="pager__btn" data-page="1">1</button>');
                if (from > 2) btns.push('<span class="text-muted">…</span>');
            }
            for (var i = from; i <= to; i++) {
                btns.push('<button class="pager__btn' + (i === page ? ' is-active' : '') +
                    '" data-page="' + i + '">' + i + '</button>');
            }
            if (to < pages) {
                if (to < pages - 1) btns.push('<span class="text-muted">…</span>');
                btns.push('<button class="pager__btn" data-page="' + pages + '">' + pages + '</button>');
            }

            btns.push('<button class="pager__btn" data-page="' + (page + 1) + '"' +
                (page >= pages ? ' disabled' : '') + '>下一页</button>');

            return '<div class="pager">' + btns.join('') + '</div>';
        }
    };

    /* 导航和页脚用脚本注入：页面里只留一个空容器，
       菜单要改的时候只动这一处，不用每个页面翻一遍。 */
    var NAV_ITEMS = [
        { key: 'home', href: 'index.html', text: '首页' },
        { key: 'services', href: 'services.html', text: '服务大厅' },
        { key: 'member', href: 'member.html', text: '我的中心' },
        { key: 'about', href: 'about.html', text: '关于我们' }
    ];

    var Layout = {
        mount: function (active) {
            Layout.renderNav(active);
            Layout.renderFooter();
            Layout.bindNav();
            Layout.renderAuth();
            Layout.syncCartBadge();

            /* 购物车页和登录页不挂悬浮球：一个本来就是清单，一个还没商品可买 */
            var isCartPage = /cart\.html$/i.test(location.pathname);
            if (!isCartPage && active !== 'login') {
                CartBall.mount();
            }
        },

        renderNav: function (active) {
            var links = NAV_ITEMS.map(function (it) {
                return '<a class="nav__link' + (it.key === active ? ' is-active' : '') +
                    '" href="' + it.href + '">' + it.text + '</a>';
            }).join('');

            var html =
                '<header class="nav" id="appNav">' +
                '<div class="container nav__inner">' +
                '<a class="logo" href="index.html">' +
                '<span class="logo__mark">' + icon('box') + '</span>' +
                '<span class="logo__text"><strong>' + esc(CFG.siteShort) + '</strong><small>' + esc(CFG.siteNameEn) + '</small></span>' +
                '</a>' +
                '<nav class="nav__menu" id="navMenu">' + links + '</nav>' +
                '<div class="nav__actions">' +
                '<a class="btn btn--ghost btn--sm" href="cart.html">' + icon('cart') +
                '待取清单 <span class="badge" id="cartBadge"></span></a>' +
                '<span id="navAuth"></span>' +
                '</div>' +
                '<button class="nav__toggle" id="navToggle" aria-label="打开菜单">' + icon('menu') + '</button>' +
                '</div>' +
                '</header>';

            var slot = $('#app-nav');
            if (slot) {
                slot.innerHTML = html;
            } else {
                document.body.insertAdjacentHTML('afterbegin', html);
            }
        },

        renderFooter: function () {
            var year = new Date().getFullYear();
            var meta = DB.meta || {};
            var c = CFG.contact || {};

            /* 页脚那行信息，空着的项自动跳过 */
            var courseBits = [];
            if (CFG.course.school) courseBits.push(CFG.course.school);
            if (CFG.course.major) courseBits.push(CFG.course.major);
            if (CFG.course.className) courseBits.push(CFG.course.className);
            if (CFG.course.author) courseBits.push(CFG.course.author);
            if (CFG.course.studentId) courseBits.push('学号 ' + CFG.course.studentId);
            if (CFG.course.teacher) courseBits.push('指导教师 ' + CFG.course.teacher);

            var html =
                '<footer class="footer">' +
                '<div class="container">' +
                '<div class="footer__inner">' +
                '<div class="footer__brand">' +
                '<a class="logo" href="index.html">' +
                '<span class="logo__mark">' + icon('box') + '</span>' +
                '<span class="logo__text"><strong>' + esc(CFG.siteShort) + '</strong><small>' + esc(CFG.siteNameEn) + '</small></span>' +
                '</a>' +
                '<p>下课顺路把快递捎回宿舍，省一趟来回。东西多的时候也能一次下单。</p>' +
                '</div>' +
                '<div class="footer__col"><h4>服务</h4>' +
                '<a href="services.html">服务大厅</a>' +
                '<a href="services.html?cat=1">小件代取</a>' +
                '<a href="services.html?cat=3">加急代取</a>' +
                '<a href="services.html?cat=4">增值服务</a>' +
                '</div>' +
                '<div class="footer__col"><h4>我的</h4>' +
                '<a href="member.html">我的中心</a>' +
                '<a href="orders.html">我的订单</a>' +
                '<a href="cart.html">待取清单</a>' +
                '</div>' +
                '<div class="footer__col"><h4>关于</h4>' +
                '<a href="about.html">平台介绍</a>' +
                '<a href="about.html#policy">收费说明</a>' +
                (CFG.showAdminEntry
                    ? '<a href="' + CFG.adminEntry + '">运营后台</a>'
                    : '<a href="login.html">登录</a>') +
                '<span>数据更新：' + esc((meta.generatedAt || '').slice(0, 10) || '—') + '</span>' +
                '</div>' +
                '</div>' +
                '<div class="footer__bottom">' +
                '<span>© ' + year + ' ' + esc(CFG.siteName) + '</span>' +
                '<span>服务时间 ' + esc(c.hours || '08:00 – 22:00') + ' · ' +
                esc(c.address || '') +
                (c.phone ? ' · 电话 ' + esc(c.phone) : '') + '</span>' +
                '</div>' +
                (courseBits.length
                    ? '<div class="footer__note">' + esc(courseBits.join(' · ')) + '</div>'
                    : '') +
                '</div>' +
                '</footer>';

            var slot = $('#app-footer');
            if (slot) {
                slot.innerHTML = html;
            } else {
                document.body.insertAdjacentHTML('beforeend', html);
            }
        },

        bindNav: function () {
            var nav = $('#appNav');
            var toggle = $('#navToggle');
            var menu = $('#navMenu');

            /* 滚动超过 8px 给导航加阴影，避免和下面的白底内容糊在一起 */
            var onScroll = function () {
                if (!nav) return;
                nav.classList.toggle('is-scrolled', window.scrollY > 8);
            };
            window.addEventListener('scroll', onScroll, { passive: true });
            onScroll();

            if (toggle && menu) {
                toggle.addEventListener('click', function () {
                    menu.classList.toggle('is-open');
                });
            }
        },

        /** 根据登录状态渲染右上角：未登录显示"登录"，已登录显示头像 + 退出 */
        renderAuth: function () {
            var slot = $('#navAuth');
            if (!slot) return;

            var u = Auth.user();
            if (!u) {
                slot.innerHTML = '<a class="btn btn--primary btn--sm" href="login.html">登录</a>';
                return;
            }
            slot.innerHTML =
                '<a class="nav-user" href="member.html" title="' + esc(u.realName) + ' · ' + esc(u.roleName) + '">' +
                '<span class="nav-user__avatar">' + esc(u.realName.slice(0, 1)) + '</span>' +
                esc(u.realName) +
                '</a>' +
                '<button class="btn btn--text btn--sm" id="btnLogout">退出</button>';

            var btn = $('#btnLogout');
            if (btn) {
                btn.addEventListener('click', function () {
                    Auth.logout();
                    UI.toast('已退出登录', 'ok');
                    setTimeout(function () { location.href = 'index.html'; }, 500);
                });
            }
        },

        syncCartBadge: function () {
            var badge = $('#cartBadge');
            if (!badge) return;
            var n = Cart.count();
            badge.textContent = n > 0 ? String(n) : '';
        }
    };

    /* ========================================================================
       八点五、送货上楼计费
       ========================================================================
       和 Java 的 UpstairsFeeService 是同一套规则的两种实现：
       静态站没有后端，费用只能在前端算；但公式、档位、边界必须一模一样，
       否则会出现"页面显示 2 元、真实系统扣 3 元"。

           上楼费 = (楼层 - 1) × 每层单价
           每层单价 = 整单当量落在哪一档（少量 0.5 / 中量 1 / 大量 1.5）

       当量来自 data.js 里每个服务的 weightUnit：小件 1、中件 2、大件 5。
       0 不是"免费"，而是"不提供上楼"（超大件单人搬不动）。
       档位优先读 DB.upstairsRules（从 upstairs_rule 表导出来的），
       读不到再用这里的兜底值，保证页面不会因为数据缺一块就崩。
       ===================================================================== */
    var UPSTAIRS_FALLBACK_RULES = [
        { levelCode: 'LIGHT', levelName: '少量', minWeight: 1, maxWeight: 2, floorPrice: 0.5 },
        { levelCode: 'MEDIUM', levelName: '中量', minWeight: 3, maxWeight: 6, floorPrice: 1.0 },
        { levelCode: 'HEAVY', levelName: '大量', minWeight: 7, maxWeight: 999, floorPrice: 1.5 }
    ];

    var Upstairs = {
        MIN_FLOOR: 2,
        MAX_FLOOR: 6,

        rules: function () {
            var r = DB.upstairsRules;
            return (r && r.length) ? r : UPSTAIRS_FALLBACK_RULES;
        },

        /** 查商品：只认主服务，加购项（加急/保价/上楼本身）不参与当量 */
        findService: function (productId) {
            var list = DB.services || [];
            for (var i = 0; i < list.length; i++) {
                if (list[i].id === productId) return list[i];
            }
            return null;
        },

        /** 这一项能不能上楼：weightUnit > 0 才行 */
        canGoUpstairs: function (svc) {
            return !!svc && Number(svc.weightUnit) > 0;
        },

        /**
         * 试算。
         * @param items [{productId, qty}] 或 [{productId, quantity}]
         * @param floor 楼层；0 / null 表示只送到楼下
         */
        quote: function (items, floor) {
            var weight = 0;
            var bulky = false;
            /* parts 是"算价的过程"，不是结果：
               每一项的当量、小计都留在这里，页面就能把算式摊开给用户看。
               只给一个总价，用户会怀疑"3 件怎么比 2 件贵一倍"。 */
            var parts = [];

            (items || []).forEach(function (it) {
                var svc = Upstairs.findService(Number(it.productId));
                if (!svc) return;
                if (svc.isAddon) return;

                var qty = Number(it.qty != null ? it.qty : it.quantity) || 0;
                if (qty <= 0) return;

                if (!Upstairs.canGoUpstairs(svc)) {
                    bulky = true;                 // 含超大件：整单不提供上楼
                    parts.push({ name: svc.productName, qty: qty, unitWeight: 0, sub: 0, bulky: true });
                } else {
                    var w = Number(svc.weightUnit) * qty;
                    weight += w;
                    parts.push({
                        name: svc.productName, qty: qty,
                        unitWeight: Number(svc.weightUnit), sub: w, bulky: false
                    });
                }
            });

            var q = {
                allowed: true, applied: false, floor: 0, floors: 0,
                weight: weight, levelName: '', floorPrice: 0, amount: 0,
                parts: parts,
                message: '默认送到宿舍楼下并拍照通知，不额外收费'
            };

            if (bulky) {
                q.allowed = false;
                q.message = '本单含超大件，需两人搬运，不提供送上楼服务，请到宿舍楼下自取';
                return q;
            }
            if (!floor || Number(floor) <= 0) return q;

            var f = Number(floor);
            if (f < Upstairs.MIN_FLOOR || f > Upstairs.MAX_FLOOR) {
                q.allowed = false;
                q.message = '送货上楼仅支持 ' + Upstairs.MIN_FLOOR + '~' + Upstairs.MAX_FLOOR + ' 层';
                return q;
            }

            var rule = null;
            var rules = Upstairs.rules();
            for (var i = 0; i < rules.length; i++) {
                if (weight >= rules[i].minWeight && weight <= rules[i].maxWeight) { rule = rules[i]; break; }
            }
            if (!rule) return q;

            var floors = f - 1;
            var amount = Number((Number(rule.floorPrice) * floors).toFixed(2));

            q.applied = true;
            q.floor = f;
            q.floors = floors;
            q.levelName = rule.levelName;
            q.floorPrice = Number(rule.floorPrice);
            q.amount = amount;
            q.message = '本单当量 ' + weight + '（' + rule.levelName + '），每层 ¥' +
                money(rule.floorPrice) + ' × ' + floors + ' 层';
            return q;
        },

        /**
         * 把"为什么是这个价"摊开：每一项的当量、三个档位的区间、命中的档位、完整算式。
         *
         * 为什么值得单写一段：上楼费不是"每件多少钱"，而是先按件型折成当量、
         * 再按整单当量选档位、最后按楼层算。用户只看到一个总价，就会觉得
         * "我就多拿了一件，怎么从 1 块变 3 块" —— 把中间两步亮出来，质疑就没了。
         */
        explainHtml: function (items, floor) {
            var q = Upstairs.quote(items, floor);

            if (!q.allowed) {
                return '<div class="up-explain up-explain--off">' + esc(q.message) + '</div>';
            }

            var partHtml = (q.parts || []).map(function (p) {
                var calc = p.bulky
                    ? '超大件，不计当量'
                    : '当量 ' + p.unitWeight + ' × ' + p.qty + ' = ' + p.sub;
                return '<li><span class="up-parts__name">' + esc(p.name) + ' × ' + p.qty + '</span>' +
                    '<span class="up-parts__calc">' + calc + '</span></li>';
            }).join('');

            var rules = Upstairs.rules().slice().sort(function (a, b) {
                return Number(a.minWeight) - Number(b.minWeight);
            });

            var ruleHtml = rules.map(function (r) {
                var on = q.applied && q.levelName === r.levelName;
                var range = Number(r.maxWeight) >= 999
                    ? r.minWeight + ' 以上'
                    : r.minWeight + ' ~ ' + r.maxWeight;
                return '<span class="up-rule' + (on ? ' is-on' : '') + '">' +
                    esc(r.levelName) + ' ' + range + ' 当量 · ¥' + money(r.floorPrice) + '/层</span>';
            }).join('');

            var formula = q.applied
                ? '整单当量 <b>' + q.weight + '</b> → 命中「' + esc(q.levelName) + '」档 → ¥' +
                  money(q.floorPrice) + ' × (' + q.floor + ' - 1) 层 = <b>¥' + money(q.amount) + '</b>'
                : '整单当量 <b>' + q.weight + '</b>，选好楼层后按上面档位计价';

            return '<div class="up-explain">' +
                '<div class="up-explain__title">上楼费怎么算出来的</div>' +
                (partHtml ? '<ul class="up-parts">' + partHtml + '</ul>' : '') +
                '<div class="up-rules">' + ruleHtml + '</div>' +
                '<p class="up-formula">' + formula + '</p>' +
                '</div>';
        }
    };

    /* ========================================================================
       九、送达时段
       ------------------------------------------------------------------------
       今天 / 明天 / 后天 各三档，今天已经过去的档不再给选。
       单独抽出来的原因：预约页和购物车结算页都要用，
       复制两份的话，改一个时段就得记着改两个地方，早晚会忘。
       ===================================================================== */
    var SLOT_DEF = [
        { start: 12, end: 14, label: '12:00 - 14:00' },
        { start: 16, end: 18, label: '16:00 - 18:00' },
        { start: 18, end: 21, label: '18:00 - 21:00' }
    ];

    function slots() {
        var out = [];
        var now = new Date();

        for (var d = 0; d < 3; d++) {
            var day = new Date(now.getTime() + d * 86400000);
            var ymd = day.getFullYear() + '-' +
                ('0' + (day.getMonth() + 1)).slice(-2) + '-' +
                ('0' + day.getDate()).slice(-2);
            var dayName = d === 0 ? '今天' : (d === 1 ? '明天' : '后天');

            SLOT_DEF.forEach(function (s) {
                if (d === 0 && now.getHours() >= s.start) return;   // 今天已过的档
                out.push({
                    value: ymd + ' ' + ('0' + s.start).slice(-2) + ':00',
                    label: dayName + ' ' + s.label
                });
            });
        }

        /* 今天三档全过了，至少留明天第一档，别让用户看到空下拉框 */
        if (!out.length) {
            var t = new Date(now.getTime() + 86400000);
            out.push({
                value: t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' +
                    ('0' + t.getDate()).slice(-2) + ' 12:00',
                label: '明天 12:00 - 14:00'
            });
        }
        return out;
    }

    /* ========================================================================
       十、对外暴露
       ========================================================================
       页面里统一通过 App.xxx 调用。挂到 window 是刻意的：
       不用模块化，多个 script 之间才能互相访问。
       ===================================================================== */
    window.App = {
        DB: DB,
        CFG: CFG,
        Catalog: Catalog,
        siteUrl: siteUrl,
        DEMO_PASSWORD: DEMO_PASSWORD,
        /* 供页面判断当前存储等级：'local' 正常 / 'window' 降级 / 'memory' 仅本页 */
        storageLevel: LS_OK ? 'local' : 'window',
        Auth: Auth,
        Cart: Cart,
        CartBall: CartBall,
        Order: Order,
        Upstairs: Upstairs,
        UI: UI,
        Layout: Layout,
        $: $,
        $$: $$,
        money: money,
        esc: esc,
        validPhone: validPhone,
        phoneInput: phoneInput,
        fieldErr: fieldErr,
        qs: qs,
        icon: icon,
        fmtTime: fmtTime,
        fmtDate: fmtDate,
        slots: slots,
        debounce: debounce
    };
})();
