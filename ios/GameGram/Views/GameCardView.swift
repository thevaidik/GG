// Location: ios/GameGram/Views/GameCardView.swift
import SwiftUI

public struct GameCardView: View {
    public let game: GameItem
    public let isActive: Bool
    public let isMuted: Bool
    public let currentScore: Int
    public let highScore: Int
    public let isLiked: Bool
    public let likeCount: Int
    public let onScoreUpdate: (Int) -> Void
    public let onGameOver: (Int, [String: Any]) -> Void
    public let onToggleMute: () -> Void
    public let onRestart: () -> Void
    public let onToggleLike: () -> Void

    @StateObject private var bridgeController = GameBridgeController()
    @State private var isRendered: Bool = false

    public init(
        game: GameItem,
        isActive: Bool,
        isMuted: Bool,
        currentScore: Int,
        highScore: Int,
        isLiked: Bool,
        likeCount: Int,
        onScoreUpdate: @escaping (Int) -> Void,
        onGameOver: @escaping (Int, [String: Any]) -> Void,
        onToggleMute: @escaping () -> Void,
        onRestart: @escaping () -> Void,
        onToggleLike: @escaping () -> Void
    ) {
        self.game = game
        self.isActive = isActive
        self.isMuted = isMuted
        self.currentScore = currentScore
        self.highScore = highScore
        self.isLiked = isLiked
        self.likeCount = likeCount
        self.onScoreUpdate = onScoreUpdate
        self.onGameOver = onGameOver
        self.onToggleMute = onToggleMute
        self.onRestart = onRestart
        self.onToggleLike = onToggleLike
    }

    public var body: some View {
        ZStack {
            // Background WebKit Canvas Layer
            if isRendered {
                GameWebView(
                    gameURL: game.resolvedURL(),
                    bridgeController: bridgeController,
                    isSoundMuted: isMuted
                )
                .ignoresSafeArea()
            } else {
                Color.black.ignoresSafeArea()
            }

            // Foreground HUD Layer
            OverlayControlsView(
                game: game,
                currentScore: currentScore,
                highScore: highScore,
                isMuted: isMuted,
                isLiked: isLiked,
                likeCount: likeCount,
                onToggleLike: onToggleLike,
                onToggleMute: onToggleMute,
                onRestart: {
                    bridgeController.restart()
                    onRestart()
                }
            )
        }
        .clipped()
        .onAppear {
            isRendered = true
            bridgeController.onScoreUpdate = { payload in
                onScoreUpdate(payload.score)
            }
            bridgeController.onGameOver = { payload in
                var stats: [String: Any] = [:]
                if let dur = payload.durationSeconds {
                    stats["durationSeconds"] = Int(dur)
                }
                onGameOver(payload.finalScore, stats)
            }
            if isActive {
                bridgeController.resume()
                bridgeController.setSoundEnabled(!isMuted)
            } else {
                bridgeController.pause()
                bridgeController.setSoundEnabled(false)
            }
        }
        .onDisappear {
            isRendered = false
        }
        .onChange(of: isActive) { oldActive, newActive in
            if newActive {
                bridgeController.resume()
                bridgeController.setSoundEnabled(!isMuted)
            } else {
                bridgeController.pause()
                bridgeController.setSoundEnabled(false)
            }
        }
        .onChange(of: isMuted) { oldMuted, newMuted in
            if isActive {
                bridgeController.setSoundEnabled(!newMuted)
            }
        }
    }
}
