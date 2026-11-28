import UIKit
import WebKit

class ViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate {
    private var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.userContentController.add(self, name: "psExport")

        let bridgeScript = """
        (function(){
          if(window.__psIosHooked)return; window.__psIosHooked=true;
          var orig=window.psSave;
          window.psSave=function(blob,name){
            try{
              var r=new FileReader();
              r.onload=function(){window.webkit.messageHandlers.psExport.postMessage({dataUrl:r.result,name:name||'plotstudio-export.dat'});};
              r.readAsDataURL(blob);
            }catch(e){if(orig)orig(blob,name);}
          };
        })();
        """
        config.userContentController.addUserScript(
            WKUserScript(source: bridgeScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        view.addSubview(webView)

        if let htmlUrl = Bundle.main.url(forResource: "PlotStudio", withExtension: "html") {
            webView.loadFileURL(htmlUrl, allowingReadAccessTo: htmlUrl.deletingLastPathComponent())
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: String],
              let dataUrl = body["dataUrl"],
              let comma = dataUrl.firstIndex(of: ",") else { return }
        let fileName = body["name"] ?? "plotstudio-export.dat"
        let meta = String(dataUrl[..<comma])
        let payload = String(dataUrl[dataUrl.index(after: comma)...])
        let data: Data? = meta.contains(";base64")
            ? Data(base64Encoded: payload)
            : payload.removingPercentEncoding?.data(using: .utf8)
        guard let fileData = data else { return }
        let tmpUrl = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        do {
            try fileData.write(to: tmpUrl)
            let picker = UIActivityViewController(activityItems: [tmpUrl], applicationActivities: nil)
            if let pop = picker.popoverPresentationController {
                pop.sourceView = view
                pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            }
            present(picker, animated: true)
        } catch {}
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: "PlotStudio", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: "PlotStudio", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
