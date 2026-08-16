// Location: ios/GameGram/ViewModels/FeedViewModel.swift
import Foundation
import SwiftUI
import Combine

@MainActor
public final class FeedViewModel: ObservableObject {
    @Published public var games: [GameItem] = []
    @Published public var activeGameId: String? = nil
    @Published public var isSoundMuted: Bool = false
    @Published public var isLoading: Bool = false
    @Published public var errorMessage: String? = nil
    @Published public var currentScores: [String: Int] = [:]
    @Published public var highScores: [String: Int] = [:]
    @Published public var gameOverState: GameOverData? = nil
    @Published public var isLikedByGame: [String: Bool] = [:]
    @Published public var likeCountByGame: [String: Int] = [:]
    @Published public var isOfflineMode: Bool = false

    // Command bus for views / coordinators to observe host commands
    public let commandSubject = PassthroughSubject<(gameId: String, command: String, payload: [String: Any]), Never>()

    private let apiClient: GameGramAPIClientProtocol

    public init(apiClient: GameGramAPIClientProtocol = GameGramAPIClient.shared) {
        self.apiClient = apiClient
    }

    public func loadFeed() async {
        guard games.isEmpty else { return }
        isLoading = true
        errorMessage = nil

        do {
            let fetched = try await apiClient.fetchGames()
            self.games = fetched
            self.isOfflineMode = false
            if let first = fetched.first {
                self.activeGameId = first.id
                if self.highScores[first.id] == nil {
                    self.highScores[first.id] = 0
                }
                if self.currentScores[first.id] == nil {
                    self.currentScores[first.id] = 0
                }
            }
            for g in fetched {
                if self.likeCountByGame[g.id] == nil {
                    self.likeCountByGame[g.id] = 128
                }
                if self.isLikedByGame[g.id] == nil {
                    self.isLikedByGame[g.id] = false
                }
            }
        } catch {
            self.games = GameItem.sampleGames
            if let first = GameItem.sampleGames.first {
                self.activeGameId = first.id
                if self.highScores[first.id] == nil {
                    self.highScores[first.id] = 0
                }
                if self.currentScores[first.id] == nil {
                    self.currentScores[first.id] = 0
                }
            }
            for g in GameItem.sampleGames {
                if self.likeCountByGame[g.id] == nil {
                    self.likeCountByGame[g.id] = 128
                }
                if self.isLikedByGame[g.id] == nil {
                    self.isLikedByGame[g.id] = false
                }
            }
            self.isOfflineMode = true
            self.errorMessage = "Using offline game catalog"
        }

        isLoading = false
    }

    public func handleActiveGameChanged(to newGameId: String?) {
        guard let newGameId = newGameId, newGameId != activeGameId else { return }
        let oldGameId = activeGameId
        activeGameId = newGameId

        // Pause previous game and disable sound
        if let oldId = oldGameId {
            sendCommand(to: oldId, command: "pause")
            sendCommand(to: oldId, command: "setSoundEnabled", payload: ["enabled": false])
        }

        // Resume new active game and restore sound
        sendCommand(to: newGameId, command: "resume")
        sendCommand(to: newGameId, command: "setSoundEnabled", payload: ["enabled": !isSoundMuted])
    }

    public func toggleMute() {
        isSoundMuted.toggle()
        if let activeId = activeGameId {
            sendCommand(to: activeId, command: "setSoundEnabled", payload: ["enabled": !isSoundMuted])
        }
    }

    public func toggleLike(for gameId: String) {
        let current = isLikedByGame[gameId] ?? false
        isLikedByGame[gameId] = !current
        let count = likeCountByGame[gameId] ?? 0
        likeCountByGame[gameId] = current ? max(0, count - 1) : count + 1
    }

    public func restartCurrentGame() {
        guard let activeId = activeGameId else { return }
        currentScores[activeId] = 0
        dismissGameOver()
        sendCommand(to: activeId, command: "restart")
        sendCommand(to: activeId, command: "setSoundEnabled", payload: ["enabled": !isSoundMuted])
    }

    public func handleScoreUpdate(gameId: String, score: Int, combo: Int? = nil) {
        currentScores[gameId] = score
        let currentHigh = highScores[gameId] ?? 0
        if score > currentHigh {
            highScores[gameId] = score
        }
    }

    public func handleGameOver(gameId: String, finalScore: Int, stats: [String: Any] = [:]) {
        currentScores[gameId] = finalScore
        let previousHigh = highScores[gameId] ?? 0
        let isNewHigh = finalScore > previousHigh
        if isNewHigh {
            highScores[gameId] = finalScore
        }

        let duration = stats["durationSeconds"] as? Int ?? (stats["duration"] as? Int)
        let submissionTimestamp = Date().timeIntervalSince1970

        let gameOverData = GameOverData(
            gameId: gameId,
            score: finalScore,
            highScore: max(previousHigh, finalScore),
            isNewHighScore: isNewHigh,
            rank: nil,
            durationSeconds: duration,
            timestamp: submissionTimestamp
        )
        self.gameOverState = gameOverData

        // Asynchronously submit score to API backend
        Task {
            let submission = ScoreSubmissionRequest(
                gameId: gameId,
                score: finalScore,
                metadata: ["duration": String(duration ?? 0)]
            )
            if let result = try? await apiClient.submitScore(submission) {
                if self.gameOverState?.gameId == gameId &&
                   self.gameOverState?.timestamp == submissionTimestamp &&
                   finalScore >= (self.gameOverState?.score ?? 0) {
                    self.gameOverState = GameOverData(
                        gameId: gameId,
                        score: finalScore,
                        highScore: max(previousHigh, finalScore),
                        isNewHighScore: isNewHigh,
                        rank: result.rank,
                        durationSeconds: duration,
                        timestamp: submissionTimestamp
                    )
                }
            }
        }
    }

    public func handleScenePhaseChange(_ phase: ScenePhase) {
        guard let activeId = activeGameId else { return }
        switch phase {
        case .background, .inactive:
            sendCommand(to: activeId, command: "pause")
            sendCommand(to: activeId, command: "setSoundEnabled", payload: ["enabled": false])
        case .active:
            if gameOverState == nil {
                sendCommand(to: activeId, command: "resume")
                sendCommand(to: activeId, command: "setSoundEnabled", payload: ["enabled": !isSoundMuted])
            }
        @unknown default:
            break
        }
    }

    public func dismissGameOver() {
        self.gameOverState = nil
    }

    public func playAgain(gameId: String) {
        dismissGameOver()
        restartCurrentGame()
    }

    public func sendCommand(to gameId: String, command: String, payload: [String: Any] = [:]) {
        commandSubject.send((gameId: gameId, command: command, payload: payload))
    }
}
