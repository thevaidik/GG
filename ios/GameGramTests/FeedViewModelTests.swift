// Location: ios/GameGramTests/FeedViewModelTests.swift
import XCTest
@testable import GameGram

@MainActor
final class FeedViewModelTests: XCTestCase {

    private final class MockSlowAPIClient: GameGramAPIClientProtocol, @unchecked Sendable {
        var delayNanoSeconds: UInt64 = 0
        var submitScoreHandler: ((ScoreSubmissionRequest) async throws -> ScoreSubmissionResponse)?

        func fetchGames() async throws -> [GameItem] {
            return GameItem.sampleGames
        }

        func fetchGame(id: String) async throws -> GameItem {
            return GameItem.sampleCyberLeap
        }

        func submitScore(_ submission: ScoreSubmissionRequest) async throws -> ScoreSubmissionResponse {
            if let handler = submitScoreHandler {
                return try await handler(submission)
            }
            return ScoreSubmissionResponse(
                status: "success",
                scoreId: "sc_1",
                gameId: submission.gameId,
                playerId: submission.playerId,
                playerName: submission.playerName,
                score: submission.score,
                rank: 1,
                isHighScore: true
            )
        }

        func fetchLeaderboard(gameId: String, limit: Int) async throws -> LeaderboardResponse {
            return LeaderboardResponse(gameId: gameId, leaderboard: [])
        }

        func checkHealth() async -> Bool {
            return true
        }
    }

    private final class MockFailingAPIClient: GameGramAPIClientProtocol, @unchecked Sendable {
        func fetchGames() async throws -> [GameItem] {
            throw APIError.networkError(URLError(.cannotConnectToHost))
        }

        func fetchGame(id: String) async throws -> GameItem {
            throw APIError.networkError(URLError(.cannotConnectToHost))
        }

        func submitScore(_ submission: ScoreSubmissionRequest) async throws -> ScoreSubmissionResponse {
            throw APIError.networkError(URLError(.cannotConnectToHost))
        }

        func fetchLeaderboard(gameId: String, limit: Int) async throws -> LeaderboardResponse {
            throw APIError.networkError(URLError(.cannotConnectToHost))
        }

        func checkHealth() async -> Bool {
            return false
        }
    }

    func testFeedLoadingOnlineSuccess() async {
        let mock = MockSlowAPIClient()
        let viewModel = FeedViewModel(apiClient: mock)

        XCTAssertTrue(viewModel.games.isEmpty)
        await viewModel.loadFeed()

        XCTAssertEqual(viewModel.games.count, 3)
        XCTAssertEqual(viewModel.activeGameId, "cyber-leap")
        XCTAssertFalse(viewModel.isLoading)
        XCTAssertFalse(viewModel.isOfflineMode)
        XCTAssertNil(viewModel.errorMessage)
    }

    func testFeedLoadingOfflineFallback() async {
        let mock = MockFailingAPIClient()
        let viewModel = FeedViewModel(apiClient: mock)

        XCTAssertTrue(viewModel.games.isEmpty)
        await viewModel.loadFeed()

        XCTAssertEqual(viewModel.games.count, GameItem.sampleGames.count)
        XCTAssertEqual(viewModel.activeGameId, "cyber-leap")
        XCTAssertFalse(viewModel.isLoading)
        XCTAssertTrue(viewModel.isOfflineMode)
        XCTAssertEqual(viewModel.errorMessage, "Using offline game catalog")
    }

    func testScoreTracking() {
        let mock = MockSlowAPIClient()
        let viewModel = FeedViewModel(apiClient: mock)

        viewModel.handleScoreUpdate(gameId: "cyber-leap", score: 100)
        XCTAssertEqual(viewModel.currentScores["cyber-leap"], 100)
        XCTAssertEqual(viewModel.highScores["cyber-leap"], 100)

        // Lower score should not decrease highScore
        viewModel.handleScoreUpdate(gameId: "cyber-leap", score: 50)
        XCTAssertEqual(viewModel.currentScores["cyber-leap"], 50)
        XCTAssertEqual(viewModel.highScores["cyber-leap"], 100)
    }

    func testLikeToggle() {
        let mock = MockSlowAPIClient()
        let viewModel = FeedViewModel(apiClient: mock)

        viewModel.likeCountByGame["cyber-leap"] = 10
        viewModel.isLikedByGame["cyber-leap"] = false

        viewModel.toggleLike(for: "cyber-leap")
        XCTAssertEqual(viewModel.isLikedByGame["cyber-leap"], true)
        XCTAssertEqual(viewModel.likeCountByGame["cyber-leap"], 11)

        viewModel.toggleLike(for: "cyber-leap")
        XCTAssertEqual(viewModel.isLikedByGame["cyber-leap"], false)
        XCTAssertEqual(viewModel.likeCountByGame["cyber-leap"], 10)
    }

    func testGameOverOutOfOrderAsyncGuard() async {
        let mock = MockSlowAPIClient()
        let viewModel = FeedViewModel(apiClient: mock)

        var firstCallContinuation: CheckedContinuation<ScoreSubmissionResponse, Never>?
        var secondCallContinuation: CheckedContinuation<ScoreSubmissionResponse, Never>?

        mock.submitScoreHandler = { submission in
            if submission.score == 100 {
                // First call hangs until released
                return await withCheckedContinuation { cont in
                    firstCallContinuation = cont
                }
            } else {
                return await withCheckedContinuation { cont in
                    secondCallContinuation = cont
                }
            }
        }

        // 1. First game over at score 100
        viewModel.handleGameOver(gameId: "cyber-leap", finalScore: 100)
        XCTAssertEqual(viewModel.gameOverState?.score, 100)

        // 2. Second game over at score 200 (restarted and played again)
        viewModel.handleGameOver(gameId: "cyber-leap", finalScore: 200)
        XCTAssertEqual(viewModel.gameOverState?.score, 200)

        // 3. Second call (score 200) finishes first
        secondCallContinuation?.resume(returning: ScoreSubmissionResponse(
            status: "success",
            gameId: "cyber-leap",
            playerId: "usr_ios_player",
            playerName: "iOS Player",
            score: 200,
            rank: 1,
            isHighScore: true
        ))

        // Yield to allow Task to process
        try? await Task.sleep(nanoseconds: 50_000_000)
        XCTAssertEqual(viewModel.gameOverState?.score, 200)
        XCTAssertEqual(viewModel.gameOverState?.rank, 1)

        // 4. First call (score 100, slower) finishes afterwards
        firstCallContinuation?.resume(returning: ScoreSubmissionResponse(
            status: "success",
            gameId: "cyber-leap",
            playerId: "usr_ios_player",
            playerName: "iOS Player",
            score: 100,
            rank: 5,
            isHighScore: false
        ))

        // Yield to allow Task to process
        try? await Task.sleep(nanoseconds: 50_000_000)

        // The older slower response for score 100 must NOT overwrite score 200
        XCTAssertEqual(viewModel.gameOverState?.score, 200)
        XCTAssertEqual(viewModel.gameOverState?.rank, 1)
    }
}
