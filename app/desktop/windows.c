// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// WebView2 calls COM interfaces synchronously on the window thread. The host
// process owns one view. Its callbacks have static lifetime.
#define COBJMACROS
#define UNICODE
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shlobj.h>
#include <dwmapi.h>
#include <uxtheme.h>
#include <vssym32.h>
#include <WebView2.h>

static const unsigned char loader[] = {
#embed <WebView2Loader.dll>
};
__declspec(dllexport) const char gizapp_webview_license[] = {
#embed <LICENSE.txt>
,0};

static HWND window;
static ICoreWebView2Controller *controller;
static LPCWSTR page;
static BOOL opened;

static void theme(void) {
    HIGHCONTRASTW contrast = {sizeof(contrast)};
    SystemParametersInfoW(SPI_GETHIGHCONTRAST, sizeof(contrast), &contrast, 0);
    DWORD light = 1, size = sizeof(light);
    RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
        L"AppsUseLightTheme", RRF_RT_REG_DWORD, NULL, &light, &size);
    BOOL dark = !light;
    BOOL system = (contrast.dwFlags & HCF_HIGHCONTRASTON) != 0;
    COLORREF color = system ? 0xffffffff : dark ? RGB(22,25,31) : RGB(248,250,252);
    DwmSetWindowAttribute(window, 20, &dark, sizeof(dark));
    DwmSetWindowAttribute(window, 35, &color, sizeof(color));
    DWORD mask = WTNCA_NODRAWCAPTION | WTNCA_NODRAWICON;
    WTA_OPTIONS options = {system ? 0 : mask, mask};
    SetWindowThemeAttribute(window, WTA_NONCLIENT, &options, sizeof(options));
    MARGINS margins = {0, 0, 1, 0};
    DwmExtendFrameIntoClientArea(window, &margins);
    SetWindowPos(window, NULL, 0, 0, 0, 0, SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
}

static void resize(void) {
    RECT bounds;
    if (controller && GetClientRect(window, &bounds)) {
        if (!IsZoomed(window) && bounds.bottom > 1) bounds.top = 1;
        ICoreWebView2Controller_put_Bounds(controller, bounds);
        ICoreWebView2Controller_put_IsVisible(controller, !IsIconic(window));
    }
}

static LRESULT CALLBACK events(HWND hwnd, UINT msg, WPARAM w, LPARAM l) {
    switch (msg) {
    case WM_NCCALCSIZE:
        if (w) {
            NCCALCSIZE_PARAMS *p = (NCCALCSIZE_PARAMS *)l;
            UINT dpi = GetDpiForWindow(hwnd);
            int fx = GetSystemMetricsForDpi(SM_CXFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
            int fy = GetSystemMetricsForDpi(SM_CYFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
            p->rgrc[0].left += fx;
            p->rgrc[0].right -= fx;
            p->rgrc[0].bottom -= fy;
            if (IsZoomed(hwnd)) p->rgrc[0].top += fy;
            return 0;
        }
        break;
    case WM_NCHITTEST: {
        LRESULT hit = DefWindowProcW(hwnd, msg, w, l);
        if (hit != HTCLIENT) return hit;
        if (!IsZoomed(hwnd)) {
            POINT pt = {(short)LOWORD(l), (short)HIWORD(l)};
            ScreenToClient(hwnd, &pt);
            RECT rc; GetClientRect(hwnd, &rc);
            if (pt.y < 6) {
                if (pt.x < 8) return HTTOPLEFT;
                if (pt.x > rc.right - 8) return HTTOPRIGHT;
                return HTTOP;
            }
        }
        return HTCLIENT;
    }
    case WM_SIZE: resize(); break;
    case WM_MOVE:
        if (controller) ICoreWebView2Controller_NotifyParentWindowPositionChanged(controller);
        break;
    case WM_SETFOCUS:
        if (controller) ICoreWebView2Controller_MoveFocus(controller, COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        break;
    case WM_SETTINGCHANGE:
        if (window && l && !wcscmp((LPCWSTR)l, L"ImmersiveColorSet")) theme();
        break;
    case WM_DPICHANGED: {
        RECT *r = (RECT *)l;
        SetWindowPos(hwnd, NULL, r->left, r->top, r->right-r->left, r->bottom-r->top, SWP_NOZORDER | SWP_NOACTIVATE);
        return 0;
    }
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(hwnd, msg, w, l);
}

#define HANDLER(T, name, id) \
static HRESULT STDMETHODCALLTYPE name##_query(T *self, REFIID iid, void **out) { \
    if (!out) return E_POINTER; \
    GUID type; CLSIDFromString(id, &type); \
    *out = IsEqualIID(iid, &type) || IsEqualIID(iid, &IID_IUnknown) ? self : NULL; \
    return *out ? S_OK : E_NOINTERFACE; \
} \
static ULONG STDMETHODCALLTYPE name##_ref(T *self) { return 1; } \
static T##Vtbl name##_methods = {name##_query, name##_ref, name##_ref, name##_invoke}; \
static T name = {&name##_methods}

static void external(LPWSTR uri, BOOL gesture) {
    if (gesture && uri && (!wcsncmp(uri, L"https://", 8) || !wcsncmp(uri, L"http://", 7)))
        ShellExecuteW(NULL, L"open", uri, NULL, NULL, SW_SHOWNORMAL);
    CoTaskMemFree(uri);
}

typedef ICoreWebView2NewWindowRequestedEventHandler Popup;
typedef ICoreWebView2NewWindowRequestedEventHandlerVtbl PopupVtbl;
static HRESULT STDMETHODCALLTYPE popup_invoke(Popup *self, ICoreWebView2 *web, ICoreWebView2NewWindowRequestedEventArgs *args) {
    LPWSTR uri = NULL;
    BOOL gesture = FALSE;
    ICoreWebView2NewWindowRequestedEventArgs_put_Handled(args, TRUE);
    ICoreWebView2NewWindowRequestedEventArgs_get_IsUserInitiated(args, &gesture);
    ICoreWebView2NewWindowRequestedEventArgs_get_Uri(args, &uri);
    external(uri, gesture);
    return S_OK;
}
HANDLER(Popup, popup, L"{d4c185fe-c81c-4989-97af-2d3fa7ab5651}");

typedef ICoreWebView2NavigationStartingEventHandler Navigation;
typedef ICoreWebView2NavigationStartingEventHandlerVtbl NavigationVtbl;
static HRESULT STDMETHODCALLTYPE navigation_invoke(Navigation *self, ICoreWebView2 *web, ICoreWebView2NavigationStartingEventArgs *args) {
    LPWSTR uri = NULL;
    BOOL gesture = FALSE;
    const WCHAR *scheme = wcsstr(page, L"://");
    size_t origin = scheme ? (size_t)(scheme - page) + 3 + wcscspn(scheme + 3, L"/") : 0;
    ICoreWebView2NavigationStartingEventArgs_get_Uri(args, &uri);
    if (uri && !wcsncmp(uri, page, origin) && (uri[origin] == L'/' || !uri[origin])) {
        CoTaskMemFree(uri);
    } else {
        ICoreWebView2NavigationStartingEventArgs_put_Cancel(args, TRUE);
        ICoreWebView2NavigationStartingEventArgs_get_IsUserInitiated(args, &gesture);
        external(uri, gesture);
    }
    return S_OK;
}
HANDLER(Navigation, navigation, L"{9adbe429-f36d-432b-9ddc-f8881fbd76e3}");

typedef ICoreWebView2WebMessageReceivedEventHandler WebMsg;
typedef ICoreWebView2WebMessageReceivedEventHandlerVtbl WebMsgVtbl;
static HRESULT STDMETHODCALLTYPE webmsg_invoke(WebMsg *self, ICoreWebView2 *web, ICoreWebView2WebMessageReceivedEventArgs *args) {
    LPWSTR text = NULL;
    if (SUCCEEDED(ICoreWebView2WebMessageReceivedEventArgs_TryGetWebMessageAsString(args, &text)) && text) {
        if (!wcscmp(text, L"win:min")) ShowWindow(window, SW_MINIMIZE);
        else if (!wcscmp(text, L"win:max")) ShowWindow(window, IsZoomed(window) ? SW_RESTORE : SW_MAXIMIZE);
        else if (!wcscmp(text, L"win:close")) PostMessageW(window, WM_CLOSE, 0, 0);
        else if (!wcscmp(text, L"win:drag")) {
            ReleaseCapture();
            PostMessageW(window, WM_SYSCOMMAND, SC_MOVE | HTCAPTION, 0);
        }
        CoTaskMemFree(text);
    }
    return S_OK;
}
HANDLER(WebMsg, webmsg, L"{57213f19-00e6-49fa-8e07-898ea01ecbd2}");

// Integrated Windows 11 caption controls and top-strip window drag (eliminates the blank 32px native title bar).
static const WCHAR CHROME_JS[] =
    L"(()=>{"
    L"if(window!==window.top||window.__gizWinChrome)return;window.__gizWinChrome=1;"
    L"const mount=()=>{"
    L"const root=document.documentElement;if(!root)return;"
    L"root.dataset.winChrome='1';"
    L"if(!document.getElementById('giz-win-style')){"
    L"const st=document.createElement('style');st.id='giz-win-style';"
    L"st.textContent='#giz-win-bar{position:fixed;top:0;right:0;z-index:2147483647;display:flex;height:40px;pointer-events:auto}"
    L"#giz-win-bar button{width:46px;height:40px;border:0;margin:0;padding:0;background:transparent;color:var(--color-fg,#111827);display:grid;place-items:center;cursor:default;font:12px/1 system-ui,sans-serif;transition:background 90ms}"
    L"#giz-win-bar button:hover{background:color-mix(in oklab,var(--color-fg,#000) 10%,transparent)}"
    L"#giz-win-bar button.x:hover{background:#c42b1c;color:#fff}"
    L"html[data-win-chrome] .ui-workspace-tabs,html[data-win-chrome] .ui-workspace.alone .ui-chat-head{padding-inline-end:146px!important}';"
    L"(document.head||root).appendChild(st);"
    L"}"
    L"if(!document.getElementById('giz-win-bar')){"
    L"const b=document.createElement('div');b.id='giz-win-bar';b.setAttribute('data-own','');"
    L"const mk=(lbl,svg,cmd,cls)=>{const e=document.createElement('button');e.type='button';if(cls)e.className=cls;e.setAttribute('aria-label',lbl);e.innerHTML=svg;e.addEventListener('click',()=>window.chrome.webview.postMessage(cmd));return e;};"
    L"b.append(mk('Minimize','<svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\"><path d=\"M0 5h10\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\"/></svg>','win:min',''),"
    L"mk('Maximize','<svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\"><rect x=\"0.6\" y=\"0.6\" width=\"8.8\" height=\"8.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\"/></svg>','win:max',''),"
    L"mk('Close','<svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\"><path d=\"M1 1l8 8M9 1L1 9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\"/></svg>','win:close','x'));"
    L"root.appendChild(b);"
    L"}"
    L"};"
    L"const interactive=(t)=>!!(t&&t.closest&&t.closest('a,button,input,select,textarea,label,summary,[role=button],[contenteditable],#giz-win-bar'));"
    L"window.addEventListener('mousedown',(e)=>{if(e.button===0&&e.clientY<44&&!interactive(e.target)){e.preventDefault();window.chrome.webview.postMessage('win:drag');}},true);"
    L"window.addEventListener('dblclick',(e)=>{if(e.clientY<44&&!interactive(e.target)){window.chrome.webview.postMessage('win:max');}},true);"
    L"const start=()=>{mount();new MutationObserver(()=>{if(!document.getElementById('giz-win-bar'))mount();}).observe(document.documentElement,{childList:true});};"
    L"if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();"
    L"})();";

typedef ICoreWebView2CreateCoreWebView2ControllerCompletedHandler Ready;
typedef ICoreWebView2CreateCoreWebView2ControllerCompletedHandlerVtbl ReadyVtbl;
static HRESULT STDMETHODCALLTYPE ready_invoke(Ready *self, HRESULT hr, ICoreWebView2Controller *view) {
    ICoreWebView2 *web = NULL;
    if (SUCCEEDED(hr) && view && SUCCEEDED(ICoreWebView2Controller_get_CoreWebView2(view, &web))) {
        ICoreWebView2Controller_AddRef(view);
        controller = view;
        resize();
        EventRegistrationToken token;
        void *unused = NULL;
        (void)unused;
        ICoreWebView2_AddScriptToExecuteOnDocumentCreated(web, CHROME_JS, NULL);
        opened = SUCCEEDED(ICoreWebView2_add_WebMessageReceived(web, &webmsg, &token))
            && SUCCEEDED(ICoreWebView2_add_NavigationStarting(web, &navigation, &token))
            && SUCCEEDED(ICoreWebView2_add_NewWindowRequested(web, &popup, &token))
            && SUCCEEDED(ICoreWebView2_Navigate(web, page));
        ICoreWebView2_Release(web);
    }
    if (opened) {
        ShowWindow(window, SW_SHOW);
        SetForegroundWindow(window);
        ICoreWebView2Controller_MoveFocus(view, COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    } else DestroyWindow(window);
    return S_OK;
}
HANDLER(Ready, ready, L"{6c4819f3-c9b7-4260-8127-c9f5bde7f68c}");

typedef ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler Started;
typedef ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandlerVtbl StartedVtbl;
static HRESULT STDMETHODCALLTYPE started_invoke(Started *self, HRESULT hr, ICoreWebView2Environment *env) {
    if (FAILED(hr) || !env || FAILED(ICoreWebView2Environment_CreateCoreWebView2Controller(env, window, &ready)))
        DestroyWindow(window);
    return S_OK;
}
HANDLER(Started, started, L"{4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d}");

// Load only the bytes signed into this executable. Recheck under a read
// lock before LoadLibrary and delete this process's copy.
static HMODULE unpack(WCHAR *path) {
    GUID id;
    DWORD len = GetTempPathW(MAX_PATH, path);
    if (!len || len > MAX_PATH-44 || FAILED(CoCreateGuid(&id)) || !StringFromGUID2(&id, path+len, 40)) return NULL;
    wcscat(path, L".dll");
    HANDLE file = CreateFileW(path, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_TEMPORARY, NULL);
    if (file == INVALID_HANDLE_VALUE) return NULL;
    DWORD count = 0;
    BOOL ok = WriteFile(file, loader, sizeof(loader), &count, NULL) && count == sizeof(loader);
    CloseHandle(file);
    HMODULE module = NULL;
    file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, NULL);
    if (file != INVALID_HANDLE_VALUE) {
        BYTE bytes[4096];
        for (DWORD i = 0; ok && i < sizeof(loader); i += sizeof(bytes)) {
            DWORD n = min(sizeof(bytes), sizeof(loader)-i);
            ok = ReadFile(file, bytes, n, &count, NULL) && count == n && !memcmp(bytes, loader+i, n);
        }
        if (ok && GetFileSize(file, NULL) == sizeof(loader))
            module = LoadLibraryExW(path, NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
        CloseHandle(file);
    }
    if (!module) DeleteFileW(path);
    return module;
}

typedef HRESULT (STDAPICALLTYPE *CreateEnvironment)(PCWSTR, PCWSTR, ICoreWebView2EnvironmentOptions *, Started *);
__declspec(dllexport) uintptr_t gizapp_webview(LPCWSTR title, LPCWSTR url, int width, int height, LPCWSTR key, int toggle) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    HANDLE gate = CreateMutexW(NULL, FALSE, key);
    if (!gate) return 0;
    DWORD lock = WaitForSingleObject(gate, 5000);
    if (lock != WAIT_OBJECT_0 && lock != WAIT_ABANDONED) { CloseHandle(gate); return 0; }
    HWND other = FindWindowW(key, NULL);
    if (other) {
        ReleaseMutex(gate);
        CloseHandle(gate);
        if (toggle && GetForegroundWindow() == other) ShowWindow(other, SW_MINIMIZE);
        else {
            ShowWindow(other, IsIconic(other) ? SW_RESTORE : SW_SHOW);
            SetForegroundWindow(other);
        }
        return 1;
    }
    if (FAILED(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED))) {
        ReleaseMutex(gate);
        CloseHandle(gate);
        return 0;
    }
    WCHAR path[MAX_PATH], profile[MAX_PATH];
    HMODULE dll = unpack(path);
    CreateEnvironment start = dll ? (CreateEnvironment)GetProcAddress(dll, "CreateCoreWebView2EnvironmentWithOptions") : NULL;
    WNDCLASSW wc = {.lpfnWndProc=events, .hInstance=GetModuleHandleW(NULL), .lpszClassName=key,
        .hCursor=LoadCursorW(NULL, IDC_ARROW)};
    WCHAR exe[MAX_PATH];
    if (GetModuleFileNameW(NULL, exe, MAX_PATH) < MAX_PATH) ExtractIconExW(exe, 0, &wc.hIcon, NULL, 1);
    if (start && RegisterClassW(&wc) && SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, profile))
        && wcslen(profile)+wcslen(key)+2 < MAX_PATH) {
        wcscat(profile, L"\\");
        wcscat(profile, key);
        page = url;
        RECT r;
        SystemParametersInfoW(SPI_GETWORKAREA, 0, &r, 0);
        int dpi = GetDpiForSystem();
        width = min(MulDiv(width,dpi,96), r.right-r.left);
        height = min(MulDiv(height,dpi,96), r.bottom-r.top);
        window = CreateWindowW(key, title, WS_OVERLAPPEDWINDOW, (r.right+r.left-width)/2,
            (r.top+r.bottom-height)/2, width, height, NULL, NULL, wc.hInstance, NULL);
        if (window) {
            ReleaseMutex(gate);
            theme();
            if (SUCCEEDED(start(NULL, profile, NULL, &started))) {
                MSG msg;
                while (GetMessageW(&msg, NULL, 0, 0) > 0) {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
            if (controller) {
                ICoreWebView2Controller_Close(controller);
                ICoreWebView2Controller_Release(controller);
            }
            if (IsWindow(window)) DestroyWindow(window);
        }
    }
    if (dll) { FreeLibrary(dll); DeleteFileW(path); }
    if (!window) ReleaseMutex(gate);
    CloseHandle(gate);
    CoUninitialize();
    return opened;
}
