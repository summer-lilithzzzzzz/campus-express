/* ============================================================================
   全站公共脚本：导航、页脚、提示、分页、服务卡、权限守卫
   ----------------------------------------------------------------------------
   页面只需要：App.mount('home') 然后自己调 API 渲染内容。
   依赖：api.js（必须先引入）
   ========================================================================== */
window.App = (function () {
    'use strict';

    var SITE = {
        name: '校园快递代取',
        short: '校园代取',
        en: 'Campus Express',
        intro: '从驿站到宿舍楼下，代取小件、中件、大件与超大件，支持在线预约、送货上楼与订单跟踪。',
        contact: { phone: '138-1234-5678', wechat: '13812345678', address: '东区驿站旁 2 号摊', hours: '08:00 – 22:00' },
        course: { school: '计算机与信息工程学院', major: '软件工程', className: '计科 2403' }
    };

    /* ---------- 图标 ---------- */
    var P = {
        home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
        grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
        cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2.5 3.5h2.2l2.4 11.2h12l2.2-8.2H6.2"/>',
        receipt: '<path d="M5 2.5h14v19l-2.4-1.6-2.3 1.6-2.3-1.6-2.3 1.6L7.4 19.9 5 21.5z"/><path d="M8.5 8h7"/><path d="M8.5 12h7"/><path d="M8.5 16h4"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
        chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5"/><path d="M13 16V8"/><path d="M18 16v-3"/>',
        shield: '<path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6z"/><path d="m9 12 2.2 2.2L15 10.5"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.6h.01"/>',
        logout: '<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="m15 8 4 4-4 4"/><path d="M19 12H9"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
        box: '<path d="m12 3 8.5 4.6v8.8L12 21l-8.5-4.6V7.6z"/><path d="m3.6 7.7 8.4 4.5 8.4-4.5"/><path d="M12 12.2V21"/>',
        truck: '<path d="M2.5 6.5h11v10h-11z"/><path d="M13.5 9.5H18l3 3.2v3.8h-7.5"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
        house: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>',
        bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
        arrowRight: '<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>',
        arrowLeft: '<path d="M20 12H5"/><path d="m11 6-6 6 6 6"/>',
        chevLeft: '<path d="m14.5 5-7 7 7 7"/>',
        chevRight: '<path d="m9.5 5 7 7-7 7"/>',
        chevDown: '<path d="m5 9 7 7 7-7"/>',
        check: '<path d="m4.5 12.5 5 5 10-11"/>',
        x: '<path d="M5.5 5.5l13 13"/><path d="M18.5 5.5l-13 13"/>',
        edit: '<path d="M4 20h4L19.5 8.5 15.5 4.5 4 16z"/><path d="m13.8 6.2 4 4"/>',
        trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7 7.5 20h9L17.5 7"/><path d="M10 11v5"/><path d="M14 11v5"/>',
        plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
        minus: '<path d="M5 12h14"/>',
        refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
        pin: '<path d="M12 21s7-6 7-11.2A7 7 0 0 0 5 9.8C5 15 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>',
        phone: '<path d="M6 3.5h3l1.5 4-2 1.4a12 12 0 0 0 5.6 5.6l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4 6.2 2 2 0 0 1 6 3.5z"/>',
        lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
        users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c.6-3.4 3.2-5 6.5-5s5.9 1.6 6.5 5"/><path d="M16 4.6a3.4 3.4 0 0 1 0 6.8"/><path d="M17.5 15c2.2.5 3.6 2 4 5"/>',
        tag: '<path d="M3.5 12.5 12 4h7v7l-8.5 8.5z"/><circle cx="15" cy="9" r="1.3"/>',
        filter: '<path d="M4 5h16l-6.2 7.3V19l-3.6 1.7v-8.4z"/>',
        alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 9.5v4.5"/><path d="M12 16.8h.01"/>',
        calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/>',
        card: '<rect x="2.5" y="5" width="19" height="14" rx="2.2"/><path d="M2.5 9.8h19"/>',
        star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z"/>',
        trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
        download: '<path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
        eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'
    };

    function icon(name, size) {
        var d = P[name] || '';
        var s = size || 18;
        return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" ' +
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
    }

    /* ---------- 工具 ---------- */
    function esc(s) {
        if (s === null || s === undefined) return '';
        return String(s).replace(/[&<>"']/g, function (c) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
        });
    }

    function money(n) {
        var v = Number(n || 0);
        return '¥' + v.toFixed(2);
    }

    function num2(n) {
        return Number(n || 0).toFixed(2);
    }

    function dt(s) {
        if (!s) return '—';
        return String(s).replace('T', ' ').slice(0, 16);
    }

    function dateOnly(s) {
        if (!s) return '—';
        return String(s).replace('T', ' ').slice(0, 10);
    }

    function qs(sel, root) {
        return (root || document).querySelector(sel);
    }

    function params() {
        return new URLSearchParams(location.search);
    }

    function debounce(fn, ms) {
        var t;
        return function () {
            var args = arguments, self = this;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(self, args); }, ms || 300);
        };
    }

    /* ---------- 状态 / 支付徽标 ---------- */
    var STATUS = {
        PENDING_PAY: { t: '待支付', c: 'pay' },
        PENDING_SHIP: { t: '待接单', c: 'ship' },
        SHIPPED: { t: '代取中', c: 'doing' },
        FINISHED: { t: '已完成', c: 'done' },
        CANCELLED: { t: '已取消', c: 'cancel' }
    };
    var PAY = {
        PAID: { t: '已支付', c: 'done' },
        UNPAID: { t: '待支付', c: 'pay' },
        REFUNDED: { t: '已退款', c: 'cancel' }
    };

    function statusBadge(s) {
        var x = STATUS[s] || { t: s || '—', c: '' };
        return '<span class="badge badge--' + x.c + '"><i class="tag-dot"></i>' + x.t + '</span>';
    }

    function payBadge(p) {
        if (!p) return '<span class="badge badge--line">无支付流水</span>';
        var x = PAY[p] || { t: p, c: '' };
        return '<span class="badge badge--' + x.c + '">' + x.t + '</span>';
    }

    /* ---------- 图标选择（按分类） ---------- */
    function catIcon(categoryId, name) {
        var n = name || '';
        if (n.indexOf('超大') >= 0) return 'truck';
        if (n.indexOf('大件') >= 0) return 'truck';
        if (n.indexOf('中件') >= 0) return 'box';
        if (n.indexOf('小件') >= 0) return 'box';
        if (n.indexOf('上楼') >= 0) return 'house';
        if (n.indexOf('加急') >= 0) return 'bolt';
        return 'box';
    }

    /* ---------- 提示 ---------- */
    var toastTimer = null;
    function toast(msg, kind) {
        var el = document.getElementById('appToast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'appToast';
            el.className = 'toast';
            document.body.appendChild(el);
        }
        el.className = 'toast on ' + (kind || '');
        el.innerHTML = icon(kind === 'err' ? 'alert' : 'check', 16) + '<span>' + esc(msg) + '</span>';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.className = 'toast ' + (kind || ''); }, 2800);
    }

    /* ---------- 弹窗 ---------- */
    function openModal(opts) {
        var mask = document.createElement('div');
        mask.className = 'modal-mask';
        mask.innerHTML = '<div class="modal ' + (opts.wide ? 'modal--wide' : '') + '" role="dialog" aria-modal="true">' +
            '<div class="modal__head"><h3>' + esc(opts.title || '') + '</h3>' +
            '<button class="modal__close" type="button" aria-label="关闭">&times;</button></div>' +
            '<div class="modal__body">' + (opts.body || '') + '</div>' +
            (opts.foot ? '<div class="modal__foot">' + opts.foot + '</div>' : '') +
            '</div>';
        document.body.appendChild(mask);
        requestAnimationFrame(function () { mask.classList.add('on'); });

        function close() {
            mask.classList.remove('on');
            setTimeout(function () { mask.remove(); }, 180);
            document.removeEventListener('keydown', onKey);
        }
        function onKey(e) { if (e.key === 'Escape') close(); }
        document.addEventListener('keydown', onKey);
        mask.addEventListener('mousedown', function (e) { if (e.target === mask) close(); });
        qs('.modal__close', mask).addEventListener('click', close);
        return { el: mask, close: close };
    }

    function confirmBox(text, okText, danger) {
        return new Promise(function (resolve) {
            var m = openModal({
                title: '请确认',
                body: '<p style="font-size:14.5px;line-height:1.7;color:var(--ink-2)">' + esc(text) + '</p>',
                foot: '<button class="btn btn--ghost" data-act="cancel">取消</button>' +
                    '<button class="btn ' + (danger ? 'btn--danger' : 'btn--primary') + '" data-act="ok">' + esc(okText || '确定') + '</button>'
            });
            qs('[data-act="cancel"]', m.el).addEventListener('click', function () { m.close(); resolve(false); });
            qs('[data-act="ok"]', m.el).addEventListener('click', function () { m.close(); resolve(true); });
        });
    }

    /* ---------- 分页 ---------- */
    function pager(el, data, onGo) {
        if (!el) return;
        if (!data || !data.total) { el.innerHTML = ''; return; }
        var total = data.total, page = data.page, pages = data.pages || Math.ceil(total / (data.size || 10));
        var nums = [];
        if (pages <= 7) {
            for (var i = 1; i <= pages; i++) nums.push(i);
        } else {
            var set = {};
            set[1] = 1; set[pages] = 1; set[page] = 1;
            for (var j = Math.max(2, page - 1); j <= Math.min(pages - 1, page + 1); j++) set[j] = 1;
            nums = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
        }
        var html = '<div class="pager__info">共 ' + total + ' 条，第 ' + page + ' / ' + pages + ' 页</div><div class="pager__btns">';
        html += '<button class="pager__btn" data-p="' + (page - 1) + '" ' + (page <= 1 ? 'disabled' : '') + '>' + icon('chevLeft', 15) + '</button>';
        var prev = 0;
        nums.forEach(function (n) {
            if (prev && n - prev > 1) html += '<span class="pager__ellipsis">…</span>';
            html += '<button class="pager__btn ' + (n === page ? 'is-active' : '') + '" data-p="' + n + '">' + n + '</button>';
            prev = n;
        });
        html += '<button class="pager__btn" data-p="' + (page + 1) + '" ' + (page >= pages ? 'disabled' : '') + '>' + icon('chevRight', 15) + '</button></div>';
        el.innerHTML = html;
        el.querySelectorAll('.pager__btn').forEach(function (b) {
            b.addEventListener('click', function () {
                if (b.disabled) return;
                onGo(Number(b.getAttribute('data-p')));
            });
        });
    }

    /* ---------- 服务卡 ---------- */
    function productCard(p) {
        var soldOut = (p.stock || 0) <= 0 || p.status !== 'ON_SALE';
        var canCart = API.isCustomer();
        var stockText = soldOut ? '已售罄' : '仅剩 ' + p.stock + ' ' + esc(p.unit || '件');
        return '<article class="svc-card">' +
            '<div class="svc-card__cover">' + icon(catIcon(p.categoryId, p.categoryName), 38) +
            '<span class="badge ' + (soldOut ? 'badge--danger' : 'badge--brand') + '">' + (soldOut ? '已售罄' : '可接单') + '</span></div>' +
            '<div class="svc-card__body">' +
            '<a class="svc-card__title" href="service-detail.html?id=' + p.id + '">' + esc(p.productName) + '</a>' +
            '<div class="svc-card__spec">' + esc(p.serviceSpec || p.description || '校园代取服务') + '</div>' +
            '<div class="svc-card__foot">' +
            '<div class="svc-card__price">' + money(p.price) + '<small>/' + esc(p.unit || '件') + '</small></div>' +
            '<div class="svc-card__meta">' + stockText + '<br>' + esc(p.categoryName || '') + '</div>' +
            '</div>' +
            '<div class="svc-card__actions">' +
            '<a class="btn btn--ghost btn--sm" href="service-detail.html?id=' + p.id + '">详情</a>' +
            (soldOut
                ? '<button class="btn btn--sm" disabled>已售罄</button>'
                : '<button class="btn btn--primary btn--sm" data-add-cart="' + p.id + '">加入购物车</button>') +
            '</div></div></article>';
    }

    function emptyBox(title, desc, iconName) {
        return '<div class="empty">' + icon(iconName || 'box', 44) +
            '<div class="empty__title">' + esc(title || '暂无数据') + '</div>' +
            (desc ? '<div class="empty__desc">' + esc(desc) + '</div>' : '') + '</div>';
    }

    function loadingBox(text) {
        return '<div class="loading-line"><span class="spinner"></span>' + esc(text || '加载中…') + '</div>';
    }

    /* ---------- 导航 ---------- */
    var NAV = [
        { key: 'home', label: '首页', href: 'index.html', roles: '*' },
        { key: 'services', label: '服务大厅', href: 'services.html', roles: '*' },
        { key: 'cart', label: '购物车', href: 'cart.html', roles: ['CUSTOMER'] },
        { key: 'orders', label: '我的订单', href: 'orders.html', roles: ['CUSTOMER'] },
        { key: 'member', label: '个人中心', href: 'member.html', roles: ['CUSTOMER'] },
        { key: 'orders', label: '订单管理', href: 'orders.html', roles: ['ADMIN', 'SUPER_ADMIN'] },
        { key: 'admin', label: '管理后台', href: 'admin.html', roles: ['ADMIN', 'SUPER_ADMIN'] },
        { key: 'dashboard', label: '数据看板', href: 'dashboard.html', roles: ['SUPER_ADMIN'] },
        { key: 'about', label: '关于', href: 'about.html', roles: '*' }
    ];

    function navItems(role) {
        return NAV.filter(function (n) {
            return n.roles === '*' || n.roles.indexOf(role) >= 0;
        });
    }

    function mount(active) {
        var user = API.user();
        var role = user ? user.roleCode : '';
        var navHtml = navItems(role).map(function (n) {
            return '<a href="' + n.href + '" class="' + (n.key === active ? 'is-active' : '') + '">' + n.label + '</a>';
        }).join('');

        var actions = '';
        if (API.isCustomer()) {
            actions += '<a class="icon-btn" href="cart.html" title="购物车">' + icon('cart', 18) +
                '<span class="count" id="cartCount" style="display:none">0</span></a>';
        }
        if (user) {
            actions += '<span class="user-chip"><span class="avatar">' + esc((user.realName || user.username || '?').slice(0, 1)) + '</span>' +
                '<span>' + esc(user.realName || user.username) + '</span>' +
                '<span class="role">' + esc(user.roleName || '') + '</span></span>' +
                '<button class="link-btn" id="btnLogout" type="button">退出</button>';
        } else {
            actions += '<a class="btn btn--primary btn--sm" href="login.html">登录</a>';
        }

        var header = document.getElementById('app-nav');
        if (header) {
            header.innerHTML = '<header class="site-header"><div class="container site-header__inner">' +
                '<a class="brand" href="index.html"><span class="brand__mark">' + icon('box', 20) + '</span>' +
                '<span class="brand__text"><span class="brand__name">' + SITE.name + '</span>' +
                '<span class="brand__sub">' + SITE.en + '</span></span></a>' +
                '<nav class="nav">' + navHtml + '</nav>' +
                '<div class="header-actions">' + actions + '</div>' +
                '</div></header>';
        }

        var footer = document.getElementById('app-footer');
        if (footer) {
            var y = new Date().getFullYear();
            footer.innerHTML = '<footer class="site-footer"><div class="container">' +
                '<div class="footer-top">' +
                '<div><div class="footer-brand"><span class="footer-brand__mark">' + icon('box', 18) + '</span>' + SITE.name + '</div>' +
                '<p class="footer-desc">' + SITE.intro + '</p></div>' +
                '<div class="footer-col"><h4>快捷入口</h4><ul>' +
                '<li><a href="services.html">服务大厅</a></li><li><a href="cart.html">购物车</a></li>' +
                '<li><a href="orders.html">我的订单</a></li><li><a href="about.html">关于与收费</a></li></ul></div>' +
                '<div class="footer-col"><h4>联系我们</h4><ul>' +
                '<li>' + SITE.contact.phone + '</li><li>微信 ' + SITE.contact.wechat + '</li>' +
                '<li>' + SITE.contact.address + '</li><li>营业 ' + SITE.contact.hours + '</li></ul></div>' +
                '<div class="footer-col"><h4>课程设计</h4><ul>' +
                '<li>' + SITE.course.school + '</li><li>' + SITE.course.major + ' · ' + SITE.course.className + '</li>' +
                '<li>数据库原理及应用课程设计</li><li>达梦 DM8 · Spring Boot</li></ul></div>' +
                '</div>' +
                '<div class="footer-bottom"><span>© ' + y + ' ' + SITE.name + ' · 仅供课程设计演示</span>' +
                '<span>数据实时来自达梦数据库</span></div>' +
                '</div></footer>';
        }

        var logoutBtn = document.getElementById('btnLogout');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', function () {
                API.clear();
                location.href = 'index.html';
            });
        }

        bindGlobalClicks();
        refreshCartBadge();
    }

    /* 全局委托：加入购物车按钮 */
    var clicksBound = false;
    function bindGlobalClicks() {
        if (clicksBound) return;
        clicksBound = true;
        document.addEventListener('click', function (e) {
            var btn = e.target.closest ? e.target.closest('[data-add-cart]') : null;
            if (!btn) return;
            e.preventDefault();
            var pid = btn.getAttribute('data-add-cart');
            if (!API.isLogin()) {
                location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
                return;
            }
            if (!API.isCustomer()) {
                toast('管理员账号不参与购物，请用顾客账号下单', 'err');
                return;
            }
            btn.disabled = true;
            API.post('/api/cart', { productId: Number(pid), quantity: 1 }).then(function () {
                toast('已加入购物车', 'ok');
                refreshCartBadge();
            }).catch(function (err) {
                toast(err.message, 'err');
            }).finally(function () {
                btn.disabled = false;
            });
        });
    }

    function refreshCartBadge() {
        if (!API.isCustomer()) return;
        API.get('/api/cart/count', { noRedirect: true }).then(function (n) {
            var el = document.getElementById('cartCount');
            if (!el) return;
            el.textContent = n > 99 ? '99+' : n;
            el.style.display = n > 0 ? '' : 'none';
        }).catch(function () { /* 静默 */ });
    }

    /* ---------- 权限守卫 ---------- */
    function guard(allowed) {
        if (!API.isLogin()) {
            location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
            return false;
        }
        if (allowed && allowed.length) {
            var role = API.role();
            if (allowed.indexOf(role) < 0) {
                document.querySelector('main').innerHTML =
                    '<div class="container" style="padding:80px 24px">' +
                    '<div class="card card--pad center" style="max-width:520px;margin:0 auto">' +
                    icon('shield', 40) + '<h2 style="margin-top:12px">无权访问此页面</h2>' +
                    '<p class="muted" style="margin-top:8px">当前身份为「' + esc((API.user() || {}).roleName || role) + '」，该功能仅对指定角色开放。</p>' +
                    '<div class="mt-4"><a class="btn btn--primary" href="index.html">回到首页</a> ' +
                    '<a class="btn btn--ghost" href="login.html">切换账号</a></div>' +
                    '</div></div>';
                return false;
            }
        }
        return true;
    }

    /* ---------- 页面小工具 ---------- */
    function serviceCardHtml(p) { return productCard(p); }

    function bindTabs(root, onChange) {
        var tabs = root.querySelectorAll('.tab');
        tabs.forEach(function (t) {
            t.addEventListener('click', function () {
                tabs.forEach(function (x) { x.classList.remove('is-active'); });
                t.classList.add('is-active');
                onChange(t.getAttribute('data-tab'));
            });
        });
    }

    return {
        SITE: SITE,
        icon: icon,
        esc: esc,
        money: money,
        num2: num2,
        dt: dt,
        dateOnly: dateOnly,
        qs: qs,
        params: params,
        debounce: debounce,
        statusBadge: statusBadge,
        payBadge: payBadge,
        catIcon: catIcon,
        toast: toast,
        modal: openModal,
        confirm: confirmBox,
        pager: pager,
        productCard: productCard,
        serviceCardHtml: serviceCardHtml,
        empty: emptyBox,
        loading: loadingBox,
        mount: mount,
        guard: guard,
        refreshCartBadge: refreshCartBadge,
        bindTabs: bindTabs
    };
})();
