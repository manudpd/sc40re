import GameController
import UIKit
import WebKit

private let appBackground = UIColor(red: 7 / 255, green: 9 / 255, blue: 12 / 255, alpha: 1)

final class WebViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate {
    private var webView: WKWebView!
    private var keepAwake = false
    private lazy var volumeButtons = VolumeButtons(onPress: { [weak self] dir in
        self?.send(["type": "volume", "dir": dir])
    })

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = appBackground

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(SchemeHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addUserScript(WKUserScript(
            source: "window.SC40RE_NATIVE = { platform: 'ios', version: 1 };",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        config.userContentController.add(WeakMessageHandler(self), name: "sc40re")

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        // Sin fondo blanco mientras carga; .never deja que env(safe-area-inset-*) funcione en CSS
        webView.isOpaque = false
        webView.backgroundColor = appBackground
        webView.scrollView.backgroundColor = appBackground
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.uiDelegate = self
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        view.addSubview(webView)
        webView.load(URLRequest(url: URL(string: "app://sc40re/index.html")!))

        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(hookKeyboard), name: .GCKeyboardDidConnect, object: nil)
        center.addObserver(self, selector: #selector(didEnterBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(didBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        hookKeyboard()
    }

    // Cada tecla física (mandos BT que actúan como teclado) va a JS como evento 'key'
    @objc private func hookKeyboard() {
        GCKeyboard.coalesced?.keyboardInput?.keyChangedHandler = { [weak self] _, _, keyCode, pressed in
            self?.send(["type": "key", "code": KeyCodes.dom(keyCode), "down": pressed])
        }
    }

    @objc private func didEnterBackground() {
        UIApplication.shared.isIdleTimerDisabled = false
    }

    // Al volver, la pantalla sigue encendida si JS lo había pedido
    @objc private func didBecomeActive() {
        UIApplication.shared.isIdleTimerDisabled = keepAwake
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String,
              let on = body["on"] as? Bool else { return }
        switch type {
        case "volumeButtons":
            volumeButtons.setOn(on, in: view)
        case "keepAwake":
            keepAwake = on
            UIApplication.shared.isIdleTimerDisabled = on
        default:
            break
        }
    }

    // Sin esto, confirm() devuelve false en WKWebView (nuevo partido, abandonar, borrar historial)
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    // Native -> JS: window 'sc40re-native' con el detail en JSON
    private func send(_ detail: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: detail),
              let json = String(data: data, encoding: .utf8) else { return }
        let js = "window.dispatchEvent(new CustomEvent('sc40re-native',{detail:\(json)}))"
        DispatchQueue.main.async { [weak self] in
            self?.webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}

// WKUserContentController retiene su handler: proxy débil para no retener el controlador
final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
