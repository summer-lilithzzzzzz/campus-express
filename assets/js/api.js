/* ============================================================================
   接口客户端
   ----------------------------------------------------------------------------
   把 fetch / Token / 错误码 收在一处，页面里只写 API.get('/api/products')。
   约定：
     - 后端统一返回 { code, msg, data }，code=0 才算成功
     - 401 清掉本地会话并跳登录页（带上 next 参数，登录后回到原页面）
     - 403 只抛错，不跳转（由页面决定怎么提示）
   ========================================================================== */
(function () {
    /* GitHub Pages 等非 8080 静态托管环境：把 /api 请求转发到本机后端，便于“在线页面 + 本机服务”演示 */
    var sameOrigin = location.port === '8080' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
    if (!sameOrigin && typeof window.fetch === 'function') {
        var rawFetch = window.fetch.bind(window);
        window.fetch = function (input, init) {
            if (typeof input === 'string' && input.charAt(0) === '/') {
                input = 'http://localhost:8080' + input;
            }
            return rawFetch(input, init);
        };
    }
})();

(function () {
    var TOKEN_KEY = 'shop_token';
    var USER_KEY = 'shop_user';

    var API = {
        token: function () {
            return localStorage.getItem(TOKEN_KEY) || '';
        },
        user: function () {
            try {
                return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
            } catch (e) {
                return null;
            }
        },
        setSession: function (d) {
            localStorage.setItem(TOKEN_KEY, d.token);
            localStorage.setItem(USER_KEY, JSON.stringify({
                userId: d.userId,
                username: d.username,
                realName: d.realName,
                roleCode: d.roleCode,
                roleName: d.roleName
            }));
        },
        clear: function () {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
        },
        isLogin: function () {
            return !!API.token() && !!API.user();
        },
        role: function () {
            var u = API.user();
            return u ? u.roleCode : '';
        },
        isSuper: function () { return API.role() === 'SUPER_ADMIN'; },
        isAdmin: function () { return API.role() === 'SUPER_ADMIN' || API.role() === 'ADMIN'; },
        isCustomer: function () { return API.role() === 'CUSTOMER'; },

        request: function (method, path, body, opts) {
            opts = opts || {};
            var headers = { 'Content-Type': 'application/json' };
            var t = API.token();
            if (t) {
                headers['Authorization'] = 'Bearer ' + t;
            }
            var init = { method: method, headers: headers };
            if (body !== undefined) {
                init.body = JSON.stringify(body);
            }
            return fetch(path, init).then(function (res) {
                return res.text().then(function (txt) {
                    var json = null;
                    try { json = txt ? JSON.parse(txt) : null; } catch (e) { json = null; }

                    if (res.status === 401) {
                        API.clear();
                        if (!opts.noRedirect && !/login\.html$/.test(location.pathname)) {
                            var back = location.pathname.split('/').pop() + location.search;
                            location.href = 'login.html?next=' + encodeURIComponent(back);
                        }
                        throw new Error((json && json.msg) || '登录已失效，请重新登录');
                    }
                    if (res.status === 403) {
                        throw new Error((json && json.msg) || '无权限访问该功能');
                    }
                    if (!json || json.code !== 0) {
                        throw new Error((json && json.msg) || ('请求失败（HTTP ' + res.status + '）'));
                    }
                    return json.data;
                });
            });
        },

        get: function (p, opts) { return API.request('GET', p, undefined, opts); },
        post: function (p, b, opts) { return API.request('POST', p, b === undefined ? {} : b, opts); },
        put: function (p, b, opts) { return API.request('PUT', p, b, opts); },
        patch: function (p, b, opts) { return API.request('PATCH', p, b, opts); },
        del: function (p, b, opts) { return API.request('DELETE', p, b, opts); }
    };

    window.API = API;
})();
