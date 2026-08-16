// Location: ios/GameGram/Bridge/GameBridgeController.swift
import Foundation
import WebKit
import UIKit
import Combine

@MainActor
public final class GameBridgeController: ObservableObject, ScriptMessageReceiver {

    // MARK: - Published State
    @Published public private(set) var isReady: Bool = false
    @Published public private(set) var currentScore: Int = 0
    @Published public private(set) var isGameOver: Bool = false
    @Published public private(set) var lastGameOver: GameOverPayload? = nil
    @Published public private(set) var isSoundEnabled: Bool = true
    @Published public private(set) var isPaused: Bool = false
    @Published public private(set) var readyMetadata: ReadyPayload? = nil

    // MARK: - Callbacks
    public var onReady: ((ReadyPayload) -> Void)?
    public var onScoreUpdate: ((ScoreUpdatePayload) -> Void)?
    public var onGameOver: ((GameOverPayload) -> Void)?
    public var onHaptic: ((HapticPayload) -> Void)?
    public var onRequestAudio: ((RequestAudioPayload) -> Void)?
    public var onLog: ((LogPayload) -> Void)?

    // MARK: - WebView Reference
    private weak var webView: WKWebView?

    // MARK: - Haptic Feedback Generators
    private let lightImpact = UIImpactFeedbackGenerator(style: .light)
    private let mediumImpact = UIImpactFeedbackGenerator(style: .medium)
    private let heavyImpact = UIImpactFeedbackGenerator(style: .heavy)
    private let notificationFeedback = UINotificationFeedbackGenerator()
    private let selectionFeedback = UISelectionFeedbackGenerator()

    // MARK: - Initialization
    public init() {
        lightImpact.prepare()
        mediumImpact.prepare()
        heavyImpact.prepare()
    }

    public func attachWebView(_ webView: WKWebView) {
        self.webView = webView
    }

    public func detachWebView() {
        self.webView = nil
    }

    // MARK: - ScriptMessageReceiver Conformance
    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "gameBridge" else { return }

        do {
            let (_, event) = try BridgeMessageParser.parse(rawBody: message.body)
            handleGameEvent(event)
        } catch {
            print("[GameBridgeController] Error parsing message from WebKit: \(error.localizedDescription)")
        }
    }

    // MARK: - Event Dispatcher
    public func handleGameEvent(_ event: GameEvent) {
        switch event {
        case .ready(let payload):
            isReady = true
            readyMetadata = payload
            if let initScore = payload.initialScore {
                currentScore = initScore
            }
            onReady?(payload)

        case .scoreUpdate(let payload):
            currentScore = payload.score
            onScoreUpdate?(payload)

        case .gameOver(let payload):
            isGameOver = true
            lastGameOver = payload
            currentScore = payload.finalScore
            triggerHaptic(style: .warning)
            onGameOver?(payload)

        case .haptic(let payload):
            triggerHaptic(style: payload.style)
            onHaptic?(payload)

        case .requestAudio(let payload):
            onRequestAudio?(payload)

        case .log(let payload):
            onLog?(payload)

        case .unknown(let type, _):
            print("[GameBridgeController] Received unknown event type: \(type)")
        }
    }

    // MARK: - Native Haptic Execution
    public func triggerHaptic(style: HapticStyle) {
        switch style {
        case .light:
            lightImpact.impactOccurred()
        case .medium:
            mediumImpact.impactOccurred()
        case .heavy:
            heavyImpact.impactOccurred()
        case .success:
            notificationFeedback.notificationOccurred(.success)
        case .warning:
            notificationFeedback.notificationOccurred(.warning)
        case .error:
            notificationFeedback.notificationOccurred(.error)
        case .selection:
            selectionFeedback.selectionChanged()
        }
    }

    // MARK: - Host Commands Execution
    public func sendCommand(_ command: HostCommand, completion: ((Result<Any?, Error>) -> Void)? = nil) {
        guard let webView = webView else {
            completion?(.failure(BridgeParserError.decodingFailed("WebView not attached")))
            return
        }

        let jsString = command.javaScriptString

        webView.evaluateJavaScript(jsString) { result, error in
            if let error = error {
                print("[GameBridgeController] Error executing JS command '\(command.commandName)': \(error)")
                completion?(.failure(error))
            } else {
                completion?(.success(result))
            }
        }
    }

    // MARK: - Command Convenience Helpers
    public func start() {
        isPaused = false
        isGameOver = false
        sendCommand(.start)
    }

    public func pause() {
        isPaused = true
        sendCommand(.pause)
    }

    public func resume() {
        isPaused = false
        sendCommand(.resume)
    }

    public func restart() {
        isPaused = false
        isGameOver = false
        currentScore = 0
        sendCommand(.restart)
    }

    public func setSoundEnabled(_ enabled: Bool) {
        isSoundEnabled = enabled
        sendCommand(.setSoundEnabled(enabled))
    }

    public func setSafeArea(top: Double, bottom: Double, left: Double, right: Double) {
        sendCommand(.setSafeArea(top: top, bottom: bottom, left: left, right: right))
    }

    public func setTheme(_ theme: String) {
        sendCommand(.setTheme(theme))
    }
}
