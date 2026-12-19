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

/* ============================================================================
   接口客户端
   ----------------------------------------------------------------------------
   把 fetch 调用、Token 读写、错误处理收在一处，页面里只写 API.get('/api/products')。
   依赖：无。它是最底层脚本，必须先于 app.js 和页面脚本引入。
   约定：
     - 后端统一返回 { code, msg, data }，code=0 才算成功，成功时直接返回 data；
     - 401 表示未登录或令牌失效：清掉本地会话并跳登录页，同时带上 next 参数，登录后回到原页面；
       传入 { noRedirect: true } 时只抛错不跳转（登录页、购物车角标刷新等场景会用）；
     - 403 表示已登录但角色无权访问：只抛错，不跳转，由页面决定怎么提示；
     - 网络异常、响应不是 JSON、code 不为 0：统一 throw Error，调用方在 catch 里提示用户。
   ========================================================================== */
(function () {
    /*
     * 登录状态保存在 sessionStorage 里：按标签页隔离，同一浏览器的多个标签页可以分别登录
     * 不同角色（如一个标签页管理员、一个标签页顾客），刷新或本标签页内跳转仍保持登录，
     * 关闭标签页即失效。两个键：令牌本身，以及登录用户的展示信息（不含密码）。
     */
    var store = window.sessionStorage;
    var TOKEN_KEY = 'shop_token';
    var USER_KEY = 'shop_user';

    var API = {
        /* 读取本地令牌；未登录时返回空字符串 */
        token: function () {
            return store.getItem(TOKEN_KEY) || '';
        },

        /* 读取本地保存的登录用户对象；内容损坏或不存在时返回 null */
        user: function () {
            try {
                return JSON.parse(store.getItem(USER_KEY) || 'null');
            } catch (e) {
                return null;
            }
        },

        /* 登录成功后保存会话：token 与用户信息分开存，用户信息只保留展示需要的字段 */
        setSession: function (d) {
            store.setItem(TOKEN_KEY, d.token);
            store.setItem(USER_KEY, JSON.stringify({
                userId: d.userId,
                username: d.username,
                realName: d.realName,
                roleCode: d.roleCode,
                roleName: d.roleName
            }));
        },

        /* 清除本地会话（退出登录、401 失效时调用） */
        clear: function () {
            store.removeItem(TOKEN_KEY);
            store.removeItem(USER_KEY);
        },

        /* 本地是否同时有 token 和 user，用来判断"看起来已登录"；令牌是否真实有效仍以后端返回为准 */
        isLogin: function () {
            return !!API.token() && !!API.user();
        },

        /* 当前登录用户的角色编码；未登录时返回空字符串 */
        role: function () {
            var u = API.user();
            return u ? u.roleCode : '';
        },

        /* 以下三个是前端页面判断身份的快捷方法，只控制页面显示，真正的权限校验在后端 */
        isSuper: function () { return API.role() === 'SUPER_ADMIN'; },
        isAdmin: function () { return API.role() === 'SUPER_ADMIN' || API.role() === 'ADMIN'; },
        isCustomer: function () { return API.role() === 'CUSTOMER'; },

        /*
         * 通用请求方法，所有 get/post/put/patch/del 都最终调用它。
         *
         * @param method HTTP 方法：GET / POST / PUT / PATCH / DELETE
         * @param path   请求路径，例如 /api/products
         * @param body   请求体对象；为 undefined 时不发送 body，否则转成 JSON 字符串
         * @param opts   可选项：{ noRedirect: true } 表示 401 时不自动跳登录页
         * @return Promise，成功时 resolve 后端返回的 data 字段；失败时 reject Error
         */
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

        /* 以下五个是便捷方法：GET 不传 body；POST 未传 body 时默认发空对象，其余按调用方传入 */
        get: function (p, opts) { return API.request('GET', p, undefined, opts); },
        post: function (p, b, opts) { return API.request('POST', p, b === undefined ? {} : b, opts); },
        put: function (p, b, opts) { return API.request('PUT', p, b, opts); },
        patch: function (p, b, opts) { return API.request('PATCH', p, b, opts); },
        del: function (p, b, opts) { return API.request('DELETE', p, b, opts); }
    };

    window.API = API;
})();
