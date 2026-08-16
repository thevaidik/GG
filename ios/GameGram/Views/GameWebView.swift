// Location: ios/GameGram/Views/GameWebView.swift
import SwiftUI
import WebKit

public struct GameWebView: UIViewRepresentable {
    public let gameURL: URL?
    @ObservedObject public var bridgeController: GameBridgeController
    public let isSoundMuted: Bool

    public init(
        gameURL: URL?,
        bridgeController: GameBridgeController,
        isSoundMuted: Bool = false
    ) {
        self.gameURL = gameURL
        self.bridgeController = bridgeController
        self.isSoundMuted = isSoundMuted
    }

    public func makeCoordinator() -> Coordinator {
        Coordinator(bridgeController: bridgeController)
    }

    public func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()

        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.preferences.isElementFullscreenEnabled = true

        let userContentController = WKUserContentController()
        let weakHandler = WeakScriptMessageHandler(receiver: context.coordinator)
        userContentController.add(weakHandler, name: "gameBridge")
        configuration.userContentController = userContentController

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = .black

        bridgeController.attachWebView(webView)
        context.coordinator.webView = webView

        loadGame(in: webView)

        return webView
    }

    public func updateUIView(_ uiView: WKWebView, context: Context) {
        if bridgeController.isSoundEnabled == isSoundMuted {
            bridgeController.setSoundEnabled(!isSoundMuted)
        }

        let safeArea = uiView.safeAreaInsets
        bridgeController.setSafeArea(
            top: Double(safeArea.top),
            bottom: Double(safeArea.bottom),
            left: Double(safeArea.left),
            right: Double(safeArea.right)
        )
    }

    public static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "gameBridge")
        uiView.stopLoading()
        uiView.navigationDelegate = nil
        coordinator.bridgeController.detachWebView()
        coordinator.webView = nil
    }

    private func loadGame(in webView: WKWebView) {
        guard let gameURL = gameURL else {
            webView.loadHTMLString("<html><body style='background:#050510;color:white;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;'><h3>Game Not Found</h3></body></html>", baseURL: nil)
            return
        }

        if gameURL.isFileURL {
            let directory = gameURL.deletingLastPathComponent()
            webView.loadFileURL(gameURL, allowingReadAccessTo: directory)
        } else {
            var request = URLRequest(url: gameURL)
            request.cachePolicy = .useProtocolCachePolicy
            request.timeoutInterval = 15.0
            webView.load(request)
        }
    }

    // MARK: - Coordinator
    public final class Coordinator: NSObject, WKNavigationDelegate, ScriptMessageReceiver {
        public let bridgeController: GameBridgeController
        public weak var webView: WKWebView?

        public init(bridgeController: GameBridgeController) {
            self.bridgeController = bridgeController
            super.init()
        }

        public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            bridgeController.userContentController(userContentController, didReceive: message)
        }

        public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            let insets = webView.safeAreaInsets
            bridgeController.setSafeArea(
                top: Double(insets.top),
                bottom: Double(insets.bottom),
                left: Double(insets.left),
                right: Double(insets.right)
            )
        }

        public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            print("[GameWebView] WebContent process terminated by OS. Reloading...")
            webView.reload()
        }

        public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            print("[GameWebView] Navigation failed: \(error.localizedDescription)")
        }

        public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            print("[GameWebView] Provisional navigation failed: \(error.localizedDescription)")
        }
    }
}
