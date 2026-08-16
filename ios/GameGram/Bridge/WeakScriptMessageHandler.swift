// Location: ios/GameGram/Bridge/WeakScriptMessageHandler.swift
import Foundation
import WebKit

// MARK: - Script Message Receiver Protocol

/// Protocol for objects that receive WKScriptMessage callbacks on the MainActor
@MainActor
public protocol ScriptMessageReceiver: AnyObject {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage)
}

// MARK: - Weak Script Message Handler Proxy

/// A memory-safe proxy for `WKScriptMessageHandler` holding a weak reference
/// to its receiver delegate, preventing retain cycles with `WKUserContentController`.
public final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var receiver: (any ScriptMessageReceiver)?

    @MainActor
    public init(receiver: any ScriptMessageReceiver) {
        self.receiver = receiver
        super.init()
    }

    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        Task { @MainActor in
            self.receiver?.userContentController(userContentController, didReceive: message)
        }
    }
}
