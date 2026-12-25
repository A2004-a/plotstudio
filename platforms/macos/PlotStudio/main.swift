import AppKit
import WebKit

final class PlotStudioAppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var activeDownloads: [ObjectIdentifier: URL] = [:]
    private var pageReady = false
    private var pendingFiles: [URL] = []
    /// Hosts that answer without CORS headers and are fetched natively for the search hub.
    private let fetchHosts: Set<String> = ["export.arxiv.org"]

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenuBar()

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.userContentController.add(self, name: "psExport")
        config.userContentController.add(self, name: "psWindow")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "psFetch")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "psCopy")

        let earlyScript = """
        (function(){
          try {
            if (location.protocol === 'file:' && location.search.indexOf('psapp=') < 0) {
              history.replaceState(null, '', location.pathname + '?psapp=mac' + (location.hash || ''));
            }
          } catch (e) {}
          /* The web view refuses clipboard writes once a graph has taken a moment to draw, so copying goes through the app. */
          try {
            var send = function(o) { return window.webkit.messageHandlers.psCopy.postMessage(o); }, old = navigator.clipboard;
            var b64 = function(blob) { return new Promise(function(ok, no) { var r = new FileReader(); r.onload = function() { ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(blob); }); };
            window.ClipboardItem = function(d) { this.types = Object.keys(d); this.getType = async function(t) { return d[t]; }; };
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
              writeText: function(t) { return send({ text: String(t) }); },
              write: async function(items) {
                var o = {};
                for (var it of items) for (var t of it.types) {
                  var v = await it.getType(t);
                  if (t === 'image/png') o.png = await b64(v); else if (t === 'text/plain') o.text = typeof v === 'string' ? v : await v.text(); else if (t === 'text/html') o.html = typeof v === 'string' ? v : await v.text();
                }
                return send(o);
              },
              readText: function() { return send({ read: '1' }); },
              read: function() { return old && old.read ? old.read() : Promise.reject(new Error('Use Command-V to paste.')); }
            } });
          } catch (e) {}
        })();
        """
        config.userContentController.addUserScript(
            WKUserScript(source: earlyScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )

        let bridgeScript = """
        (function(){
          if (window.__psMacHooked) return;
          window.__psMacHooked = true;
          /* The header is the window's title bar: empty areas drag, double-click zooms. */
          document.addEventListener('mousedown', function(e) {
            if (e.button || !e.target.closest('#titlebar') || e.target.closest('button,input,select,a,.m-drop')) return;
            window.webkit.messageHandlers.psWindow.postMessage(e.detail === 2 ? 'zoom' : 'drag');
          });
          window.__psOpenNative = async function(name, b64) {
            /* let the last project come back first, then give a data file its own sheet and graph */
            for (var w = 0; window.__psRestorePending && w < 1200; w++) await new Promise(function(r){ setTimeout(r, 100); });
            if (!/\\.json$/i.test(name) && window.psHasProjectContent(window.serializeProject())) { window.addSheet(); window.addGraph(); }
            var bin = atob(b64), u8 = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            var input = document.getElementById(/\\.json$/i.test(name) ? 'fileInputProject' : /\\.xls[xm]?$/i.test(name) ? 'fileInputXlsx' : 'fileInputCsv');
            var dt = new DataTransfer();
            dt.items.add(new File([u8], name));
            input.files = dt.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
          };
          function postBlob(blob, name) {
            var r = new FileReader();
            r.onload = function() {
              window.webkit.messageHandlers.psExport.postMessage({
                dataUrl: String(r.result || ''),
                name: name || 'plotstudio-export.dat'
              });
            };
            r.readAsDataURL(blob);
          }
          var origSave = window.psSave;
          var origDeliver = window.psDeliver;
          window.psDeliver = function(blob, name) {
            if (window.__psCap && typeof origDeliver === 'function') {
              return origDeliver(blob, name);
            }
            try {
              postBlob(blob, name);
            } catch (e) {
              if (typeof origDeliver === 'function') return origDeliver(blob, name);
            }
          };
          window.psSave = function(blob, name) {
            if (window.__psCap && typeof window.psDeliver === 'function') {
              return window.psDeliver(blob, name);
            }
            try {
              postBlob(blob, name);
            } catch (e) {
              if (typeof origSave === 'function') return origSave(blob, name);
            }
          };
        })();
        """
        config.userContentController.addUserScript(
            WKUserScript(source: bridgeScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )

        let frame = NSRect(x: 0, y: 0, width: 1360, height: 860)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "PlotStudio"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.toolbar = NSToolbar(identifier: "main")
        window.toolbar?.showsBaselineSeparator = false
        if #available(macOS 11.0, *) { window.toolbarStyle = .unifiedCompact }
        window.backgroundColor = NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? NSColor(red: 0.08, green: 0.09, blue: 0.106, alpha: 1) : NSColor(red: 0.933, green: 0.941, blue: 0.953, alpha: 1) }
        NotificationCenter.default.addObserver(self, selector: #selector(fullScreenChanged), name: NSWindow.didEnterFullScreenNotification, object: window)
        NotificationCenter.default.addObserver(self, selector: #selector(fullScreenChanged), name: NSWindow.didExitFullScreenNotification, object: window)
        window.minSize = NSSize(width: 900, height: 600)
        window.center()
        window.setFrameAutosaveName("PlotStudioMainWindow")

        webView = WKWebView(frame: frame, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        window.contentView = webView

        if let htmlUrl = Bundle.main.url(forResource: "PlotStudio", withExtension: "html") {
            webView.loadFileURL(htmlUrl, allowingReadAccessTo: htmlUrl.deletingLastPathComponent())
        } else {
            let errHtml = """
            <!doctype html><html><body style="font-family:-apple-system,sans-serif;padding:40px;">
            <h2>PlotStudio Resource Missing</h2>
            <p>Could not locate <code>PlotStudio.html</code> inside the application bundle.</p>
            </body></html>
            """
            webView.loadHTMLString(errHtml, baseURL: nil)
        }

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    // MARK: - Lifecycle, files and window

    /// Autosave runs on a delay, so quitting straight after an edit used to lose it. Wait for the save (max 3 s).
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard pageReady, let wv = webView else { return .terminateNow }
        var replied = false
        let finish = { if !replied { replied = true; sender.reply(toApplicationShouldTerminate: true) } }
        wv.callAsyncJavaScript("if (window.psFlushAutosave) await window.psFlushAutosave(); return true;", arguments: [:], in: nil, in: .page) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { finish() }
        return .terminateLater
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        pendingFiles.append(contentsOf: urls.filter { $0.isFileURL })
        openPendingFiles()
    }

    private func openPendingFiles() {
        guard pageReady, !pendingFiles.isEmpty else { return }
        let url = pendingFiles.removeFirst()
        pendingFiles.removeAll()
        do {
            let data = try Data(contentsOf: url)
            webView.callAsyncJavaScript("window.__psOpenNative(name, data)", arguments: ["name": url.lastPathComponent, "data": data.base64EncodedString()], in: nil, in: .page)
            NSDocumentController.shared.noteNewRecentDocumentURL(url)
        } catch {
            showAlert(title: "Could not open \(url.lastPathComponent)", message: error.localizedDescription)
        }
    }

    @objc private func openFile() {
        let panel = NSOpenPanel()
        panel.allowedFileTypes = ["csv", "tsv", "txt", "dat", "asc", "xlsx", "xls", "json"]
        panel.beginSheetModal(for: window) { r in
            if r == .OK, let u = panel.url { self.pendingFiles = [u]; self.openPendingFiles() }
        }
    }

    @objc private func fullScreenChanged() {
        run("document.documentElement.classList.toggle('ps-full', \(window.styleMask.contains(.fullScreen)))")
    }

    private func run(_ js: String) { webView?.evaluateJavaScript(js, completionHandler: nil) }
    private func click(_ id: String) { run("(document.getElementById('\(id)')||{click(){}}).click()") }
    @objc private func newProject() { click("mNewProject") }
    @objc private func saveProject() { click("mSaveProject") }
    @objc private func exportGraph() { click("tbExportPng") }
    @objc private func openSearch() { run("PSSearchHub.open('all')") }
    @objc private func searchPapers() { run("PSSearchHub.open('papers')") }
    @objc private func searchData() { run("PSSearchHub.open('data')") }
    @objc private func toggleLeft() { run("psTogglePane('left')") }
    @objc private func toggleRight() { run("psTogglePane('right')") }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        fullScreenChanged()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.openPendingFiles() }
    }

    /// A crashed web process leaves a blank window; reload brings back the autosaved project.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        pageReady = false
        webView.reload()
    }

    // MARK: - Native fetch for the search hub

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        if message.name == "psCopy" {
            guard let o = message.body as? [String: String] else { replyHandler(nil, "nothing to copy"); return }
            if o["read"] != nil { replyHandler(NSPasteboard.general.string(forType: .string) ?? "", nil); return }
            let item = NSPasteboardItem()
            var any = false
            if let b = o["png"], let d = Data(base64Encoded: b), !d.isEmpty {
                item.setData(d, forType: .png)
                if let tiff = NSImage(data: d)?.tiffRepresentation { item.setData(tiff, forType: .tiff) }
                any = true
            }
            if let h = o["html"] { item.setString(h, forType: .html); any = true }
            if let t = o["text"] { item.setString(t, forType: .string); any = true }
            guard any else { replyHandler(nil, "nothing to copy"); return }
            NSPasteboard.general.clearContents()
            if NSPasteboard.general.writeObjects([item]) { replyHandler(true, nil) } else { replyHandler(nil, "the clipboard is not available") }
            return
        }
        guard let s = message.body as? String, let url = URL(string: s), url.scheme == "https", let host = url.host, fetchHosts.contains(host) else {
            replyHandler(nil, "blocked address")
            return
        }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpShouldHandleCookies = false
        URLSession.shared.dataTask(with: req) { data, resp, err in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            DispatchQueue.main.async {
                if let d = data, code == 200 { replyHandler(String(decoding: d, as: UTF8.self), nil) }
                else { replyHandler(nil, err?.localizedDescription ?? "HTTP \(code)") }
            }
        }.resume()
    }

    // MARK: - Menu Bar

    private func buildMenuBar() {
        let mainMenu = NSMenu()
        NSApp.mainMenu = mainMenu

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenuItem.submenu = appMenu
        appMenu.addItem(withTitle: "About PlotStudio", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide PlotStudio", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit PlotStudio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let fileMenuItem = NSMenuItem()
        mainMenu.addItem(fileMenuItem)
        let fileMenu = NSMenu(title: "File")
        fileMenuItem.submenu = fileMenu
        fileMenu.addItem(withTitle: "New Project", action: #selector(newProject), keyEquivalent: "n")
        fileMenu.addItem(withTitle: "Open…", action: #selector(openFile), keyEquivalent: "o")
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "Save Project…", action: #selector(saveProject), keyEquivalent: "s")
        fileMenu.addItem(withTitle: "Export Graph as PNG…", action: #selector(exportGraph), keyEquivalent: "e")
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "Reload Workbench", action: #selector(reloadPage), keyEquivalent: "r")
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "Print / Save as PDF…", action: #selector(printPage), keyEquivalent: "p")
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Edit")
        editMenuItem.submenu = editMenu
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Search Everything…", action: #selector(openSearch), keyEquivalent: "k")
        editMenu.addItem(withTitle: "Search Papers…", action: #selector(searchPapers), keyEquivalent: "")
        editMenu.addItem(withTitle: "Search Datasets…", action: #selector(searchData), keyEquivalent: "")

        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "View")
        viewMenuItem.submenu = viewMenu
        viewMenu.addItem(withTitle: "Toggle Project Sidebar", action: #selector(toggleLeft), keyEquivalent: "1")
        viewMenu.addItem(withTitle: "Toggle Analysis Sidebar", action: #selector(toggleRight), keyEquivalent: "2")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Actual Size", action: #selector(resetZoom), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomIn), keyEquivalent: "+")
        viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOut), keyEquivalent: "-")
        viewMenu.addItem(.separator())
        let fullItem = viewMenu.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullItem.keyEquivalentModifierMask = [.command, .control]

        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(.separator())
        windowMenu.addItem(withTitle: "Bring All to Front", action: #selector(NSApplication.arrangeInFront(_:)), keyEquivalent: "")
        NSApp.windowsMenu = windowMenu

        let helpMenuItem = NSMenuItem()
        mainMenu.addItem(helpMenuItem)
        let helpMenu = NSMenu(title: "Help")
        helpMenuItem.submenu = helpMenu
        helpMenu.addItem(withTitle: "PlotStudio on GitHub", action: #selector(openDocs), keyEquivalent: "")
        NSApp.helpMenu = helpMenu
    }

    @objc private func reloadPage() {
        webView?.reload()
    }

    @objc private func resetZoom() {
        webView?.pageZoom = 1.0
    }

    @objc private func zoomIn() {
        guard let wv = webView else { return }
        wv.pageZoom = min(2.5, wv.pageZoom + 0.1)
    }

    @objc private func zoomOut() {
        guard let wv = webView else { return }
        wv.pageZoom = max(0.5, wv.pageZoom - 0.1)
    }

    @objc private func printPage() {
        guard let wv = webView else { return }
        let printInfo = NSPrintInfo.shared
        let op = wv.printOperation(with: printInfo)
        op.showsPrintPanel = true
        op.showsProgressPanel = true
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    @objc private func openDocs() {
        if let url = URL(string: "https://github.com/A2004-a/plotstudio") {
            NSWorkspace.shared.open(url)
        }
    }

    // MARK: - Native Export Bridge (psSave / psDeliver)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "psWindow" {
            if message.body as? String == "zoom" { window.performZoom(nil) }
            else if message.body as? String == "fullscreen" { window.toggleFullScreen(nil) }
            else if let ev = NSApp.currentEvent { window.performDrag(with: ev) }
            return
        }
        guard message.name == "psExport",
              let body = message.body as? [String: String],
              let dataUrl = body["dataUrl"],
              let comma = dataUrl.firstIndex(of: ",") else { return }

        let suggestedName = body["name"] ?? "plotstudio-export.dat"
        let meta = String(dataUrl[..<comma])
        let payload = String(dataUrl[dataUrl.index(after: comma)...])
        let fileData: Data? = meta.contains(";base64")
            ? Data(base64Encoded: payload)
            : payload.removingPercentEncoding?.data(using: .utf8)

        guard let data = fileData else { return }
        promptSave(suggestedName: suggestedName) { destUrl in
            do {
                try data.write(to: destUrl, options: .atomic)
            } catch {
                self.showAlert(title: "Export Failed", message: error.localizedDescription)
            }
        }
    }

    private func promptSave(suggestedName: String, onSelect: @escaping (URL) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedName
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { response in
            if response == .OK, let url = panel.url {
                onSelect(url)
            }
        }
    }

    private func showAlert(title: String, message: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.beginSheetModal(for: window, completionHandler: nil)
    }

    // MARK: - WKUIDelegate (Open File, Alerts, Confirms, Prompts, Popups)

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseFiles = true
        if #available(macOS 12.0, *) {
            panel.canChooseDirectories = parameters.allowsDirectories
        } else {
            panel.canChooseDirectories = false
        }
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = "PlotStudio"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = "PlotStudio"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn)
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = "PlotStudio"
        alert.informativeText = prompt
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn ? input.stringValue : nil)
        }
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url,
           url.scheme == "http" || url.scheme == "https" {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    // MARK: - WKNavigationDelegate

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if #available(macOS 11.3, *), navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        if let url = navigationAction.request.url,
           url.scheme == "http" || url.scheme == "https" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if #available(macOS 11.3, *), !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }
}

@available(macOS 11.3, *)
extension PlotStudioAppDelegate: WKDownloadDelegate {
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename.isEmpty ? "plotstudio-export.dat" : suggestedFilename
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { resp in
            if resp == .OK, let dest = panel.url {
                try? FileManager.default.removeItem(at: dest)
                self.activeDownloads[ObjectIdentifier(download)] = dest
                completionHandler(dest)
            } else {
                completionHandler(nil)
            }
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        activeDownloads.removeValue(forKey: ObjectIdentifier(download))
    }

    func downloadDidFinish(_ download: WKDownload) {
        activeDownloads.removeValue(forKey: ObjectIdentifier(download))
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = PlotStudioAppDelegate()
app.delegate = delegate
app.run()
